// Rows, crossings, truth and permutation cycles.
import { parseNotation } from './notation.js';

export const MAX_CHANGES = 10000;

export const rounds = (stage) => Array.from({ length: stage }, (_, i) => i + 1);
export const rowText = (row) => row.join('');
export const isRounds = (row) => row.every((bell, i) => bell === i + 1);

/** Apply one change to a row, returning the new row and the crossings it makes. */
export function applyChange(row, swaps, change) {
  const next = row.slice();
  const crossings = swaps.map((position) => {
    const left = row[position - 1];
    const right = row[position];
    next[position - 1] = right;
    next[position] = left;
    return { change, position, left, right };
  });
  return { row: next, crossings };
}

/** Ring leads until rounds returns. rows[0] is the opening rounds. */
export function makeCourse(leadText, stage, options) {
  return makeTouch([leadText], stage, options);
}

/**
 * Ring a block of leads, which may differ from each other (calls), and repeat the whole
 * block until it ends in rounds. rows[0] is the opening rounds.
 */
export function makeTouch(leadTexts, stage, { maxChanges = MAX_CHANGES } = {}) {
  const block = leadTexts.map((text) => parseNotation(text, stage));
  const rows = [rounds(stage)];
  const crossings = [];
  let leads = 0;
  let blocks = 0;
  let leadHead;
  do {
    for (const lead of block) {
      if (rows.length - 1 + lead.length > maxChanges) {
        throw new Error(`Course does not come back to rounds within ${maxChanges} changes.`);
      }
      for (const { swaps } of lead) {
        const step = applyChange(rows[rows.length - 1], swaps, rows.length - 1);
        rows.push(step.row);
        crossings.push(...step.crossings);
      }
      leads++;
      leadHead ??= rows[rows.length - 1];
    }
    blocks++;
  } while (!isRounds(rows[rows.length - 1]));
  return { stage, leadLength: block[0].length, leadHead, leads, blocks, rows, crossings };
}

/** True if no row repeats, counting the final rounds but not the opening one. */
export function isTrue(course) {
  const later = course.rows.slice(1).map(rowText);
  return new Set(later).size === later.length;
}

/** Number of cycles of the permutation that takes rounds to `row`. */
export function cycleCount(row) {
  const seen = new Set();
  let cycles = 0;
  for (let start = 1; start <= row.length; start++) {
    if (seen.has(start)) continue;
    cycles++;
    for (let i = start; !seen.has(i); i = row[i - 1]) seen.add(i);
  }
  return cycles;
}
