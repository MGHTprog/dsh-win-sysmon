import { statfs } from 'node:fs/promises';
import os from 'node:os';
import { createWindowsDetailReader, createWindowsReader } from './windows.js';

const number = value => Number.isFinite(value) && value >= 0 ? value : null;
const label = value => typeof value === 'string' && value.length ? value.slice(0, 160) : null;
const rowsOf = (value, max) => Array.isArray(value) ? value.slice(0, max) : null;

export function cpuTotals(cpus) {
  if (!cpus.length) return null;
  let idle = 0, total = 0;
  for (const { times } of cpus) {
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { idle, total, count: cpus.length };
}

export function cpuPercent(prev, curr) {
  if (!prev || !curr || prev.count !== curr.count) return null;
  const idle = curr.idle - prev.idle, total = curr.total - prev.total;
  return total > 0 && idle >= 0 && idle <= total ? 100 * (1 - idle / total) : null;
}

const adapterId = /^luid_0x([0-9a-f]+)_0x([0-9a-f]+)_phys_(\d+)$/i;
function normalizeAdapter(value) {
  if (typeof value !== 'string') return null;
  const match = adapterId.exec(value);
  if (!match) return null;
  const hex = part => part.toLowerCase().replace(/^0+(?=.)/, '');
  return `luid_0x${hex(match[1])}_0x${hex(match[2])}_phys_${Number(match[3])}`;
}

export function gpuAdapters(rows, memoryRows) {
  if (!Array.isArray(rows) && !Array.isArray(memoryRows)) return null;
  const adapters = new Map();
  function get(id) {
    if (!adapters.has(id)) adapters.set(id, { id, name: null, dedicatedBytes: null, sharedBytes: null, engines: new Map() });
    return adapters.get(id);
  }
  for (const row of rowsOf(memoryRows, 32) ?? []) {
    const id = normalizeAdapter(row?.id);
    if (id) Object.assign(get(id), { dedicatedBytes: number(row.dedicatedBytes), sharedBytes: number(row.sharedBytes) });
  }
  for (const row of rowsOf(rows, 16_384) ?? []) {
    if (typeof row?.name !== 'string' || number(row.value) === null) continue;
    const match = /^pid_\d+_(luid_0x[0-9a-f]+_0x[0-9a-f]+_phys_\d+)_eng_(\d+)(?:_engtype_(.+)|_|$)/i.exec(row.name);
    if (!match) continue;
    const adapter = get(normalizeAdapter(match[1]));
    const id = String(Number(match[2]));
    const engine = adapter.engines.get(id) ?? { id, type: null, pct: 0 };
    engine.type ??= label(match[3]);
    engine.pct = Math.min(100, engine.pct + row.value);
    adapter.engines.set(id, engine);
  }
  return [...adapters.values()].map(adapter => {
    const engines = Array.from(adapter.engines.values()).sort((a, b) => Number(a.id) - Number(b.id));
    const pct = engines.reduce((max, engine) => Math.max(max ?? 0, engine.pct), null);
    return { ...adapter, pct, engines };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

export function gpuPercent(rows) {
  return peakGpu(gpuAdapters(rows));
}

function peakGpu(adapters) {
  let peak = null;
  for (const { pct } of adapters ?? []) if (pct !== null) peak = Math.max(peak ?? 0, pct);
  return peak;
}

export function networkTotals(rows) {
  if (!Array.isArray(rows)) return null;
  const counters = new Map();
  for (const row of rows) {
    if (typeof row?.id !== 'string' || typeof row.tx !== 'string' || typeof row.rx !== 'string'
      || !/^[0-9]+$/.test(row.tx) || !/^[0-9]+$/.test(row.rx)) continue;
    counters.set(row.id, { tx: BigInt(row.tx), rx: BigInt(row.rx) });
  }
  return counters;
}

export function networkRates(previous, current, elapsedSeconds) {
  if (!previous || !current || !Number.isFinite(elapsedSeconds) || elapsedSeconds <= 0) return null;
  let tx = 0n, rx = 0n, matched = 0;
  for (const [id, now] of current) {
    const before = previous.get(id);
    if (!before || now.tx < before.tx || now.rx < before.rx) continue;
    tx += now.tx - before.tx;
    rx += now.rx - before.rx;
    matched++;
  }
  return matched ? { txBps: Number(tx) / elapsedSeconds, rxBps: Number(rx) / elapsedSeconds } : null;
}

function interfaceDetails(rows, previous, current, elapsed) {
  if (!current) return null;
  const summary = new Map(rows.map(row => [row?.id, row]));
  return [...current].map(([id, now]) => {
    const before = previous?.get(id);
    const valid = before && elapsed > 0 && elapsed <= 20 && now.tx >= before.tx && now.rx >= before.rx;
    return {
      id, name: label(summary.get(id)?.name) ?? id, type: label(summary.get(id)?.type),
      txBps: valid ? Number(now.tx - before.tx) / elapsed : null,
      rxBps: valid ? Number(now.rx - before.rx) / elapsed : null,
    };
  });
}

function rankedProcesses(value) {
  const clean = rows => rowsOf(rows, 10)?.flatMap(row => {
    const pid = row?.pid;
    const name = label(row?.name);
    if (!Number.isSafeInteger(pid) || pid <= 0 || !name) return [];
    return [{ pid, name, cpuPct: number(row.cpuPct), memoryBytes: number(row.memoryBytes) }];
  }) ?? null;
  if (!value || typeof value !== 'object') return null;
  return { cpu: clean(value.cpu), memory: clean(value.memory) };
}

function batteryDetails(value) {
  if (!value || typeof value !== 'object') return null;
  const { percent, charging, acOnline, remainingSeconds } = value;
  return {
    percent: number(percent) !== null && percent <= 100 ? percent : null,
    charging: typeof charging === 'boolean' ? charging : null,
    acOnline: typeof acOnline === 'boolean' ? acOnline : null,
    remainingSeconds: number(remainingSeconds),
  };
}

async function readSystemDisk() {
  const drive = process.env.SystemDrive;
  if (!/^[A-Z]:$/i.test(drive ?? '')) return null;
  try {
    const { bsize, bavail, blocks } = await statfs(`${drive}\\`, { bigint: true });
    return { drive: drive.toUpperCase(), freeBytes: Number(bsize * bavail), totalBytes: Number(bsize * blocks) };
  } catch {
    return null;
  }
}

export function createSampler({
  windows = process.platform === 'win32',
  now = () => performance.now(),
  wallNow = Date.now,
  cpus = os.cpus,
  uptime = os.uptime,
  totalmem = os.totalmem,
  freemem = os.freemem,
  readDisk = readSystemDisk,
  reader = windows ? createWindowsReader() : null,
  detailReader = windows ? createWindowsDetailReader() : null,
} = {}) {
  let latest, sampledAt = -Infinity, pending, lastCpu, lastCores, lastNetwork, lastNetworkAt, disposed = false;
  let detailPending, details, detailsAt = -Infinity;

  function refreshDetails() {
    if (!detailReader || detailPending || now() - detailsAt < 8_000) return;
    detailPending = Promise.resolve().then(() => detailReader.read()).catch(() => null).then(result => {
      if (!disposed) {
        details = result;
        detailsAt = now();
      }
    }).finally(() => { detailPending = undefined; });
  }

  async function collect() {
    refreshDetails();
    const [disk, extra] = await Promise.all([
      Promise.resolve().then(readDisk).catch(() => null),
      Promise.resolve().then(() => reader?.read()).catch(() => null),
    ]);
    const at = now();
    if (disposed) throw new Error('Sampler disposed');
    const processors = cpus();
    const cpu = cpuTotals(processors);
    const cores = processors.map(core => cpuTotals([core]));
    const memoryTotal = totalmem();
    const memoryAvailable = freemem();
    const net = networkTotals(extra?.net);
    const netAt = extra?.netAt ?? at / 1_000;
    const elapsed = netAt - lastNetworkAt;
    const network = elapsed <= 20 ? networkRates(lastNetwork, net, elapsed) : null;
    const fresh = at - sampledAt <= 20_000;
    const detail = at - detailsAt <= 24_000 ? details : null;
    const adapters = gpuAdapters(extra?.gpu, detail?.gpuMemory);
    const referenceMHz = number(detail?.cpuClock?.referenceMHz);
    const performancePct = number(detail?.cpuClock?.performancePct);
    const cpuEstimatedMHz = referenceMHz > 0 && performancePct > 0
      ? number(referenceMHz * (performancePct / 100)) : null;
    const memory = { usedBytes: Math.max(0, memoryTotal - memoryAvailable), totalBytes: memoryTotal,
      availableBytes: number(memoryAvailable) };
    if (detail?.memory) Object.assign(memory, {
      commitBytes: number(detail.memory.commitBytes), commitLimitBytes: number(detail.memory.commitLimitBytes),
      cacheBytes: number(detail.memory.cacheBytes), pagesPerSecond: number(detail.memory.pagesPerSecond),
    });
    const virtualTotal = number(detail?.virtualMemory?.totalBytes);
    const virtualAvailable = number(detail?.virtualMemory?.availableBytes);
    const virtualMemory = virtualTotal === null && virtualAvailable === null ? null : {
      totalBytes: virtualTotal,
      availableBytes: virtualAvailable,
      usedBytes: virtualTotal !== null && virtualAvailable !== null && virtualAvailable <= virtualTotal
        ? virtualTotal - virtualAvailable : null,
    };
    const pageFiles = rowsOf(detail?.pageFiles, 32)?.flatMap(row => {
      const path = label(row?.path);
      return path ? [{ path, allocatedBytes: number(row.allocatedBytes), usedBytes: number(row.usedBytes),
        peakBytes: number(row.peakBytes) }] : [];
    }) ?? null;
    const snapshot = {
      supported: true,
      sampledAtMs: wallNow(),
      warming: !latest || !fresh,
      cpuPct: fresh ? cpuPercent(lastCpu, cpu) : null,
      cpuEstimatedMHz,
      cpuCores: cores.map((core, id) => ({
        id, pct: fresh && lastCores?.length === cores.length ? cpuPercent(lastCores[id], core) : null,
        mhz: processors[id].speed > 0 ? number(processors[id].speed) : null,
      })),
      uptimeSeconds: number(uptime()),
      memory,
      virtualMemory,
      pageFiles,
      disk,
      volumes: rowsOf(detail?.volumes, 32)?.flatMap(row => {
        const drive = label(row?.drive);
        return drive ? [{ id: drive, drive, label: label(row.label), freeBytes: number(row.freeBytes), totalBytes: number(row.totalBytes) }] : [];
      }) ?? null,
      diskActivity: rowsOf(detail?.diskActivity, 64)?.flatMap(row => {
        const id = label(row?.id);
        if (!id) return [];
        const { readBps, writeBps, activePct, readIops, writeIops } = row;
        return [{ id, name: label(row.name) ?? id, readBps: number(readBps), writeBps: number(writeBps),
          activePct: number(activePct) !== null && activePct <= 100 ? activePct : null, readIops: number(readIops), writeIops: number(writeIops) }];
      }) ?? null,
      network,
      networkInterfaces: interfaceDetails(extra?.net, lastNetwork, net, elapsed),
      gpuPct: peakGpu(adapters),
      gpuAdapters: adapters,
      battery: batteryDetails(detail?.battery),
      processes: rankedProcesses(detail?.processes),
    };
    lastCpu = cpu;
    lastCores = cores;
    lastNetwork = net;
    lastNetworkAt = netAt;
    return snapshot;
  }

  return {
    async read() {
      if (disposed) throw new Error('Sampler disposed');
      if (!windows) return { supported: false };
      if (latest && now() - sampledAt < 1_250) return latest;
      return pending ??= collect().then(result => {
        latest = result;
        sampledAt = now();
        return result;
      }).finally(() => { pending = undefined; });
    },
    dispose() {
      disposed = true;
      try { reader?.dispose(); } finally { detailReader?.dispose(); }
    },
  };
}
