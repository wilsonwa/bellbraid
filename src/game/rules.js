// The game as a pure state machine. A change is text: "1+3-" when the level lets you
// choose who goes over, "13" when it does not (the lower number goes over).
import { isLoose, withoutRibbon, linkSums } from '../engine/word.js';

/** The swaps of a change, as written: [{position, sign}], sign 0 when the level does not choose. */
export function parseChange(text, choose) {
  const pattern = choose ? /(\d)([+-])/y : /(\d)/y;
  const swaps = [];
  pattern.lastIndex = 0;
  while (pattern.lastIndex < text.length) {
    const found = pattern.exec(text);
    if (!found) throw new Error(`Unreadable change "${text}".`);
    swaps.push({ position: Number(found[1]), sign: choose ? (found[2] === '+' ? 1 : -1) : 0 });
  }
  return swaps;
}

export const writeChange = (swaps, choose) => [...swaps]
  .sort((a, b) => a.position - b.position)
  .map((s) => `${s.position}${choose ? (s.sign > 0 ? '+' : '-') : ''}`).join('');

export const rowText = (row) => row.join('');
const rounds = (n) => Array.from({ length: n }, (_, i) => i + 1);
export const isHome = (state) => state.rows.at(-1).every((bell, i) => bell === i + 1);
/** Rows the player has added. */
export const added = (state) => state.changes.length - state.level.start.length;
/** Rows rung after the opening rounds, which counts only once it is returned to. */
export const rung = (state) => new Set(state.rows.slice(1).map(rowText));
const factorial = (n) => (n < 2 ? 1 : n * factorial(n - 1));

function apply(state, swaps, text) {
  const before = state.rows.at(-1);
  const row = [...before];
  const crossings = swaps.map(({ position, sign }) => {
    const [left, right] = [before[position - 1], before[position]];
    row[position - 1] = right;
    row[position] = left;
    return { change: state.changes.length, position, left, right, sign: sign || (left < right ? 1 : -1) };
  });
  return {
    level: state.level,
    rows: [...state.rows, row],
    changes: [...state.changes, text],
    crossings: [...state.crossings, ...crossings],
  };
}

export function start(level) {
  let state = { level, rows: [rounds(level.bells)], changes: [], crossings: [] };
  for (const text of level.start) state = apply(state, parseChange(text, level.choose), text);
  return state;
}

/** The next state, or {refused: {code, ...}} with what the sentence needs. */
export function ring(state, change) {
  const { level } = state;
  const refuse = (code, values) => ({ refused: { code, ...values } });
  if (level.noRepeat && state.changes.length && isHome(state)) return refuse('finished');
  if (level.maxRows !== undefined && added(state) >= level.maxRows) return refuse('no-rows', { max: level.maxRows });
  const swaps = parseChange(change, level.choose).sort((a, b) => a.position - b.position);
  if (!swaps.length) return refuse('no-swap');
  for (let i = 0; i < swaps.length; i++) {
    if (swaps[i].position < 1 || swaps[i].position >= level.bells) throw new Error(`No such swap in "${change}".`);
    if (i && swaps[i].position - swaps[i - 1].position < 2) {
      return refuse('two-swaps', { bell: state.rows.at(-1)[swaps[i].position - 1] });
    }
  }
  const next = apply(state, swaps, writeChange(swaps, level.choose));
  const row = rowText(next.rows.at(-1));
  if (level.noRepeat && rung(state).has(row)) return refuse('repeat', { row });
  return next;
}

/** One row back; the rows already in place when the level opened stay. */
export function undo(state) {
  if (added(state) === 0) return state;
  return {
    level: state.level,
    rows: state.rows.slice(0, -1),
    changes: state.changes.slice(0, -1),
    crossings: state.crossings.filter((c) => c.change < state.changes.length - 1),
  };
}

const list = (bells) => (bells.length === 1 ? String(bells[0])
  : `${bells.slice(0, -1).join(', ')} or ${bells.at(-1)}`);

/** One entry per chip: {id, text, status: 'met' | 'pending' | 'unmet', rule?}. */
export function goals(state) {
  const { level } = state;
  const { goal } = level;
  const row = rowText(state.rows.at(-1));
  const seen = rung(state);
  const home = state.changes.length > 0 && isHome(state);
  const out = [];
  const chip = (id, text, ok, extra) => out.push({ id, text, status: ok ? 'met' : 'unmet', ...extra });
  const whenHome = (id, text, test) => out.push(home
    ? { id, text, status: test() ? 'met' : 'unmet' }
    : { id, text: `${text}: when home`, status: 'pending' });
  const without = (b) => isLoose(withoutRibbon(state.crossings, b));

  if (goal.row) chip('row', `Reach ${goal.row}`, row === goal.row);
  if (goal.visit) for (const r of goal.visit) chip(`visit-${r}`, `Ring ${r}`, seen.has(r));
  if (goal.allRows) {
    const all = factorial(level.bells);
    chip('allRows', `All ${all} rows: ${seen.size}`, seen.size === all);
  }
  if (goal.home) chip('home', 'Home', home);
  if (goal.braid === 'loose') whenHome('braid', 'Comes apart', () => isLoose(state.crossings));
  if (goal.braid === 'tangled') whenHome('braid', 'Stays tangled', () => !isLoose(state.crossings));
  if (goal.unlinked) {
    whenHome('unlinked', 'No two linked', () => Object.values(linkSums(state.crossings, level.bells)).every((s) => !s));
  }
  if (goal.looseWithout) {
    const bells = goal.looseWithout;
    const text = bells.length === level.bells ? 'Loose without any one' : `Loose without ${list(bells)}`;
    whenHome('looseWithout', text, () => bells.every(without));
  }
  if (goal.tangledWithout) {
    whenHome('tangledWithout', `Tangled without ${list(goal.tangledWithout)}`,
      () => !goal.tangledWithout.some(without));
  }
  if (level.noRepeat) chip('noRepeat', 'No row twice', true, { rule: true });
  if (level.maxRows !== undefined) {
    chip('maxRows', `At most ${level.maxRows} rows: ${level.maxRows - added(state)} left`, true, { rule: true });
  }
  return out;
}

/** A level is judged only after a change the player rang. */
export const won = (state) => added(state) > 0 && goals(state).every((g) => g.status === 'met');
