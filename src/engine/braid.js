// Crossing rules and what can honestly be said about the resulting braid.
import { isRounds } from './course.js';

/** +1: the strand starting on the left passes over. -1: it passes under. */
export const RULES = {
  woven: (c) => (c.position % 2 === 1 ? 1 : -1),
  layered: (c) => (c.left < c.right ? 1 : -1),
};

function ruleFunction(rule) {
  const fn = typeof rule === 'function' ? rule : RULES[rule];
  if (!fn) throw new Error(`Unknown crossing rule "${rule}".`);
  return fn;
}

export function signCrossings(course, rule) {
  const sign = ruleFunction(rule);
  return course.crossings.map((c) => ({ ...c, sign: sign(c) }));
}

/** Half the sum of crossing signs per pair; null if the course does not return to rounds. */
export function linkingNumbers(course, rule) {
  if (!isRounds(course.rows[course.rows.length - 1])) return null;
  const sums = {};
  for (let a = 1; a <= course.stage; a++) {
    for (let b = a + 1; b <= course.stage; b++) sums[`${a}-${b}`] = 0;
  }
  for (const c of signCrossings(course, rule)) {
    sums[`${Math.min(c.left, c.right)}-${Math.max(c.left, c.right)}`] += c.sign;
  }
  for (const key of Object.keys(sums)) sums[key] /= 2;
  return sums;
}

// Burau certificate. The prime is below 2^26 so every product stays an exact integer.
export const PRIME = 1000003;
export const T = 12345;

function power(base, exponent) {
  let result = 1;
  for (let b = base, e = exponent; e > 0; e >>= 1) {
    if (e & 1) result = (result * b) % PRIME;
    b = (b * b) % PRIME;
  }
  return result;
}
const T_INVERSE = power(T, PRIME - 2);
const mod = (v) => ((v % PRIME) + PRIME) % PRIME;

/**
 * Whether the Burau matrix of the braid, at t = T mod PRIME, is the identity.
 * Each generator only mixes two adjacent columns, so it is applied as a column operation.
 */
export function burauIsIdentity(course, rule) {
  const n = course.stage;
  const m = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (const { position, sign } of signCrossings(course, rule)) {
    const a = position - 1;
    const b = position;
    for (const row of m) {
      const x = row[a];
      const y = row[b];
      if (sign > 0) {
        row[a] = mod(x * (1 - T) + y);
        row[b] = mod(x * T);
      } else {
        row[a] = mod(y * T_INVERSE);
        row[b] = mod(x + y * (1 - T_INVERSE));
      }
    }
  }
  return m.every((row, i) => row.every((v, j) => v === (i === j ? 1 : 0)));
}

/**
 * 'comes-apart'  the course returns to rounds, and the rule is layered or nothing ever crosses.
 * 'tangled'      returns to rounds and the Burau matrix is not the identity (ends held fixed).
 * 'undetermined' anything else. An identity Burau matrix never proves a braid comes undone.
 */
export function verdict(course, rule) {
  ruleFunction(rule);
  if (!isRounds(course.rows[course.rows.length - 1])) return 'undetermined';
  if (course.crossings.length === 0) return 'comes-apart'; // nothing to untangle
  if (rule === 'layered') return 'comes-apart';
  return burauIsIdentity(course, rule) ? 'undetermined' : 'tangled';
}
