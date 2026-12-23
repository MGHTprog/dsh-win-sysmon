import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { createSampler, gpuAdapters, gpuPercent } from '../sampler.js';
import { createWindowsDetailReader, windowsDetailScript } from '../windows.js';

const cpu = (user, idle, speed = 3_000) => ({ speed, times: { user, idle, sys: 0, irq: 0, nice: 0 } });
const nic = (id, tx, rx) => ({ id, name: `nic ${id}`, type: 'Ethernet', tx: String(tx), rx: String(rx) });
const flush = () => new Promise(resolve => setImmediate(resolve));

test('per-core and per-interface deltas warm up independently and cached timestamps stay unchanged', async () => {
  let tick = 0;
  let cpus = [cpu(1, 1), cpu(2, 2, 0)];
  let net = [nic('a', 100, 100), nic('b', 50, 50)];
  const sampler = createSampler({
    windows: true, now: () => tick, wallNow: () => 100_000 + tick, uptime: () => 12,
    cpus: () => cpus, readDisk: () => ({ drive: 'C:', freeBytes: 2, totalBytes: 10 }),
    reader: { read: () => ({ net }), dispose() {} }, detailReader: null,
  });
  try {
    const first = await sampler.read();
    assert.equal(first.sampledAtMs, 100_000);
    assert.equal(first.uptimeSeconds, 12);
    assert.equal(first.disk.totalBytes, 10);
    assert.deepEqual(first.cpuCores, [{ id: 0, pct: null, mhz: 3_000 }, { id: 1, pct: null, mhz: null }]);
    assert.equal(first.networkInterfaces[0].txBps, null);
    tick = 500;
    assert.equal(await sampler.read(), first);
    tick = 2_000;
    cpus = [cpu(11, 1), cpu(2, 12, 0)];
    net = [nic('a', 120, 100), nic('b', 0, 120), nic('c', 100, 100)];
    const second = await sampler.read();
    assert.equal(second.sampledAtMs, 102_000);
    assert.equal(second.cpuPct, 50);
    assert.deepEqual(second.cpuCores.map(core => core.pct), [100, 0]);
    assert.deepEqual(second.networkInterfaces.map(({ id, txBps, rxBps }) => [id, txBps, rxBps]), [
      ['a', 10, 0], ['b', null, null], ['c', null, null],
    ]);
    tick = 30_000;
    cpus = [cpu(12, 1)];
    const stale = await sampler.read();
    assert.equal(stale.warming, true);
    assert.equal(stale.cpuCores[0].pct, null);
    assert.equal(stale.networkInterfaces[0].rxBps, null);
  } finally { sampler.dispose(); }
});

test('GPU aggregation maps memory and processes to the same adapter without mixing engines or adapters', () => {
  const data = [
    { name: 'pid_1_luid_0x000_0x01_phys_0_eng_1_engtype_3D', value: 55 },
    { name: 'pid_2_luid_0x0_0x1_phys_0_eng_1_engtype_3D', value: 10 },
    { name: 'pid_3_luid_0x0_0x1_phys_0_eng_4_engtype_Copy', value: 30 },
    { name: 'pid_4_luid_0x0_0x2_phys_0_eng_1_engtype_3D', value: 40 },
  ];
  const adapters = gpuAdapters(data, [
    { id: 'luid_0x0_0x01_phys_0', dedicatedBytes: 0, sharedBytes: 1 },
    { id: 'luid_0x0_0x03_phys_0', dedicatedBytes: 100 },
  ]);
  assert.deepEqual(adapters.map(({ pct, dedicatedBytes, sharedBytes }) => [pct, dedicatedBytes, sharedBytes]), [
    [65, 0, 1], [40, null, null], [null, 100, null],
  ]);
  assert.deepEqual(adapters[0].engines, [{ id: '1', type: '3D', pct: 65 }, { id: '4', type: 'Copy', pct: 30 }]);
  assert.equal(gpuPercent(data), 65);
  assert.equal(gpuAdapters(null, null), null);
});

