import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { apply, inject, routePath, snapshotRoute } from '../index.js';
import { cpuPercent, cpuTotals, createSampler, gpuPercent, networkRates, networkTotals } from '../sampler.js';
import { createWindowsReader } from '../windows.js';

const cpu = (user, idle) => ({ times: { user, idle, sys: 0, irq: 0, nice: 0 } });
const net = (id, tx, rx) => ({ id, tx: String(tx), rx: String(rx) });
const engine = (pid, adapter, index, value) => ({
  name: `pid_${pid}_luid_0x00000000_0x${adapter}_phys_0_eng_${index}_engtype_3d`, value,
});

test('bundle, client, and route agree on the release namespace', async () => {
  const load = path => readFile(new URL(path, import.meta.url), 'utf8');
  const manifest = JSON.parse(await load('../package.json'));
  const patch = await load(`../${manifest.dsh.bundle.patch}`);
  const client = await load(`../${manifest.exports['./client']}`);
  assert.equal(manifest.name, 'dsh-win-sysmon');
  const patchLines = patch.split(/\r?\n/).map(line => line.trim());
  assert.ok(patchLines.includes(`- id: ${manifest.name}`));
  assert.ok(patchLines.includes(`name: ${manifest.name}`));
  assert.ok(client.includes(`id: '${manifest.name}',`));
  assert.ok(client.includes(`const ns = '${manifest.name}';`));
  assert.equal(routePath, `/_${manifest.name}/v1/snapshot`);
});

test('CPU uses cumulative time deltas across all logical processors', () => {
  const previous = cpuTotals([cpu(100, 120), cpu(120, 170)]);
  const current = cpuTotals([cpu(110, 130), cpu(120, 190)]);
  assert.equal(cpuPercent(previous, current), 25);
  assert.equal(cpuPercent(null, current), null);
  assert.equal(cpuPercent(current, current), null);
  assert.equal(cpuPercent(current, previous), null);
  assert.equal(cpuPercent(previous, cpuTotals([cpu(900, 900)])), null);
});

test('GPU adds per-process utilization only on the same adapter and engine', () => {
  const rows = [engine(1, '01', 0, 34), engine(2, '01', 0, 22), engine(2, '01', 1, 45), engine(2, '02', 0, 50)];
  assert.equal(gpuPercent(rows), 56);
  assert.equal(gpuPercent([...rows, engine(4, '01', 0, 48)]), 100);
  assert.equal(gpuPercent([engine(1, '01', 0, 0)]), 0);
  assert.equal(gpuPercent([engine(1, '01', 0, -1), { name: 'other', value: 50 }]), null);
  assert.equal(gpuPercent(undefined), null);
});

test('network rates never turn resets and interface changes into traffic', () => {
  const previous = networkTotals([net('stable', 9007199254740993n, 30), net('reset', 10, 300), net('gone', 10, 10)]);
  const current = networkTotals([net('stable', 9007199254742993n, 3030), net('reset', 0, 600), net('new', 7000, 7000)]);
  assert.deepEqual(networkRates(previous, current, 2), { txBps: 1000, rxBps: 1500 });
  assert.deepEqual(networkRates(previous, previous, 2), { txBps: 0, rxBps: 0 });
  assert.equal(networkRates(previous, networkTotals([net('new', 0, 0)]), 2), null);
  assert.equal(networkRates(null, current, 2), null);
  assert.equal(networkRates(previous, current, 0), null);
});

test('sampler shares in-flight reads, caches bursts and keeps partial failures isolated', async () => {
  let tick = 0, reads = 0, cleaned = false;
  const sampler = createSampler({
    windows: true, now: () => tick, cpus: () => [cpu(tick, tick * 3)],
    totalmem: () => 160, freemem: () => 97,
    readDisk: () => { throw new Error('Drive unavailable'); },
    detailReader: null,
    reader: {
      read: () => { reads++; return { net: [net('nic', tick * 2, tick * 3)] }; },
      dispose: () => { cleaned = true; },
    },
  });
  const [first, shared] = await Promise.all([sampler.read(), sampler.read()]);
  assert.equal(first, shared);
  assert.equal(first.cpuPct, null);
  assert.equal(first.network, null);
  assert.deepEqual(first.memory, { usedBytes: 63, totalBytes: 160, availableBytes: 97 });
  assert.equal(first.virtualMemory, null);
  assert.equal(first.pageFiles, null);
  assert.equal(first.disk, null);
  assert.equal(first.gpuPct, null);
  tick = 1000;
  assert.equal(await sampler.read(), first);
  assert.equal(reads, 1);
  tick = 2000;
  const next = await sampler.read();
  assert.equal(next.cpuPct, 25);
  assert.deepEqual(next.network, { txBps: 2000, rxBps: 3000 });
  assert.equal(reads, 2);
  tick = 25_000;
  const afterIdle = await sampler.read();
  assert.equal(afterIdle.warming, true);
  assert.equal(afterIdle.cpuPct, null);
  assert.equal(afterIdle.network, null);
  sampler.dispose();
  assert.equal(cleaned, true);
  await assert.rejects(sampler.read(), /disposed/);
});

