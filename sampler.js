import { statfs } from 'node:fs/promises';
import os from 'node:os';
import { createWindowsReader } from './windows.js';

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

export function gpuPercent(rows) {
  const engines = new Map();
  for (const row of rows ?? []) {
    if (typeof row?.name !== 'string' || !Number.isFinite(row.value) || row.value < 0) continue;
    const match = /^pid_\d+_(luid_0x[0-9a-f]+_0x[0-9a-f]+_phys_\d+_eng_\d+)(?:_|$)/i.exec(row.name);
    if (!match) continue;
    const key = match[1].toLowerCase();
    engines.set(key, (engines.get(key) ?? 0) + row.value);
  }
  let peak = null;
  for (const value of engines.values()) peak = Math.max(peak ?? 0, value);
  return peak === null ? null : Math.min(100, peak);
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

async function readSystemDisk() {
  const drive = process.env.SystemDrive;
  if (!/^[A-Z]:$/i.test(drive ?? '')) return null;
  try {
    const { bsize, bavail } = await statfs(`${drive}\\`, { bigint: true });
    return { drive: drive.toUpperCase(), freeBytes: Number(bsize * bavail) };
  } catch {
    return null;
  }
}

export function createSampler({
  windows = process.platform === 'win32',
  now = () => performance.now(),
  cpus = os.cpus,
  totalmem = os.totalmem,
  freemem = os.freemem,
  readDisk = readSystemDisk,
  reader = windows ? createWindowsReader() : null,
} = {}) {
  let latest, sampledAt = -Infinity, pending, lastCpu, lastNetwork, lastNetworkAt, disposed = false;

  async function collect() {
    const [disk, extra] = await Promise.all([
      Promise.resolve().then(readDisk).catch(() => null),
      Promise.resolve().then(() => reader?.read()).catch(() => null),
    ]);
    const at = now();
    if (disposed) throw new Error('Sampler disposed');
    const cpu = cpuTotals(cpus());
    const memoryTotal = totalmem();
    const net = networkTotals(extra?.net);
    const netAt = extra?.netAt ?? at / 1_000;
    const elapsed = netAt - lastNetworkAt;
    const network = elapsed <= 20 ? networkRates(lastNetwork, net, elapsed) : null;
    const snapshot = {
      supported: true,
      warming: !latest || at - sampledAt > 20_000,
      cpuPct: at - sampledAt <= 20_000 ? cpuPercent(lastCpu, cpu) : null,
      memory: { usedBytes: Math.max(0, memoryTotal - freemem()), totalBytes: memoryTotal },
      disk,
      network,
      gpuPct: gpuPercent(extra?.gpu),
    };
    lastCpu = cpu;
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
      reader?.dispose();
    },
  };
}
