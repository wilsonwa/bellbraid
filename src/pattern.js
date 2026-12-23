// What is being rung: a built-in method, typed notation, or Plain Bob Minor with calls.
// Also the share link and the words about a result. Pure: no DOM. Anything that arrives
// here from the address bar is untrusted.
import { METHODS } from './engine/methods.js';
import { parseNotation } from './engine/notation.js';
import { makeCourse, makeTouch, isTrue } from './engine/course.js';
import { verdict, linkingNumbers } from './engine/braid.js';

/** Sound, colours and tuning exist for these numbers of bells only. */
export const STAGES = [3, 4, 5, 6];
export const MAX_NOTATION = 200;
export const MAX_LEADS = 60;
export const MAX_HASH = 600;
export const EXAMPLES = { 3: '3.1', 4: 'x.14', 5: '5.1', 6: 'x.16' };

const PLAIN_BOB_BODY = 'x.16.x.16.x.16.x.16.x.16.x';
export const CALLS = {
  p: { name: 'plain', end: '12' },
  b: { name: 'bob', end: '14' },
  s: { name: 'single', end: '1234' },
};
/** Ten calls which, rung six times, give all 720 rows of six bells once each. */
export const EXTENT_CALLS = 'ppppbbsppb';

export const slug = (name) => name.toLowerCase().replace(/ /g, '-');
export const methodPattern = (index) => ({ kind: 'method', method: slug(METHODS[index].name) });
export const methodIndex = (id) => METHODS.findIndex((m) => slug(m.name) === id);

/** Check typed notation; throws an Error whose message is fit to show beside the field. */
export function checkNotation(text, stage) {
  if (!STAGES.includes(stage)) throw new Error('This page rings 3, 4, 5 or 6 bells.');
  if (text.length > MAX_NOTATION) throw new Error(`That is too long: ${MAX_NOTATION} characters at most.`);
  if (text.trim() === '') throw new Error(`Type some notation, for example ${EXAMPLES[stage]} for ${stage} bells.`);
  if (text.includes(',')) {
    throw new Error('Commas (the mirror-image shorthand) are not understood here. Write every change out, with dots between.');
  }
  if (/\d\s+\d/.test(text)) throw new Error('Put a dot between changes, not just a space.');
  try {
    parseNotation(text, stage);
  } catch (error) {
    throw new Error(error.message.replace('odd gap: ', ''));
  }
}

/** Build the course for a pattern. Throws if the pattern is not a valid one. */
export function build(pattern) {
  if (pattern.kind === 'method') {
    const method = METHODS[methodIndex(pattern.method)];
    if (!method) throw new Error('Unknown method.');
    return { name: method.name, notation: method.lead, course: makeCourse(method.lead, method.stage) };
  }
  if (pattern.kind === 'own') {
    checkNotation(pattern.notation, pattern.bells);
    return {
      name: `Your own pattern on ${pattern.bells} bells`,
      notation: pattern.notation.trim(),
      course: makeCourse(pattern.notation, pattern.bells),
    };
  }
  const { calls } = pattern;
  if (typeof calls !== 'string' || calls.length > MAX_LEADS || !/^[pbs]+$/.test(calls)) {
    throw new Error('Unknown calls.');
  }
  const course = makeTouch([...calls].map((c) => `${PLAIN_BOB_BODY}.${CALLS[c].end}`), 6);
  return {
    name: /^p+$/.test(calls) ? 'Plain Bob Minor' : 'Plain Bob Minor with calls',
    notation: `calls ${calls} (p plain, b bob, s single), ${blockText(calls.length, course.leads)}; ` +
      `each lead is ${PLAIN_BOB_BODY} then 12, 14 or 1234`,
    course,
  };
}

export const times = (n) => (n === 1 ? 'once' : `${n} times`);

/** How often a block of calls is rung, when ringing stops at the first lead end in rounds. */
export function blockText(length, leads) {
  if (leads % length === 0) return `rung ${times(leads / length)}`;
  return `rung until rounds comes back after ${leads} ${leads === 1 ? 'lead' : 'leads'}`;
}
const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));

