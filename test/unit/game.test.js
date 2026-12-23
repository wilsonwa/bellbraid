import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../../src/game/levels.js';
import { start, ring, undo, goals, won, added } from '../../src/game/rules.js';

const reference = JSON.parse(readFileSync(new URL('../../reference/levels.json', import.meta.url)));
const level = (id) => LEVELS.find((l) => l.id === id);
const play = (id, ...changes) => changes.reduce((s, c) => {
  const next = ring(s, c);
  assert.ok(!next.refused, `${id} ${c}: ${next.refused?.code}`);
  return next;
}, start(level(id)));
const status = (s, id) => goals(s).find((g) => g.id === id)?.status;

test('definitions and facts equal the reference, in the same order', () => {
  const own = LEVELS.map(({ title, optional, before, hint, after, ...rest }) => rest);
  assert.deepEqual(own, reference);
});

test('every stored answer wins on its last change and not before', () => {
  for (const { id, facts } of LEVELS) {
    let state = start(level(id));
    facts.solution.forEach((change, i) => {
      assert.ok(!won(state), `${id} won early, before change ${i + 1}`);
      state = ring(state, change);
      assert.ok(!state.refused, `${id}: change ${i + 1} refused`);
    });
    assert.ok(won(state), id);
    assert.equal(added(state), facts.par, id);
  }
});

test('refusals name what is wrong and change nothing', () => {
  const s = start(level('no-row-twice'));
  assert.deepEqual(ring(s, '').refused, { code: 'no-swap' });
  assert.deepEqual(ring(s, '12').refused, { code: 'two-swaps', bell: 2 });
  assert.deepEqual(ring(play('no-row-twice', '1'), '1').refused, undefined); // back to rounds is allowed
  assert.deepEqual(ring(play('no-row-twice', '1', '2'), '2').refused, { code: 'repeat', row: '213' });
  assert.deepEqual(ring(play('no-row-twice', '1', '1'), '2').refused, { code: 'finished' });
  assert.deepEqual(ring(play('queens', '1', '1'), '1').refused, { code: 'no-rows', max: 2 });
  assert.equal(s.changes.length, 0);
});

test('rows already in place count, and cannot be undone', () => {
  const s = start(level('other-road'));
  assert.equal(s.changes.length, 3);
  assert.equal(undo(s), s);
  assert.equal(added(s), 0);
  assert.equal(ring(s, '1+').refused?.code, 'repeat'); // the way it came
  assert.equal(added(undo(ring(s, '2-'))), 0);
});

test('maxRows counts only added rows', () => {
  const s = play('short-cut', '1+', '1-');
  assert.equal(s.changes.length, 6);
  assert.equal(ring(s, '1+').refused.code, 'no-rows');
});

test('braid goals wait until the bells are home, and nothing is judged at the start', () => {
  assert.equal(status(start(level('hug')), 'home'), 'unmet');
  assert.equal(status(start(level('hug')), 'braid'), 'pending');
  assert.equal(status(play('hug', '1+'), 'braid'), 'pending');
  assert.equal(status(play('hug', '1+', '1+'), 'braid'), 'met');
  assert.equal(status(play('hug', '1+', '1-'), 'braid'), 'unmet');
  assert.ok(!won(start(level('keystone'))));
});

test('the lower number goes over when there is no choice', () => {
  assert.deepEqual(play('next-door', '1', '1').crossings.map((c) => c.sign), [1, -1]);
});
