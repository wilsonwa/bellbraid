import { test } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, makeTouch, makeCourse, isTrue, rowText, signCrossings, verdict } from '../../src/engine/index.js';
import {
  EXTENT_CALLS, MAX_HASH, MAX_LEADS, MAX_NOTATION, build, checkNotation, decodeHash, encodeHash,
  methodPattern, truthText, verdictText,
} from '../../src/pattern.js';
import { renderCard, wrap, MAX_ROWS, MAX_ASPECT } from '../../src/card.js';

test('the preset calls, rung six times, give all 720 rows exactly once', () => {
  const { course } = build({ kind: 'calls', calls: EXTENT_CALLS });
  assert.equal(course.leads, 60);
  assert.equal(course.rows.length - 1, 720);
  assert.equal(new Set(course.rows.slice(1).map(rowText)).size, 720);
  assert.equal(rowText(course.rows.at(-1)), '123456');
  assert.match(truthText(course), /Every one of the 720/);
  // The same, spelled out as all sixty calls.
  const whole = build({ kind: 'calls', calls: EXTENT_CALLS.repeat(6) }).course;
  assert.deepEqual(whole.rows, course.rows);
});

test('calls change only the last swap of a lead', () => {
  const plain = build({ kind: 'calls', calls: 'p' }).course;
  assert.deepEqual(plain.rows, makeCourse(METHODS.find((m) => m.name === 'Plain Bob Minor').lead, 6).rows);
  for (const [call, head] of [['p', '135264'], ['b', '123564'], ['s', '132564']]) {
    assert.equal(rowText(build({ kind: 'calls', calls: call }).course.rows[12]), head);
  }
});

test('a block of one lead is the plain course', () => {
  assert.deepEqual(makeTouch(['3.1'], 3), makeCourse('3.1', 3));
  assert.throws(() => makeTouch(['3.1'], 3, { maxChanges: 4 }), /does not come back/);
});

test('ringing stops at the first lead end in rounds, even part way through the block', () => {
  for (const calls of ['pppppp', 'ppppppp', 'p'.repeat(60)]) {
    const { course, notation } = build({ kind: 'calls', calls });
    assert.equal(course.rows.length - 1, 60, calls);
    assert.equal(course.leads, 5);
    assert.ok(isTrue(course));
    assert.match(notation, /rung until rounds comes back after 5 leads/);
  }
});

test('the empty-field example is valid for its bell count', () => {
  for (const bells of [3, 4, 5, 6]) {
    let message = '';
    try { checkNotation('', bells); } catch (error) { message = error.message; }
    const example = message.match(/for example (\S+) for/)[1];
    checkNotation(example, bells);
  }
});

test('every block of the longest length stays within the cap', () => {
  const { course } = build({ kind: 'calls', calls: 'bsp'.repeat(MAX_LEADS / 3) });
  assert.ok(course.rows.length - 1 <= MAX_LEADS * 6 * 12);
});

test('own notation: only 3 to 6 bells, and problems are explained', () => {
  checkNotation('x.14.x.12', 4);
  checkNotation(' -14-12 ', 4);
  for (const bells of [2, 7, 8, 9, 3.5, NaN]) assert.throws(() => checkNotation('x', bells), /3, 4, 5 or 6/);
  assert.throws(() => build({ kind: 'own', bells: 8, notation: 'x.18' }), /3, 4, 5 or 6/);
  assert.throws(() => checkNotation('', 4), /Type some notation/);
  assert.throws(() => checkNotation('x.14,12', 4), /Commas/);
  assert.throws(() => checkNotation('14 12', 4), /Put a dot/);
  assert.throws(() => checkNotation('x.'.repeat(MAX_NOTATION), 4), /too long/);
  assert.throws(() => checkNotation('x.1', 4), /^Error: Change 2 \("1"\): the bell in position 4 has nobody/);
});

