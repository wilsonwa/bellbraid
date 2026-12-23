import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rowBeat, strikeList, Transport } from '../../src/timing.js';
import { renderBell } from '../../src/synth.js';
import { PARTIALS, strikeHz } from '../../src/constants.js';

test('handstroke gap comes before rows 1, 3, 5', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map((r) => rowBeat(r, 6)), [0, 7, 13, 20, 26]);
  const beats = strikeList([[1, 2, 3], [2, 1, 3], [2, 3, 1]]).map((s) => s.beat);
  assert.deepEqual(beats, [0, 1, 2, 4, 5, 6, 7, 8, 9]);
});

test('transport holds its place across pause and speed change', () => {
  let now = 10;
  const t = new Transport(() => now, 0.5);
  t.play();
  now = 12;
  assert.equal(t.beat(), 4);
  t.pause();
  now = 20;
  assert.equal(t.beat(), 4);
  t.play();
  t.setInterval(0.25);
  assert.equal(t.beat(), 4);
  now = 21;
  assert.equal(t.beat(), 8);
  assert.equal(t.timeOf(10), 21.5);
});

// Magnitude of one frequency in a signal (Goertzel).
function power(samples, hz, rate) {
  const k = 2 * Math.cos((2 * Math.PI * hz) / rate);
  let a = 0;
  let b = 0;
  for (const s of samples) [a, b] = [s + k * a - b, a];
  return Math.sqrt(a * a + b * b - k * a * b) / samples.length;
}

test('a synthesised bell has its partials, decays and does not clip', () => {
  const rate = 22050;
  const hz = strikeHz(6, 6);
  assert.equal(hz, 370);
  const bell = renderBell(hz, rate);
  const head = bell.subarray(0, rate);
  for (const { ratio } of PARTIALS) {
    assert.ok(power(head, hz * ratio, rate) > 6 * power(head, hz * ratio * 1.09, rate), `partial ${ratio}`);
  }
  const peak = (a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  assert.ok(peak(bell) <= 1 && peak(bell) > 0.3);
  assert.ok(peak(bell.subarray(3 * rate, 4 * rate)) < 0.2 * peak(head));
  assert.equal(bell[0], 0);
  assert.ok(Math.abs(bell[bell.length - 1]) === 0);
});

test('treble is highest', () => {
  for (const n of [3, 4, 5, 6]) {
    for (let bell = 2; bell <= n; bell++) assert.ok(strikeHz(bell, n) < strikeHz(bell - 1, n));
  }
});
