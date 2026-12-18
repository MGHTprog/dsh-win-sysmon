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
          @{ id = $nic.Id; tx = [string] $stats.BytesSent; rx = [string] $stats.BytesReceived }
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

export function createWindowsReader({ startProcess = spawn, systemRoot = process.env.SystemRoot } = {}) {
  let worker, active, idle, disposed = false;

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
      Buffer.from(windowsCounterScript, 'utf16le').toString('base64')], {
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
        if (Object.hasOwn(value, 'net')) active.partial = value;
        else if (Object.hasOwn(value, 'gpu')) active.finish({ ...active.partial, ...value });
        else stop(target);
      } catch {
        stop(target);
      }
    });
    idle = setTimeout(() => stop(target), 16_000).unref();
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
      const timeout = setTimeout(() => stop(target), 7_000).unref();
      active = {
        promise,
        finish(value) {
          clearTimeout(timeout);
          active = undefined;
          if (worker === target) idle = setTimeout(() => stop(target), 16_000).unref();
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
