import { spawn } from 'node:child_process';
import { win32 } from 'node:path';
import { createInterface } from 'node:readline';

export const windowsCounterScript = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Read-CounterTable([string] $language) {
  $base = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Perflib'
  $entries = (Get-ItemProperty -LiteralPath "$base\$language" -Name Counter).Counter
  $table = @{}
  for ($i = 1; $i -lt $entries.Count; $i += 2) { $table[$entries[$i-1]] = $entries[$i] }
  return $table
}

$gpuPath = '\GPU Engine(*)\Utilization Percentage'
try {
  $english = Read-CounterTable '009'
  $local = Read-CounterTable 'CurrentLanguage'
  $object = $null
  $counter = $null
  foreach ($entry in $english.GetEnumerator()) {
    if ($entry.Value -eq 'GPU Engine') { $object = $local[$entry.Key] }
    if ($entry.Value -eq 'Utilization Percentage') { $counter = $local[$entry.Key] }
  }
  if ($object -and $counter) { $gpuPath = "\$object(*)\$counter" }
} catch { }

while ($null -ne [Console]::ReadLine()) {
  $net = $null
  try {
    $net = @(foreach ($nic in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
      if ($nic.OperationalStatus -eq 'Up' -and $nic.NetworkInterfaceType -ne 'Loopback') {
        try {
          $stats = $nic.GetIPStatistics()
          @{ id = $nic.Id; name = $nic.Name; type = [string] $nic.NetworkInterfaceType; tx = [string] $stats.BytesSent; rx = [string] $stats.BytesReceived }
        } catch { }
      }
    })
  } catch { }
  try {
    $netAt = [double] [Diagnostics.Stopwatch]::GetTimestamp() / [Diagnostics.Stopwatch]::Frequency
    [Console]::WriteLine((ConvertTo-Json -InputObject @{ net = $net; netAt = $netAt } -Depth 4 -Compress))
  } catch { [Console]::WriteLine('{"net":null}') }
  $gpu = $null
  try {
    $sample = Get-Counter -Counter $gpuPath -MaxSamples 1 -SampleInterval 1
    $gpu = @($sample.CounterSamples | ForEach-Object {
      if ($_.Status -eq 0 -and -not [double]::IsNaN($_.CookedValue) -and -not [double]::IsInfinity($_.CookedValue)) {
        @{ name = $_.InstanceName; value = $_.CookedValue }
      }
    })
  } catch { }
  try {
    [Console]::WriteLine((ConvertTo-Json -InputObject @{ gpu = $gpu } -Depth 4 -Compress))
  } catch { [Console]::WriteLine('{"gpu":null}') }
}
`;

// A separate, slower worker prevents CIM/provider stalls from delaying live graphs.
export const windowsDetailScript = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$counterNames = @{}
try {
  $perflib = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Perflib'
  $english = (Get-ItemProperty -LiteralPath "$perflib\009" -Name Counter).Counter
  $local = (Get-ItemProperty -LiteralPath "$perflib\CurrentLanguage" -Name Counter).Counter
  $namesById = @{}
  for ($i = 1; $i -lt $local.Count; $i += 2) { $namesById[$local[$i-1]] = $local[$i] }
  for ($i = 1; $i -lt $english.Count; $i += 2) {
    $translated = $namesById[$english[$i-1]]
    if ($translated) { $counterNames[$english[$i]] = $translated }
  }
} catch { }

function Counter-Name([string] $name) {
  if ($counterNames.ContainsKey($name)) { $counterNames[$name] } else { $name }
}

function Read-Counters([string] $object, [string[]] $names) {
  $paths = @($names | ForEach-Object { "\$object\$(Counter-Name $_)" })
  $samples = (Get-Counter -Counter $paths -MaxSamples 1).CounterSamples
  $values = @{}
  foreach ($sample in $samples) {
    if ($sample.Status -in (0, 1) -and -not [double]::IsNaN($sample.CookedValue) -and -not [double]::IsInfinity($sample.CookedValue)) {
      $values[($sample.Path -split '\\')[-1]] = $sample.CookedValue
    }
  }
  $values
}

$powerAvailable = $false
try {
  Add-Type -AssemblyName System.Windows.Forms
  $powerAvailable = $true
} catch { }
$previousProcesses = @{}
$previousProcessTime = $null

function Publish([string] $key, [scriptblock] $query) {
  try {
    $value = & $query
    $frame = @{}
    $frame[$key] = $value
    [Console]::WriteLine((ConvertTo-Json -InputObject $frame -Depth 6 -Compress))
  } catch { [Console]::WriteLine('{"' + $key + '":null}') }
}

while ($null -ne [Console]::ReadLine()) {
  Publish 'battery' {
    if (-not $powerAvailable) { return $null }
    $power = [System.Windows.Forms.SystemInformation]::PowerStatus
    $status = [int] $power.BatteryChargeStatus
    if ($status -eq 255 -or ($status -band 128) -ne 0) { return $null }
    $percent = $power.BatteryLifePercent
    $remaining = $power.BatteryLifeRemaining
    $line = [int] $power.PowerLineStatus
    @{
      percent = $(if ($percent -ge 0 -and $percent -le 1) { [Math]::Round(100 * $percent) })
      charging = ($status -band 8) -ne 0
      acOnline = $(if ($line -in (0, 1)) { $line -eq 1 })
      remainingSeconds = $(if ($line -eq 0 -and $remaining -ge 0) { $remaining })
    }
  }
  Publish 'memory' {
    try {
      $values = Read-Counters (Counter-Name 'Memory') @('Committed Bytes', 'Commit Limit', 'Cache Bytes', 'Pages/sec')
      if ($values.Count -gt 0) {
        return @{ commitBytes = $values[(Counter-Name 'Committed Bytes')]; commitLimitBytes = $values[(Counter-Name 'Commit Limit')]; cacheBytes = $values[(Counter-Name 'Cache Bytes')]; pagesPerSecond = $values[(Counter-Name 'Pages/sec')] }
      }
    } catch { }
    $m = Get-CimInstance -ClassName Win32_PerfFormattedData_PerfOS_Memory -OperationTimeoutSec 2 | Select-Object -First 1
    if ($m) {
      @{ commitBytes = $m.CommittedBytes; commitLimitBytes = $m.CommitLimit; cacheBytes = $m.CacheBytes; pagesPerSecond = $m.PagesPersec }
    }
  }
  Publish 'cpuClock' {
    $object = Counter-Name 'Processor Information'
    $values = Read-Counters "$object(_Total)" @('Processor Frequency', '% Processor Performance')
    @{ referenceMHz = $values[(Counter-Name 'Processor Frequency')]; performancePct = $values[(Counter-Name '% Processor Performance')] }
  }
  Publish 'volumes' {
    ,@(Get-CimInstance -ClassName Win32_LogicalDisk -Filter 'DriveType = 2 OR DriveType = 3' -OperationTimeoutSec 2 | Select-Object -First 32 | ForEach-Object {
      @{ id = $_.DeviceID; drive = $_.DeviceID; label = $_.VolumeName; freeBytes = $_.FreeSpace; totalBytes = $_.Size }
    })
  }
  Publish 'diskActivity' {
    ,@(Get-CimInstance -ClassName Win32_PerfFormattedData_PerfDisk_PhysicalDisk -OperationTimeoutSec 2 | Where-Object { $_.Name -match '^\d+(?:\s|$)' } | Select-Object -First 64 | ForEach-Object {
      $diskId = ($_.Name -split '\s+', 2)[0]
      @{
        id = $diskId; name = $_.Name
        readBps = $_.DiskReadBytesPersec; writeBps = $_.DiskWriteBytesPersec
        readIops = $_.DiskReadsPersec; writeIops = $_.DiskWritesPersec
        activePct = $(if ($null -ne $_.PercentIdleTime -and $_.PercentIdleTime -le 100) { 100 - $_.PercentIdleTime })
      }
    })
  }
  Publish 'gpuMemory' {
    ,@(Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUAdapterMemory -OperationTimeoutSec 2 | Select-Object -First 32 | ForEach-Object {
      @{ id = $_.Name; dedicatedBytes = $_.DedicatedUsage; sharedBytes = $_.SharedUsage }
    })
  }
  Publish 'processes' {
    $at = [double] [Diagnostics.Stopwatch]::GetTimestamp() / [Diagnostics.Stopwatch]::Frequency
    $elapsed = if ($null -ne $script:previousProcessTime) { $at - $script:previousProcessTime } else { 0 }
    $current = @{}
    $rows = @(foreach ($process in (Get-Process)) {
      try {
        if ($process.Id -eq 0) { continue }
        $cpuPct = $null
        try {
          # The start time ensures PID reuse cannot be treated as the same process.
          $key = [string] $process.Id + ':' + $process.StartTime.ToUniversalTime().Ticks
          $cpu = $process.TotalProcessorTime.TotalSeconds
          $current[$key] = $cpu
          if ($elapsed -gt 0 -and $elapsed -le 30 -and $script:previousProcesses.ContainsKey($key)) {
            $delta = $cpu - $script:previousProcesses[$key]
            if ($delta -ge 0) { $cpuPct = [Math]::Min(100, 100 * $delta / ($elapsed * [Environment]::ProcessorCount)) }
          }
        } catch { }
        @{ pid = $process.Id; name = $process.ProcessName; cpuPct = $cpuPct; memoryBytes = $process.WorkingSet64 }
      } catch { } finally { $process.Dispose() }
    })
    $script:previousProcesses = $current
    $script:previousProcessTime = $at
    @{
      cpu = @($rows | Where-Object { $null -ne $_.cpuPct } | Sort-Object -Property { $_.cpuPct } -Descending | Select-Object -First 10)
      memory = @($rows | Sort-Object -Property { $_.memoryBytes } -Descending | Select-Object -First 10)
    }
  }
  Publish 'virtualMemory' {
    $os = Get-CimInstance -ClassName Win32_OperatingSystem -Property TotalVirtualMemorySize,FreeVirtualMemory -OperationTimeoutSec 2 | Select-Object -First 1
    if ($os) {
      @{
        totalBytes = $(if ($null -ne $os.TotalVirtualMemorySize) { [uint64] $os.TotalVirtualMemorySize * 1KB })
        availableBytes = $(if ($null -ne $os.FreeVirtualMemory) { [uint64] $os.FreeVirtualMemory * 1KB })
      }
    }
  }
  Publish 'pageFiles' {
    ,@(Get-CimInstance -ClassName Win32_PageFileUsage -OperationTimeoutSec 2 | ForEach-Object {
      @{
        path = $_.Name
        allocatedBytes = $(if ($null -ne $_.AllocatedBaseSize) { [uint64] $_.AllocatedBaseSize * 1MB })
        usedBytes = $(if ($null -ne $_.CurrentUsage) { [uint64] $_.CurrentUsage * 1MB })
        peakBytes = $(if ($null -ne $_.PeakUsage) { [uint64] $_.PeakUsage * 1MB })
      }
    })
  }
  [Console]::WriteLine('{"done":true}')
}
`;

