import test from 'node:test';
import assert from 'node:assert/strict';
import { reduceWord, isLoose, withoutRibbon, linkSums } from '../../src/engine/word.js';

/** "1+2-" as a word. */
const w = (text) => [...text.matchAll(/(\d)([+-])/g)].map((m) => ({ position: Number(m[1]), sign: m[2] === '+' ? 1 : -1 }));

// Artin's action on the free group: a second exact test, sharing nothing with the engine.
function artinTrivial(word, n) {
  const join = (...parts) => {
    const out = [];
    for (const part of parts) {
      for (const x of part) {
        if (out.length && out.at(-1) === -x) out.pop();
        else out.push(x);
      }
    }
    return out;
  };
  const inverse = (v) => v.map((x) => -x).reverse();
  const image = Array.from({ length: n }, (_, i) => [i + 1]);
  for (const { position: i, sign } of word) {
    const [a, b] = [image[i - 1], image[i]];
    if (sign > 0) [image[i - 1], image[i]] = [join(a, b, inverse(a)), a];
    else [image[i - 1], image[i]] = [b, join(inverse(b), a, b)];
  }
  return image.every((v, i) => v.length === 1 && v[0] === i + 1);
}

function random(seed) {
  let a = seed;
  return (below) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * below);
  };
}

test('handle reduction agrees with Artin\'s action on 12,000 seeded words', () => {
  const r = random(7);
  const crossing = (n) => ({ position: 1 + r(n - 1), sign: r(2) ? 1 : -1 });
  const counts = { true: 0, false: 0 };
  for (let k = 0; k < 12000; k++) {
    const n = 3 + (k % 4);
    let word = Array.from({ length: r(13) }, () => crossing(n));
    if (r(10) < 7) { // loose by construction, sometimes spoiled
      word = [];
      for (let j = r(3) + 1; j > 0; j--) {
        const i = 1 + r(n - 2);
        const s = r(2) ? 1 : -1;
        const u = [crossing(n), crossing(n)];
        const relation = [[i, s], [i + 1, s], [i, s], [i + 1, -s], [i, -s], [i + 1, -s]]
          .map(([position, sign]) => ({ position, sign }));
        const back = [...u].reverse().map((c) => ({ position: c.position, sign: -c.sign }));
        word.splice(r(word.length + 1), 0, ...u, ...relation, ...back);
      }
      if (r(10) < 3) {
        const p = r(word.length);
        word[p] = { position: word[p].position, sign: -word[p].sign };
      }
    }
    const loose = isLoose(word);
    assert.equal(loose, artinTrivial(word, n), `${n}: ${JSON.stringify(word)}`);
    counts[loose]++;
  }
  assert.ok(counts.true >= 1000 && counts.false >= 1000, JSON.stringify(counts));
});

test('the braid relations and a crossing undone are loose', () => {
  assert.ok(isLoose(w('1+2+1+2-1-2-')));
  assert.ok(isLoose(w('1+3+1-3-')));
  assert.ok(isLoose(w('2+2-')));
  assert.ok(isLoose([]));
  assert.ok(!isLoose(w('1+1+')));
});

test('the hair plait holds, but not without any one ribbon', () => {
  const plait = w('1+2-1+2-1+2-');
  assert.ok(!isLoose(plait));
  assert.ok(reduceWord(plait).length > 0);
  for (const bell of [1, 2, 3]) assert.ok(isLoose(withoutRibbon(plait, bell)), `without ${bell}`);
  assert.deepEqual(linkSums(plait, 3), { '1-2': 0, '1-3': 0, '2-3': 0 });
});

test('taking a ribbon away drops its crossings and closes the gap', () => {
  assert.deepEqual(withoutRibbon(w('1+2+1+'), 1), w('1+'));
  assert.deepEqual(withoutRibbon(w('2-1+'), 1), w('1-'));
  assert.deepEqual(linkSums(w('1+1+'), 3), { '1-2': 2, '1-3': 0, '2-3': 0 });
});
