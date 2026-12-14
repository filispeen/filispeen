import test from 'node:test';
import assert from 'node:assert/strict';
import {
  encode16,
  decode16,
  createWavePacketState,
  addClickPacket,
  addWakePacket,
  stepWavePackets,
  sampleWavePackets,
} from '../src/shader.js';

test('16-bit FBO packing preserves exact zero and high precision across [-1, 1]', () => {
  const [hi0, lo0] = encode16(0);
  assert.deepEqual([hi0, lo0], [128, 0]);
  assert.equal(decode16(hi0, lo0), 0);

  for (const v of [-0.95, -0.5, -0.002, 0.002, 0.37, 0.98]) {
    const [hi, lo] = encode16(v);
    const decoded = decode16(hi, lo);
    assert.ok(Math.abs(decoded - v) < 0.0001, `Expected precision < 1e-4 for ${v}, got ${decoded}`);
  }

  // Non-finite inputs clamp cleanly to 0 (no NaN)
  assert.equal(decode16(...encode16(Number.NaN)), 0);
  assert.equal(decode16(...encode16(Number.POSITIVE_INFINITY)), 0);
});

test('directional wake packet continues travelling forward after cursor stops and decays naturally', () => {
  const state = createWavePacketState();
  const pkt = addWakePacket(state, 0.3, 0.5, 0.06, 0.0);
  assert.ok(pkt);
  const startX = pkt.x;

  // Simulate 1.5 seconds of motion with zero further cursor input
  for (let i = 0; i < 90; i++) {
    stepWavePackets(state, 1 / 60);
  }
  assert.equal(state.packets.length, 1);
  assert.ok(state.packets[0].x > startX + 0.15, 'Wake should keep travelling along +X after cursor stops');

  const midSample = sampleWavePackets(state, state.packets[0].x + 0.02, 0.5, 1.6);
  assert.ok(Number.isFinite(midSample.height) && midSample.energy > 0.01, 'Wake should still carry wave energy at 1.5s');

  // After 3 seconds total, wake packet should have naturally decayed and expired
  for (let i = 0; i < 120; i++) {
    stepWavePackets(state, 1 / 60);
  }
  assert.equal(state.packets.length, 0);
});

test('rapid multi-clicks create interfering radial waves without NaN or buffer overflow', () => {
  const state = createWavePacketState();
  for (let i = 0; i < 20; i++) {
    addClickPacket(state, 0.2 + (i % 5) * 0.15, 0.3 + Math.floor(i / 5) * 0.12);
  }
  // Ring buffer strictly caps active packets to 16
  assert.equal(state.packets.length, 16);

  for (let i = 0; i < 45; i++) {
    stepWavePackets(state, 1 / 60);
  }

  const sample = sampleWavePackets(state, 0.5, 0.5, 1.6);
  assert.ok(Number.isFinite(sample.height), 'Interfering wave height must be finite');
  assert.ok(sample.height >= -1 && sample.height <= 1, 'Wave height must stay bounded in [-1, 1]');
  assert.ok(sample.energy > 0, 'Active click ripples should produce measurable energy');
});