test('a slow detail collection is independent, throttled, and not shown after it goes stale', async () => {
  let tick = 0, requests = 0, finish, disposed = false;
  const sampler = createSampler({
    windows: true, now: () => tick, cpus: () => [cpu(tick, tick)], totalmem: () => 160, freemem: () => 100,
    readDisk: () => null, reader: null,
    detailReader: {
      read() { requests++; return new Promise(resolve => { finish = resolve; }); },
      dispose() { disposed = true; finish(null); },
    },
  });
  try {
    assert.equal((await sampler.read()).processes, null);
    assert.equal(requests, 1);
    tick = 3_000;
    assert.equal((await sampler.read()).cpuPct, 50);
    assert.equal(requests, 1);
    finish({
      cpuClock: { referenceMHz: 1700, performancePct: 240 },
      battery: { percent: 0, charging: false, acOnline: false, remainingSeconds: -1 },
      memory: { commitBytes: 200, commitLimitBytes: 300 },
      virtualMemory: { totalBytes: 280, availableBytes: 110 },
      pageFiles: [
        { path: 'C:\\pagefile.sys', allocatedBytes: 80, usedBytes: 0, peakBytes: 50 },
        { path: 'D:\\pagefile.sys', allocatedBytes: 40, usedBytes: 20, peakBytes: -1 },
        { usedBytes: 20 },
      ],
      volumes: [{ drive: 'C:', label: 'System', freeBytes: 0, totalBytes: 10 }],
      diskActivity: [{ id: '0', readBps: 0, activePct: 130 }],
      processes: { cpu: [], memory: Array.from({ length: 14 }, (_, pid) => ({ pid: 1 + pid, name: 'P', memoryBytes: 100 })) },
    });
    await flush();
    tick = 5_000;
    const sample = await sampler.read();
    assert.equal(sample.cpuEstimatedMHz, 4080);
    assert.equal(sample.memory.commitBytes, 200);
    assert.equal(sample.memory.availableBytes, 100);
    assert.equal(sample.memory.usedBytes, 60);
    assert.deepEqual(sample.virtualMemory, { totalBytes: 280, availableBytes: 110, usedBytes: 170 });
    assert.deepEqual(sample.pageFiles, [
      { path: 'C:\\pagefile.sys', allocatedBytes: 80, usedBytes: 0, peakBytes: 50 },
      { path: 'D:\\pagefile.sys', allocatedBytes: 40, usedBytes: 20, peakBytes: null },
    ]);
    assert.deepEqual(sample.battery, { percent: 0, charging: false, acOnline: false, remainingSeconds: null });
    assert.deepEqual(sample.volumes, [{ id: 'C:', drive: 'C:', label: 'System', freeBytes: 0, totalBytes: 10 }]);
    assert.equal(sample.diskActivity[0].readBps, 0);
    assert.equal(sample.diskActivity[0].activePct, null);
    assert.equal(sample.processes.memory.length, 10);
    assert.deepEqual(sample.processes.cpu, []);
    assert.equal(requests, 1);
    tick = 12_000;
    assert.equal((await sampler.read()).memory.commitBytes, 200);
    assert.equal(requests, 2);
    tick = 28_000;
    const stale = await sampler.read();
    assert.equal(stale.processes, null);
    assert.equal(stale.battery, null);
    assert.equal(stale.virtualMemory, null);
    assert.equal(stale.pageFiles, null);
    assert.equal(stale.memory.availableBytes, 100);
    assert.equal(requests, 2);
    finish({ virtualMemory: { totalBytes: 280 }, pageFiles: [] });
    await flush();
    tick = 30_000;
    const partial = await sampler.read();
    assert.deepEqual(partial.virtualMemory, { totalBytes: 280, availableBytes: null, usedBytes: null });
    assert.deepEqual(partial.pageFiles, []);
  } finally { sampler.dispose(); }
  assert.equal(disposed, true);
});

test('detail worker shares concurrent calls, preserves fields before an early exit, and releases process resources', async () => {
  const started = [];
  const reader = createWindowsDetailReader({ systemRoot: 'C:\\Windows', startProcess: (_exe, args) => {
    assert.equal(Buffer.from(args.at(-1), 'base64').toString('utf16le'), windowsDetailScript);
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(), stdout: new PassThrough(),
      kill() { this.killed = true; this.stdout.destroy(); },
    });
    started.push(child);
    return child;
  } });
  try {
    let pending = reader.read();
    assert.equal(reader.read(), pending);
    started[0].stdout.write('{"volumes":[{"drive":"C:"}]}\n{"memory":null}\n{"cpuClock":{"referenceMHz":1700,"performancePct":240}}\n{"virtualMemory":{"totalBytes":1024}}\n{"pageFiles":[]}\n{"done":true}\n');
    assert.deepEqual(await pending, { volumes: [{ drive: 'C:' }], memory: null,
      cpuClock: { referenceMHz: 1700, performancePct: 240 }, virtualMemory: { totalBytes: 1024 }, pageFiles: [] });
    pending = reader.read();
    assert.equal(started.length, 1);
    started[0].stdout.write('{"battery":{"percent":75}}\n');
    started[0].emit('exit');
    assert.deepEqual(await pending, { battery: { percent: 75 } });
    assert.equal(started[0].killed, true);
    pending = reader.read();
    assert.equal(started.length, 2);
    reader.dispose();
    assert.equal(await pending, null);
    assert.equal(started[1].killed, true);
    assert.equal(await reader.read(), null);
  } finally { reader.dispose(); }
});