test('repeated rows are reported kindly', () => {
  const { course } = build({ kind: 'own', bells: 3, notation: '3.3.3.1' });
  assert.equal(isTrue(course), false);
  assert.match(truthText(course), /can still be a fine braid/);
});

test('verdict wording for every state', () => {
  const plait = build({ kind: 'own', bells: 3, notation: '1.3' }).course;
  assert.match(verdictText(plait, 'woven'), /^Tangled\..*Borromean/);
  assert.match(verdictText(plait, 'layered'), /^Comes apart\..*height/);
  const still = build({ kind: 'own', bells: 3, notation: '123' }).course;
  assert.equal(verdict(still, 'woven'), 'comes-apart');
  assert.match(verdictText(still, 'woven'), /never cross/);
  const unknown = verdictText(plait, 'woven', 'undetermined');
  assert.match(unknown, /^Cannot tell\./);
  assert.match(unknown, /does not show that the ribbons come apart/);
});

test('share links round-trip', () => {
  const cases = [
    { pattern: methodPattern(7), rule: 'layered', bell: 2 },
    { pattern: { kind: 'own', bells: 4, notation: 'x.14.x.12' }, rule: 'woven', bell: 0 },
    { pattern: { kind: 'own', bells: 6, notation: '-16-12' }, rule: 'woven', bell: 6 },
    { pattern: { kind: 'calls', calls: EXTENT_CALLS }, rule: 'woven', bell: 1 },
    ...METHODS.map((_, i) => ({ pattern: methodPattern(i), rule: 'woven', bell: 0 })),
  ];
  for (const c of cases) assert.deepEqual(decodeHash(encodeHash(c)), c);
  assert.equal(encodeHash(cases[3]), '#calls=ppppbbsppb&bell=1');
});

test('links survive punctuation, empty parts and added parameters', () => {
  const plait = { pattern: methodPattern(0), rule: 'layered', bell: 0 };
  const good = '#method=plain-hunt-on-three&rule=layered';
  for (const hash of [`${good}.`, `${good}).`, `${good}!?;:,`, `${good}&`, '#&method=plain-hunt-on-three&&rule=layered',
    `${good}&utm_source=x&fbclid=%`, `${good}&flag`]) {
    assert.deepEqual(decodeHash(hash), plait, hash);
  }
  assert.equal(decodeHash('#method=plain-hunt-on-three&rule=sideways&utm=1'), null);
});

test('over-long links are refused before anything else', () => {
  const link = '#method=plain-hunt-on-three&utm=';
  const padded = (length) => link + 'a'.repeat(length - link.length);
  assert.ok(decodeHash(padded(MAX_HASH)));
  assert.equal(decodeHash(padded(MAX_HASH + 1)), null);
});

test('spaces are left out of links, so a spaced-out pattern still fits', () => {
  const notation = `x${' '.repeat(190)}.x`;
  const hash = encodeHash({ pattern: { kind: 'own', bells: 4, notation }, rule: 'woven', bell: 0 });
  assert.equal(hash, '#bells=4&own=x.x');
  assert.ok(decodeHash(hash));
});

test('malformed and hostile links are refused', () => {
  const bad = [
    '', '#', '#nonsense', '#=', '#method', '#method=', '#method=unknown', '#method=__proto__',
    '#method=plain-hunt-on-three&method=plain-hunt-on-three',
    '#method=plain-hunt-on-three&calls=p',
    '#method=plain-hunt-on-three&rule=sideways', '#method=plain-hunt-on-three&rule=constructor',
    '#method=plain-hunt-on-three&bell=4', '#method=plain-hunt-on-three&bell=-1', '#method=plain-hunt-on-three&bell=1e0',
    '#method=plain-hunt-on-three&bells=3', '#own=x.14', '#bells=4', '#bells=7&own=x', '#bells=9&own=9', '#bells=04&own=x',
    '#bells=4&own=x.1', '#bells=4&own=%', '#bells=4&own=%E0%A4%A', '#bells=4&own=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E',
    `#bells=4&own=${'x.'.repeat(150)}14`, '#calls=', '#calls=q', '#calls=PB', `#calls=${'p'.repeat(MAX_LEADS + 1)}`,
    `#calls=${'p'.repeat(MAX_HASH)}`, '#toString=1', '#__proto__=1',
  ];
  for (const hash of bad) assert.equal(decodeHash(hash), null, hash);
  assert.equal(decodeHash(undefined), null);
});