const detailKeys = new Set(['battery', 'memory', 'cpuClock', 'volumes', 'diskActivity', 'gpuMemory', 'processes', 'virtualMemory', 'pageFiles']);

export function createWindowsReader({ startProcess = spawn, systemRoot = process.env.SystemRoot } = {}) {
  return createReader({ startProcess, systemRoot, details: false });
}

export function createWindowsDetailReader({ startProcess = spawn, systemRoot = process.env.SystemRoot } = {}) {
  return createReader({ startProcess, systemRoot, details: true });
}

function createReader({ startProcess, systemRoot, details }) {
  let worker, active, idle, disposed = false;
  const script = details ? windowsDetailScript : windowsCounterScript;
  const idleMs = details ? 28_000 : 16_000;
  function scheduleIdle(target) {
    return setTimeout(() => stop(target), idleMs).unref();
  }

  function stop(target) {
    if (worker !== target) return;
    worker = undefined;
    clearTimeout(idle);
    target.lines.close();
    target.child.stdin.destroy();
    target.child.kill();
    active?.finish(active.partial ?? null);
  }

  function start() {
    if (!systemRoot || !win32.isAbsolute(systemRoot)) return null;
    const exe = win32.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = startProcess(exe, ['-NoProfile', '-NonInteractive', '-EncodedCommand',
      Buffer.from(script, 'utf16le').toString('base64')], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
    const target = { child, lines };
    worker = target;
    child.on('error', () => stop(target));
    child.once('exit', () => stop(target));
    child.stdin.on('error', () => stop(target));
    lines.on('error', () => stop(target));
    lines.on('line', line => {
      if (worker !== target || !active) return;
      try {
        const value = JSON.parse(line);
        if (details) {
          const keys = Object.keys(value);
          if (keys.length === 1 && detailKeys.has(keys[0])) {
            active.partial ??= {};
            active.partial[keys[0]] = value[keys[0]];
          } else if (keys.length === 1 && value.done === true) active.finish(active.partial ?? null);
          else stop(target);
        } else if (Object.hasOwn(value, 'net')) active.partial = value;
        else if (Object.hasOwn(value, 'gpu')) active.finish({ ...active.partial, ...value });
        else stop(target);
      } catch {
        stop(target);
      }
    });
    idle = scheduleIdle(target);
    return target;
  }

  return {
    read() {
      if (disposed) return Promise.resolve(null);
      if (active) return active.promise;
      const target = worker ?? start();
      if (!target) return Promise.resolve(null);
      clearTimeout(idle);
      let resolve;
      const promise = new Promise(done => { resolve = done; });
      const timeout = setTimeout(() => stop(target), details ? 10_000 : 7_000).unref();
      active = {
        promise,
        finish(value) {
          clearTimeout(timeout);
          active = undefined;
          if (worker === target) idle = scheduleIdle(target);
          resolve(value);
        },
      };
      target.child.stdin.write('\n');
      return promise;
    },
    dispose() {
      disposed = true;
      if (worker) stop(worker);
    },
  };
}
