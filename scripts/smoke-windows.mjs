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
  const snapshot = await sampler.read();
  console.log(JSON.stringify(snapshot, null, 2));
  assert.ok(snapshot.cpuPct >= 0 && snapshot.cpuPct <= 100 && snapshot.cpuPct !== null);
  assert.ok(snapshot.memory.totalBytes > 0);
  assert.ok(snapshot.disk?.freeBytes >= 0);
  assert.ok(snapshot.network, 'No rate available; check that a non-loopback network interface is active.');
  if (snapshot.gpuPct === null) console.warn('GPU Engine counter unavailable; the UI will show —.');
  else assert.ok(snapshot.gpuPct >= 0 && snapshot.gpuPct <= 100);
} finally {
  sampler.dispose();
}