test('unsupported platforms do not attempt to query disk or Windows counters', async () => {
  const never = () => assert.fail('Unexpected sampling');
  const sampler = createSampler({ windows: false, cpus: never, readDisk: never,
    reader: { read: never, dispose() {} }, detailReader: { read: never, dispose() {} } });
  assert.deepEqual(await sampler.read(), { supported: false });
  sampler.dispose();
});

test('sampling remains current across the supported refresh intervals and a slow read', async () => {
  let tick = 0, work = 0, reads = 0;
  const sampler = createSampler({
    windows: true, now: () => tick, cpus: () => [cpu(tick, tick * 3)],
    readDisk: () => null,
    detailReader: null,
    reader: {
      read() {
        reads++;
        const result = { net: [net('nic', tick * 2, tick * 3)], netAt: tick / 1_000 };
        tick += work;
        return result;
      },
      dispose() {},
    },
  });
  try {
    assert.equal((await sampler.read()).warming, true);
    for (const [delay, processingMs] of [[2_500, 2_000], [5_000, 7_000], [10_000, 7_000]]) {
      tick += delay;
      work = processingMs;
      const result = await sampler.read();
      assert.equal(result.warming, false);
      assert.equal(result.cpuPct, 25);
      assert.deepEqual(result.network, { txBps: 2000, rxBps: 3000 });
    }
    assert.equal(reads, 4);
  } finally {
    sampler.dispose();
  }
});

test('worker combines streamed counters and retains network data if the worker exits early', async () => {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(),
    kill() { this.killed = true; this.stdout.destroy(); },
  });
  const reader = createWindowsReader({ startProcess: () => child, systemRoot: 'C:\\Windows' });
  let pending = reader.read();
  assert.equal(reader.read(), pending);
  child.stdout.write('{"net":[],"netAt":12}\r\n{"gpu":[]}\r\n');
  assert.deepEqual(await pending, { net: [], netAt: 12, gpu: [] });
  pending = reader.read();
  child.stdout.write('{"net":[],"netAt":15}\n');
  child.emit('exit');
  assert.deepEqual(await pending, { net: [], netAt: 15 });
  assert.equal(child.killed, true);
  reader.dispose();
  assert.equal(await reader.read(), null);
});

test('resource requires the owner, refuses writes and never caches snapshots', async () => {
  let reads = 0;
  const route = snapshotRoute({ read: () => { reads++; return { supported: true, cpuPct: 25 }; } });
  const owner = { principal: { kind: 'owner' } };
  const request = method => new Request(`http://localhost${routePath}`, { method });
  assert.equal(route.path, routePath);
  assert.equal(route.auth, 'required');
  assert.equal((await route.resource(request('GET'))).status, 403);
  assert.equal((await route.resource(request('GET'), { principal: { kind: 'guest' } })).status, 403);
  const notAllowed = await route.resource(request('POST'), owner);
  assert.equal(notAllowed.status, 405);
  assert.equal(notAllowed.headers.get('Allow'), 'GET');
  assert.equal(reads, 0);
  const response = await route.resource(request('GET'), owner);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await response.json(), { supported: true, cpuPct: 25 });
  assert.equal(reads, 1);
});

test('activation registers one route and disposal unregisters it', () => {
  const registrations = new Map();
  let dispose;
  assert.deepEqual(inject, ['webServer']);
  apply({
    effect(register) { dispose = register(); },
    webServer: { register(route) { registrations.set(route.path, route); return () => registrations.delete(route.path); } },
  });
  assert.equal(registrations.size, 1);
  dispose();
  assert.equal(registrations.size, 0);
});