function card(pattern, rule = 'woven', extra = {}) {
  const { name, notation, course } = build(pattern);
  const signed = signCrossings(course, rule);
  return {
    course,
    signed,
    text: renderCard({ name, notation, ruleWords: 'Woven', verdict: verdictText(course, rule), course, signed, ...extra }),
  };
}

test('the card draws every crossing with the engine’s over strand on top, in greys only', () => {
  const { text, signed } = card(methodPattern(2));
  const drawn = [...text.matchAll(/data-change="(\d+)" data-position="(\d+)" data-over="(\d)"/g)].map((m) => m.slice(1).join(':'));
  assert.deepEqual(drawn, signed.map((c) => `${c.change}:${c.position}:${c.sign > 0 ? c.left : c.right}`));
  for (const [colour] of text.matchAll(/#[0-9a-f]{6}/g)) {
    assert.equal(new Set([colour.slice(1, 3), colour.slice(3, 5), colour.slice(5)]).size, 1, colour);
  }
  assert.doesNotMatch(text, /class="b\d|var\(|href=|<script|Excerpt/);
});

/** The column headings, checked to run on from 1 without gaps. */
function headings(text) {
  const ranges = [...text.matchAll(/>Changes (\d+)–(\d+)</g)].map((m) => [Number(m[1]), Number(m[2])]);
  ranges.forEach(([from], i) => assert.equal(from, i ? ranges[i - 1][1] + 1 : 1));
  return ranges;
}

test('cards have a physical width and a page-like shape, and very long ones say they are an excerpt', () => {
  const huge = card({ kind: 'calls', calls: 'pppbppsppbppppsbppsssppbpsbppbpppbppsspsppsbpppbppps' });
  assert.ok(huge.course.rows.length - 1 > MAX_ROWS);
  assert.match(huge.text, new RegExp(`Excerpt: only the first ${MAX_ROWS} of ${huge.course.rows.length - 1}`));
  assert.equal(headings(huge.text).at(-1)[1], MAX_ROWS);
  const extent = card({ kind: 'calls', calls: EXTENT_CALLS }).text;
  assert.equal(headings(extent).at(-1)[1], 720);
  assert.doesNotMatch(extent, /Excerpt/);
  for (const text of [huge.text, extent, ...METHODS.map((_, i) => card(methodPattern(i)).text)]) {
    const root = text.match(/<svg [^>]*>/)[0];
    assert.match(root, / width="190mm" /);
    assert.doesNotMatch(root, / height=/);
    const [, width, height] = root.match(/viewBox="0 0 (\d+) (\d+)"/);
    assert.ok(height / width <= MAX_ASPECT, `${width} x ${height}`);
  }
});

test('the card names the followed bell', () => {
  assert.match(card(methodPattern(7), 'woven', { highlight: 2 }).text, /The black ribbon is bell 2\./);
  assert.doesNotMatch(card(methodPattern(7)).text, /black ribbon/);
});

test('card text is escaped', () => {
  const { text } = card(methodPattern(0), 'woven', { name: '<script>&"\u0001' });
  assert.doesNotMatch(text, /<script>|\u0001/);
  assert.match(text, /&#60;script&#62;&#38;&#34;/);
});

test('wrapping splits words that are too long', () => {
  assert.deepEqual(wrap('ab cd efghijklm n', 4), ['ab', 'cd', 'efgh', 'ijkl', 'm n']);
});
