// Exhaustive solver, one row at a time, merging equal states and pruning nothing.
// Used by the tests only; the page never loads it. Braids are held as Dynnikov coordinates,
// which only the trivial braid leaves unchanged, so equal braids have equal numbers.
import { parseChange, writeChange } from './rules.js';

const up = (x) => Math.max(x, 0);
const down = (x) => Math.min(x, 0);
export const origin = (ribbons) => Array.from({ length: 2 * ribbons }, (_, i) => i % 2);

/** Apply one crossing to a vector of coordinates, returning a new one. */
export function cross(v, position, sign) {
  const k = 2 * position - 2;
  const [a, b, c, d] = [v[k], v[k + 1], v[k + 2], v[k + 3]];
  let w;
  if (sign > 0) {
    const z = a - down(b) - c + up(d);
    w = [a + up(b) + up(up(d) - z), d - up(z), c + down(d) + down(down(b) + z), b + up(z)];
  } else {
    const z = a + down(b) - c - up(d);
    w = [a - up(b) - up(up(d) + z), d + down(z), c - down(d) - down(down(b) - z), b - down(z)];
  }
  const out = v.slice();
  for (let j = 0; j < 4; j++) {
    if (!Number.isSafeInteger(w[j])) throw new Error('Braid coordinates grew too large.');
    out[k + j] = w[j] + 0; // never -0
  }
  return out;
}

export const trivial = (v) => v.every((x, i) => x === i % 2);

function permutations(items) {
  if (!items.length) return [[]];
  return items.flatMap((x) => permutations(items.filter((y) => y !== x)).map((rest) => [x, ...rest]));
}
const swapSets = (n, i = 1) => (i >= n ? [[]]
  : [...swapSets(n, i + 1), ...swapSets(n, i + 2).map((rest) => [i, ...rest])]);

function changesFor(level) {
  return swapSets(level.bells).filter((s) => s.length).flatMap((set) => {
    let signs = [[]];
    for (let i = 0; i < set.length; i++) {
      signs = signs.flatMap((s) => (level.choose ? [[...s, 1], [...s, -1]] : [[...s, 0]]));
    }
    return signs.map((s) => set.map((position, i) => ({ position, sign: s[i] })));
  });
}

/**
 * Every shortest answer: {par, solutions, luckOneIn, choiceBits, difficulty, solution}, or
 * null if there is none. `onState(row, word, braid)` is told of each new state reached,
 * with one word that leads there.
 */
export function solve(level, { onState } = {}) {
  const n = level.bells;
  const { goal } = level;
  const rows = permutations(Array.from({ length: n }, (_, i) => i + 1));
  const texts = rows.map((r) => r.join(''));
  const idOf = new Map(texts.map((t, i) => [t, i]));
  const home = 0;
  const changes = changesFor(level);
  const names = changes.map((c) => writeChange(c, level.choose));
  const after = rows.map((row) => changes.map((swaps) => {
    const next = row.slice();
    for (const { position: p } of swaps) [next[p - 1], next[p]] = [next[p], next[p - 1]];
    return idOf.get(next.join(''));
  }));

  // Which rows are remembered: all of them when a rule or goal needs it, else only targets.
  const targets = (goal.visit ?? []).map((t) => idOf.get(t));
  const every = !!(level.noRepeat || goal.allRows);
  if (every && rows.length > 30) throw new Error('Too many rows for a bit mask.');
  const bit = (row) => {
    if (every) return 1 << row;
    const t = targets.indexOf(row);
    return t < 0 ? 0 : 1 << t;
  };
  const wanted = targets.reduce((m, t) => m | bit(t), 0);
  const all = goal.allRows ? (1 << rows.length) - 1 : 0;

  const braided = level.choose;
  const taken = [...new Set([...(goal.looseWithout ?? []), ...(goal.tangledWithout ?? [])])].sort();
  const pair = (a, b) => (a < b ? (a - 1) * n + b : (b - 1) * n + a);

  function step(s, c) {
    if (level.noRepeat && s.row === home && s.mask) return null; // finished
    const row = after[s.row][c];
    if (level.noRepeat && s.mask & bit(row)) return null;
    const t = { row, mask: s.mask | bit(row), braid: s.braid, links: s.links, less: s.less, path: null };
    if (!braided) return t;
    const before = rows[s.row];
    const swaps = changes[c].map(({ position, sign }) => ({
      position, sign: sign || (before[position - 1] < before[position] ? 1 : -1),
    }));
    for (const { position, sign } of swaps) t.braid = cross(t.braid, position, sign);
    if (goal.unlinked) {
      t.links = s.links.slice();
      for (const { position, sign } of swaps) t.links[pair(before[position - 1], before[position])] += sign;
    }
    t.less = s.less.map((v, k) => {
      const at = before.indexOf(taken[k]) + 1;
      return swaps.reduce((u, { position: i, sign }) =>
        (i === at || i + 1 === at ? u : cross(u, i - (i > at ? 1 : 0), sign)), v);
    });
    if (onState) t.path = [...s.path, ...swaps];
    return t;
  }

  const key = braided
    ? (s) => `${s.row}|${s.mask}|${s.braid}|${s.links}|${s.less.join(';')}`
    : (s) => s.mask * 1024 + s.row;

  const without = (s, bell) => trivial(s.less[taken.indexOf(bell)]);
  const isWon = (s) =>
    (!goal.home || s.row === home) &&
    (!goal.row || texts[s.row] === goal.row) &&
    (s.mask & wanted) === wanted &&
    (s.mask & all) === all &&
    (!goal.braid || trivial(s.braid) === (goal.braid === 'loose')) &&
    (!goal.unlinked || s.links.every((x) => x === 0)) &&
    (goal.looseWithout ?? []).every((b) => without(s, b)) &&
    (goal.tangledWithout ?? []).every((b) => !without(s, b));

  let first = {
    row: home, mask: 0, braid: origin(n), links: new Array(n * n).fill(0),
    less: taken.map(() => origin(n - 1)), path: [],
  };
  for (const text of level.start) {
    const c = names.indexOf(writeChange(parseChange(text, level.choose), level.choose));
    first = step(first, c);
  }

  // ways: number of answers so far that lead here; chance: of even random choice being here.
  let layer = [{ state: first, ways: 1, chance: 1, answer: [] }];
  const limit = level.maxRows ?? 30;
  for (let par = 1; par <= limit && layer.length; par++) {
    const next = new Map();
    let solutions = 0;
    let luck = 0;
    let solution = null;
    for (const { state, ways, chance, answer } of layer) {
      const legal = [];
      for (let c = 0; c < changes.length; c++) {
        const t = step(state, c);
        if (t) legal.push([c, t]);
      }
      for (const [c, t] of legal) {
        const p = chance / legal.length;
        if (isWon(t)) {
          solutions += ways;
          luck += p;
          solution ??= [...answer, names[c]];
          continue;
        }
        const k = key(t);
        const found = next.get(k);
        if (found) {
          found.ways += ways;
          found.chance += p;
        } else {
          next.set(k, { state: t, ways, chance: p, answer: [...answer, names[c]] });
          onState?.(rows[t.row], t.path, t.braid);
        }
      }
    }
    if (solutions) {
      const choiceBits = Math.round(-Math.log2(luck) * 10) / 10;
      return {
        par, solutions, luckOneIn: Math.round(1 / luck), choiceBits,
        difficulty: 1 + [3, 7, 11, 15].filter((x) => choiceBits > x).length, solution,
      };
    }
    layer = [...next.values()];
  }
  return null;
}
