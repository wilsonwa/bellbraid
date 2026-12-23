import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../../src/game/levels.js';
import { solve, trivial } from '../../src/game/solver.js';
import { isLoose } from '../../src/engine/word.js';

const reference = JSON.parse(readFileSync(new URL('../../reference/levels.json', import.meta.url)));
const pick = ({ par, solutions, luckOneIn, choiceBits, difficulty }) => ({ par, solutions, luckOneIn, choiceBits, difficulty });

for (const { id, facts } of reference) {
  test(`solver agrees on ${id}`, () => {
    const found = solve(LEVELS.find((l) => l.id === id));
    assert.deepEqual(pick(found), pick(facts));
  });
}

for (const id of ['the-plait', 'keystone', 'four-short-cut', 'all-for-one']) {
  test(`handle reduction agrees with the coordinates at every home state of ${id}`, () => {
    const seen = { true: 0, false: 0 };
    solve(LEVELS.find((l) => l.id === id), {
      onState(row, word, braid) {
        if (row.some((bell, i) => bell !== i + 1)) return;
        assert.equal(isLoose(word), trivial(braid), JSON.stringify(word));
        seen[trivial(braid)]++;
      },
    });
    assert.ok(seen.true + seen.false > 0, 'some state was home');
  });
}

test('a level with no answer, and one given a row too few', () => {
  const next = LEVELS.find((l) => l.id === 'next-door');
  assert.equal(solve({ ...next, noRepeat: true, goal: { row: '231', allRows: true } }), null);
  for (const id of ['two-at-once', 'all-for-one']) {
    const level = LEVELS.find((l) => l.id === id);
    assert.equal(solve({ ...level, maxRows: level.maxRows - 1 }), null, id);
  }
});