/** What to say about repeated rows. */
export function truthText(course) {
  const changes = course.rows.length - 1;
  if (!isTrue(course)) {
    return 'Some rows come round more than once (ringers call that false). It can still be a fine braid.';
  }
  if (changes === factorial(course.stage)) {
    return `Every one of the ${changes} possible rows on ${course.stage} bells, once each.`;
  }
  return 'No row is rung twice.';
}

/** Three ribbons crossing in places 1, 2 alternately, six times: joined up, the Borromean rings. */
const isHairPlait = (course) => course.stage === 3 && course.crossings.length === 6 &&
  course.crossings.every((c, i) => i === 0 || c.position !== course.crossings[i - 1].position);

export function verdictText(course, rule, result = verdict(course, rule)) {
  if (result === 'comes-apart') {
    if (course.crossings.length === 0) return 'Comes apart. These ribbons never cross, so there is nothing to untangle.';
    return `Comes apart. Each ribbon lies at its own height, bell 1 on top and bell ${course.stage} underneath, ` +
      'so they slide straight without passing through each other.';
  }
  if (result === 'tangled') {
    let text = 'Tangled. With both ends held still, no amount of pulling will straighten these ribbons.';
    if (isHairPlait(course)) {
      text += ' Yet join each ribbon’s ends into a loop and you get the Borromean rings: no two loops are linked, but all three hold together.';
    } else if (Object.values(linkingNumbers(course, rule)).every((v) => v === 0)) {
      text += ' This is despite every pair of ribbons having a linking number (a count of how often two wind round each other) of zero.';
    }
    return text;
  }
  return 'Cannot tell. The check found no tangle, but it can miss some, so this does not show that the ribbons come apart.';
}

/* ---------- share link ---------- */

/** The part of the address after "#". Defaults are left out. */
export function encodeHash({ pattern, rule, bell }) {
  const parts = pattern.kind === 'method' ? [`method=${pattern.method}`]
    : pattern.kind === 'own' ? [`bells=${pattern.bells}`, `own=${encodeURIComponent(pattern.notation.replace(/\s+/g, ''))}`]
      : [`calls=${pattern.calls}`];
  if (rule !== 'woven') parts.push(`rule=${rule}`);
  if (bell) parts.push(`bell=${bell}`);
  return `#${parts.join('&')}`;
}

/**
 * Returns { pattern, rule, bell }, or null. Punctuation picked up from the sentence around a
 * link, empty parts and parameters added by others are dropped; our own values are strict.
 */
export function decodeHash(hash) {
  if (typeof hash !== 'string' || hash.length > MAX_HASH) return null;
  const values = new Map();
  try {
    for (const part of hash.replace(/^#/, '').replace(/[.,;:!?)]+$/, '').split('&')) {
      const at = part.indexOf('=');
      const key = part.slice(0, at);
      if (at < 1 || !['method', 'bells', 'own', 'calls', 'rule', 'bell'].includes(key)) continue;
      if (values.has(key)) return null;
      values.set(key, decodeURIComponent(part.slice(at + 1)));
    }
    if (['method', 'own', 'calls'].filter((k) => values.has(k)).length !== 1) return null;
    if (values.has('own') !== values.has('bells')) return null;

    let pattern;
    if (values.has('method')) pattern = { kind: 'method', method: values.get('method') };
    else if (values.has('calls')) pattern = { kind: 'calls', calls: values.get('calls') };
    else {
      if (!/^[3-6]$/.test(values.get('bells'))) return null;
      pattern = { kind: 'own', bells: Number(values.get('bells')), notation: values.get('own') };
    }
    const { course } = build(pattern);
    const rule = values.get('rule') ?? 'woven';
    const bell = values.get('bell') ?? '0';
    if (!['woven', 'layered'].includes(rule) || !/^[0-6]$/.test(bell) || Number(bell) > course.stage) return null;
    return { pattern, rule, bell: Number(bell) };
  } catch {
    return null;
  }
}
