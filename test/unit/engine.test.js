import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  METHODS, parseNotation, makeCourse, isTrue, cycleCount, rowText,
  signCrossings, linkingNumbers, burauIsIdentity, verdict,
} from '../../src/engine/index.js';

const vectors = JSON.parse(readFileSync(new URL('../../reference/vectors.json', import.meta.url)));

test('built-in methods are exactly the eight in the vectors', () => {
  assert.deepEqual(METHODS.map((m) => m.name).sort(), Object.keys(vectors).sort());
});

for (const { name, stage, lead } of METHODS) {
  test(`matches the oracle: ${name}`, () => {
    const course = makeCourse(lead, stage);
    const actual = {
      stage, lead,
      leadLength: course.leadLength,
      leadHead: rowText(course.leadHead),
      leadsInCourse: course.leads,
      courseLength: course.rows.length - 1,
      trueCourse: isTrue(course),
      firstRows: course.rows.slice(0, 9).map(rowText),
      crossings: course.crossings.length,
      closureComponentsOneLead: cycleCount(course.leadHead),
    };
    for (const rule of ['woven', 'layered']) {
      actual[rule] = { linking: linkingNumbers(course, rule), burauIsIdentity: burauIsIdentity(course, rule) };
    }
    assert.deepEqual(actual, vectors[name]);
  });

  test(`verdicts: ${name}`, () => {
    const course = makeCourse(lead, stage);
    assert.equal(verdict(course, 'woven'), 'tangled');
    assert.equal(verdict(course, 'layered'), 'comes-apart');
  });
}

test('signs follow the two rules', () => {
  const course = makeCourse('3.1', 3);
  assert.deepEqual(signCrossings(course, 'woven').map((c) => c.sign), [1, -1, 1, -1, 1, -1]);
  for (const c of signCrossings(course, 'layered')) assert.equal(c.sign, c.left < c.right ? 1 : -1);
});

test('an identity Burau matrix is reported as undetermined, never as undone', () => {
  const course = makeCourse('3.3', 3); // swap the same pair twice
  const undoing = (c) => (c.change === 0 ? 1 : -1); // over, then back again
  assert.equal(burauIsIdentity(course, undoing), true);
  assert.equal(verdict(course, undoing), 'undetermined');
  assert.equal(verdict(course, 'woven'), 'tangled');
});

test('ribbons that never cross come apart whatever the rule', () => {
  const course = makeCourse('123', 3);
  assert.equal(course.crossings.length, 0);
  assert.equal(verdict(course, 'woven'), 'comes-apart');
});

test('a course that has not returned to rounds gets no linking numbers or verdict', () => {
  const course = makeCourse('3.1', 3);
  const part = { ...course, rows: course.rows.slice(0, 3), crossings: course.crossings.slice(0, 2) };
  assert.equal(linkingNumbers(part, 'layered'), null);
  assert.equal(verdict(part, 'layered'), 'undetermined');
});

test('notation: x, - and no dots around x are equivalent', () => {
  const swaps = (s) => parseNotation(s, 4).map((c) => c.swaps);
  assert.deepEqual(swaps('x.14.x.12'), [[1, 3], [2], [1, 3], [3]]);
  assert.deepEqual(swaps('-14-12'), swaps('x.14.x.12'));
});

test('notation errors name the change and the problem', () => {
  assert.throws(() => parseNotation('x.17', 6), /Change 2 \("17"\): place 7 is out of range/);
  assert.throws(() => parseNotation('x.0', 4), /Change 2.*out of range/);
  assert.throws(() => parseNotation('3.11', 3), /Change 2 \("11"\): duplicate place 1/);
  assert.throws(() => parseNotation('x.1', 4), /Change 2 \("1"\): odd gap/);
  assert.throws(() => parseNotation('x', 5), /Change 1 \("x"\): odd gap.*position 5/);
  assert.throws(() => parseNotation('14.3', 4), /Change 2.*odd gap/); // no implied places
  assert.throws(() => parseNotation('x.a', 4), /Change 2.*not a place/);
  assert.throws(() => parseNotation('3..1', 3), /Change 2: nothing between/);
  assert.throws(() => parseNotation('3.1.', 3), /nothing between/);
  assert.throws(() => parseNotation('', 3), /empty/);
  assert.throws(() => parseNotation('x', 1), /Stage/);
});

test('course length is capped', () => {
  assert.throws(() => makeCourse('3.1', 3, { maxChanges: 4 }), /does not come back to rounds/);
});
