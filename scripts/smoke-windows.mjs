import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { createSampler } from '../sampler.js';
import { createWindowsReader } from '../windows.js';

assert.equal(process.platform, 'win32', 'Windows required');
const reader = createWindowsReader();
const first = await reader.read();
if (!first) {
  reader.dispose();
  throw new Error('The Windows counter worker did not return a readable sample.');
}
const sampler = createSampler({ reader });
try {
  await sampler.read();
  await setTimeout(1_400);
  let snapshot = await sampler.read();
  for (let attempts = 0; attempts < 5 && !snapshot.processes; attempts++) {
    await setTimeout(1_500);
    snapshot = await sampler.read();
  }
  console.log(JSON.stringify(snapshot, null, 2));
  assert.ok(snapshot.cpuPct >= 0 && snapshot.cpuPct <= 100 && snapshot.cpuPct !== null);
  assert.ok(snapshot.memory.totalBytes > 0);
  assert.ok(snapshot.disk?.freeBytes >= 0);
  assert.ok(snapshot.network, 'No rate available; check that a non-loopback network interface is active.');
  assert.ok(snapshot.sampledAtMs > 0);
  assert.ok(snapshot.uptimeSeconds >= 0 && snapshot.uptimeSeconds !== null);
  assert.ok(snapshot.cpuCores.length > 0 && snapshot.cpuCores.some(core => core.pct !== null));
  assert.ok(snapshot.disk.totalBytes >= snapshot.disk.freeBytes);
  assert.ok(snapshot.networkInterfaces.some(nic => nic.rxBps !== null && nic.txBps !== null));
  assert.ok(snapshot.processes || snapshot.memory.commitLimitBytes > 0,
    'No detail-worker readings; check Windows PowerShell script startup.');
  for (const key of ['volumes', 'diskActivity', 'gpuAdapters', 'battery', 'processes']) {
    if (snapshot[key] == null || Array.isArray(snapshot[key]) && !snapshot[key].length) {
      console.warn(`Optional readings unavailable for ${key}; verify against the hardware and driver.`);
    }
  }
  if (snapshot.gpuPct === null) console.warn('GPU Engine counter unavailable; the UI will show —.');
  else assert.ok(snapshot.gpuPct >= 0 && snapshot.gpuPct <= 100);
} finally {
  sampler.dispose();
}
