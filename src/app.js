// State and wiring.
import { METHODS, signCrossings, verdict } from './engine/index.js';
import {
  CALLS, EXTENT_CALLS, MAX_LEADS, build, methodPattern, methodIndex, truthText, verdictText,
  encodeHash, decodeHash, blockText,
} from './pattern.js';
import { renderCard } from './card.js';
import { Transport, strikeList, rowBeat } from './timing.js';
import { BELL_INTERVAL } from './constants.js';
import { Bells } from './audio.js';
import {
  layout, cameraFor, rowsInView, drawRibbons, drawLabels, drawPlayhead, positionX, rowY, WINDOW_ABOVE,
} from './ribbon.js';

const $ = (id) => document.getElementById(id);
const svg = $('ribbon');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const LOOKAHEAD = 0.45; // seconds of audio scheduled ahead: rides out a busy or slow device
const TICK_MS = 25;
const LEAD_IN = -0.5; // beats before the first strike
const PULL_MS = 1400;
const SEEK_EARLY = 0.001; // beats: lands just before a row's first strike, so it still sounds
const SCRUB_ABOVE = 12; // courses this short are always shown whole

const state = {
  pattern: methodPattern(0),
  name: '',
  notation: '',
  answer: '', // the verdict for the course under the chosen rule
  course: null,
  signed: null,
  strikes: [],
  rule: 'woven',
  highlight: 0,
  speed: 1,
  phase: 'idle', // idle | playing | paused | ended
  pulled: false,
  pull: 0,
  next: 0, // index of the next strike to schedule
  scheduled: [], // recent [strikeIndex, time] pairs, for tests
};

let context = null;
let bells = null;
let geometry = null;
let camera = 0;
let ticker = 0;
let frame = 0;
let pullStart = 0;
let starting = 0; // token of a start that is waiting for audio, or 0
let attempts = 0;
let onAudioClock = false;

const pageTime = () => performance.now() / 1000;
const transport = new Transport(pageTime, BELL_INTERVAL);

/* ---------- sound and time ---------- */

/**
 * Keep the transport on whichever clock is actually moving: the audio clock while sound
 * is running, otherwise the page clock. The place in the course is carried across.
 */
function syncClock() {
  const usable = !!bells && context.state === 'running';
  if (usable !== onAudioClock) {
    const beat = transport.beat();
    bells.cancelPending();
    onAudioClock = usable;
    transport.now = usable ? () => context.currentTime : pageTime;
    transport.seek(beat);
    if (usable) bells.prepare(state.course.stage);
    if (state.phase === 'playing') resync();
  }
  $('audio-note').hidden = usable;
}

async function openAudio() {
  if (!context) {
    try {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      context = new Context();
      bells = new Bells(context, $('volume').value / 100);
      context.addEventListener('statechange', syncClock);
    } catch {
      context = null;
      bells = null;
    }
  }
  if (context && context.state !== 'running') {
    // resume() may be slow, or stay pending for ever with no output device. Do not wait
    // long; if sound arrives later, syncClock() picks it up.
    const resumed = context.resume().then(syncClock, () => {});
    await Promise.race([resumed, new Promise((r) => setTimeout(r, 600))]);
  }
  syncClock();
}

/** Sound may be scheduled only while the transport is counting in audio time. */
const audible = () => onAudioClock && context.state === 'running';

/** Drop strikes that are scheduled but belong after the transport's present place. */
const cancelPending = () => bells?.cancelPending(onAudioClock ? transport.anchorTime : undefined);

function schedule() {
  const now = transport.now();
  const horizon = now + LOOKAHEAD;
  while (state.next < state.strikes.length) {
    const strike = state.strikes[state.next];
    const time = transport.timeOf(strike.beat);
    if (time > horizon) break;
    // Strikes that are already well past (a throttled tab) are skipped, never bunched up.
    if (time > now - 0.05 && audible()) {
      bells.strike(strike.bell, state.course.stage, Math.max(time, now));
      state.scheduled.push([state.next, time]);
      if (state.scheduled.length > 400) state.scheduled.shift();
    }
    state.next++;
  }
  if (transport.beat() > state.strikes[state.strikes.length - 1].beat + 1.5) finish();
}

/** Point the scheduler at the first strike that has not started yet. */
function resync() {
  const beat = transport.anchorBeat;
  const found = state.strikes.findIndex((s) => s.beat > beat);
  state.next = found < 0 ? state.strikes.length : found;
}

async function start() {
  if (starting) return;
  const token = ++attempts;
  starting = token;
  if (state.pulled) putBack(true);
  update();
  await openAudio();
  if (starting !== token) return; // paused, pulled or changed while waiting
  starting = 0;
  if (audible()) bells.prepare(state.course.stage);
  if (state.phase !== 'paused') transport.seek(LEAD_IN);
  transport.play();
  resync();
  state.phase = 'playing';
  clearInterval(ticker);
  ticker = setInterval(schedule, TICK_MS);
  schedule();
  update();
}

function halt(phase) {
  clearInterval(ticker);
  transport.pause();
  cancelPending();
  state.phase = phase;
  update();
}

function pause() {
  if (starting) {
    starting = 0;
    update();
  } else if (state.phase === 'playing') {
    halt('paused');
  }
}
const finish = () => halt('ended');

function reset() {
  starting = 0;
  clearInterval(ticker);
  transport.pause();
  transport.seek(LEAD_IN);
  bells?.silence();
  state.phase = 'idle';
  state.next = 0;
  state.scheduled = [];
  putBack(true);
}

/** Which row and place are sounding, allowing for output delay. */
function nowSounding() {
  const delay = audible() ? (context.outputLatency || context.baseLatency || 0) / transport.interval : 0;
  const beat = transport.beat() - (transport.playing ? delay : 0);
  const stage = state.course.stage;
  const last = state.course.rows.length - 1;
  let row = 0;
  while (row < last && rowBeat(row + 1, stage) <= beat + SEEK_EARLY * 2) row++;
  const into = beat - rowBeat(row, stage);
  const place = into >= 0 && into < stage ? Math.floor(into) : -1;
  // The line rests on a row while it rings, then glides to the next one.
  let float = row;
  if (row < last && into > stage - 1 && !reducedMotion.matches) {
    const t = (into - (stage - 1)) / (rowBeat(row + 1, stage) - rowBeat(row, stage) - (stage - 1));
    float += t * t * (3 - 2 * t);
  }
  return { row, place, float };
}

/* ---------- moving through the course by hand ---------- */

/** Go to a row while not ringing. Ring or Resume carries on from there. */
function scrub(row) {
  const to = Math.max(0, Math.min(state.course.rows.length - 1, Math.round(row)));
  if (starting || state.phase === 'playing') pause();
  transport.seek(to ? rowBeat(to, state.course.stage) - SEEK_EARLY : LEAD_IN);
  state.phase = to ? 'paused' : 'idle';
  dirty = true;
  update();
}

let shownRow = -1;

/** The row readout, the slider, and which lead of the calls is being rung. */
function showPlace(row) {
  if (row === shownRow) return;
  shownRow = row;
  const changes = state.course.rows.length - 1;
  const lead = Math.min(Math.floor(row / state.course.leadLength), state.course.leads - 1);
  const words = `Row ${row} of ${changes}` +
    (state.pattern.kind === 'calls' ? `, lead ${lead + 1} of ${state.course.leads}` : '');
  $('place').textContent = words;
  $('scrub').value = String(row);
  $('scrub').setAttribute('aria-valuetext', words);
  if (state.pattern.kind !== 'calls') return;
  const current = row ? lead % state.pattern.calls.length : -1;
  [...$('lead-list').children].forEach((item, i) => {
    if (i === current) item.firstElementChild.setAttribute('aria-current', 'step');
    else item.firstElementChild.removeAttribute('aria-current');
  });
}

let wheeled = 0;
function onWheel(event) {
  if (!geometry || geometry.changes <= SCRUB_ABOVE || state.phase === 'playing' || starting || event.ctrlKey) return;
  const at = nowSounding().row;
  const row = state.phase === 'ended' ? geometry.changes : state.phase === 'idle' ? 0 : at;
  // At either end, let the page scroll as usual.
  if ((event.deltaY < 0 && row === 0) || (event.deltaY > 0 && row === geometry.changes)) return;
  event.preventDefault();
  wheeled += event.deltaY * (event.deltaMode === 1 ? 16 : 1);
  const rows = Math.trunc(wheeled / geometry.step);
  if (rows) {
    wheeled -= rows * geometry.step;
    scrub(row + rows);
  }
}

/* ---------- pulling ---------- */

const comesApart = () => state.answer === 'comes-apart';

function pullApart() {
  pause();
  state.pulled = true;
  state.pull = 0;
  pullStart = performance.now();
  $('verdict').textContent = verdictText(state.course, state.rule, state.answer);
  update();
}

function putBack(quiet = false) {
  state.pulled = false;
  state.pull = 0;
  $('verdict').textContent = '';
  if (!quiet) update();
  else requestDraw(true);
}

function pullAmount(time) {
  if (!state.pulled) return 0;
  const t = reducedMotion.matches ? 1 : Math.min(1, (time - pullStart) / PULL_MS);
  // When the answer is unknown, give one tug and let go: claim neither outcome.
  if (state.answer === 'undetermined') return t < 1 ? 0.5 * Math.sin(Math.PI * t) : 0;
  if (reducedMotion.matches) return 1;
  if (comesApart()) return t * t * (3 - 2 * t);
  // Draw tight with one small recoil, then stop.
  return 1 - Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2;
}

/* ---------- drawing ---------- */

let dirty = true;
let drawnPull = -1;
let drawnCamera = NaN;
let drawnRange = [0, 0];

function requestDraw(full = false) {
  if (full) dirty = true;
  if (!frame) frame = requestAnimationFrame(draw);
}

function draw(time) {
  frame = 0;
  const { width, height } = svg.getBoundingClientRect();
  if (!geometry || geometry.width !== width || geometry.height !== height) {
    geometry = layout(state.course, width, height);
    dirty = true;
  }
  const sounding = nowSounding();
  const following = state.phase === 'playing' || state.phase === 'paused';
  const target = cameraFor(geometry, following ? sounding.float : state.phase === 'ended' ? state.course.rows.length - 1 : 0);
  camera = target;
  state.pull = pullAmount(time);
  // A zoomed-out drawing slides to the middle once the row numbers are gone.
  const shift = geometry.view > height && state.pulled ? (geometry.centre - width / 2) * state.pull : 0;
  svg.setAttribute('viewBox', `${shift} ${camera} ${width} ${geometry.view}`);
  const apart = state.pulled && comesApart();
  // Long courses are drawn a few screens at a time, and redrawn as the view nears an edge.
  const long = geometry.changes > WINDOW_ABOVE;
  // Drawing tight squeezes more rows into the view.
  const seen = rowsInView(geometry, camera, state.pulled ? 1.6 : 1);
  if (long && (seen[0] < drawnRange[0] || seen[1] > drawnRange[1])) dirty = true;
  if (dirty || state.pull !== drawnPull || (state.pulled && camera !== drawnCamera)) {
    drawnRange = long ? rowsInView(geometry, camera, 4) : [0, geometry.changes];
    $('braid').innerHTML = drawRibbons(state.course, state.signed, geometry, {
      pull: state.pull, apart, highlight: state.highlight, camera, range: drawnRange,
    });
    $('labels').innerHTML = state.pulled ? '' : drawLabels(state.course, geometry, state.highlight, drawnRange);
    drawnPull = state.pull;
    drawnCamera = camera;
    dirty = false;
  }
  showPlace(state.phase === 'ended' ? state.course.rows.length - 1 : following ? sounding.row : 0);
  $('playhead').innerHTML = following && !state.pulled
    ? drawPlayhead(state.course, geometry, { ...sounding, highlight: state.highlight })
    : '';

  const animating = state.phase === 'playing' || (state.pulled && !reducedMotion.matches && time - pullStart < PULL_MS + 50);
  if (animating) requestDraw();
}

function update() {
  $('ring').textContent = starting ? 'Pause' : { idle: 'Ring', playing: 'Pause', paused: 'Resume', ended: 'Ring again' }[state.phase];
  svg.classList.toggle('paused', state.phase === 'paused');
  $('pull').textContent = state.pulled ? 'Put it back' : 'Pull it apart';
  $('restart').disabled = state.phase === 'idle' && !state.pulled && !starting;
  requestDraw(true);
}

/* ---------- controls ---------- */

const RULE_WORDS = { woven: 'Woven: over and under in turn', layered: 'Layered: lower number always on top' };

function setRule(rule) {
  state.rule = rule;
  state.signed = signCrossings(state.course, rule);
  state.answer = verdict(state.course, rule);
  describe();
  writeHash();
  if (state.pulled) {
    $('announce').textContent = '';
    pullApart(); // show the new answer from the start
  } else {
    const answer = { 'comes-apart': 'they come apart', tangled: 'they are tangled', undetermined: 'it cannot tell' };
    $('announce').textContent = `${RULE_WORDS[rule]}. Pulled apart, ${answer[state.answer]}.`;
    update();
  }
}

/** The drawing described in words, including which ribbon goes over. */
function describe() {
  $('ribbon-title').textContent = `${state.course.stage} ribbons crossing ${state.course.crossings.length} times, ` +
    `following ${state.name}. ${RULE_WORDS[state.rule]}.`;
}

/** The address bar always holds a link to what is on screen. */
function writeHash() {
  $('link-note').textContent = '';
  try {
    history.replaceState(null, '', encodeHash({ pattern: state.pattern, rule: state.rule, bell: state.highlight }));
  } catch {
    // Some browsers limit how often this may be done; the next change will catch up.
  }
  $('link-field').hidden = true;
  $('share-note').textContent = '';
}

const ordinal = (i, stage) => (i === 0 ? ' (highest)' : i === stage - 1 ? ' (lowest)' : '');

/** Show a pattern. It must already be valid: build() throws otherwise. */
function setPattern(pattern, highlight = 0) {
  const { name, notation, course } = build(pattern);
  Object.assign(state, { pattern, name, notation, course });
  state.signed = signCrossings(course, state.rule);
  state.answer = verdict(course, state.rule);
  state.strikes = strikeList(course.rows);
  state.highlight = highlight <= course.stage ? highlight : 0;
  geometry = null;
  $('highlight').replaceChildren(
    new Option('None', '0'),
    ...Array.from({ length: course.stage }, (_, i) => new Option(`Bell ${i + 1}${ordinal(i, course.stage)}`, String(i + 1))),
  );
  $('highlight').value = String(state.highlight);
  const changes = course.rows.length - 1;
  $('scrubber').hidden = changes <= SCRUB_ABOVE;
  $('scrub').max = String(changes);
  shownRow = -1;
  $('intro').textContent = pattern.kind === 'method' && name === 'Plain Hunt on Three'
    ? 'Three bells, three ribbons: woven, this is the ordinary hair plait.'
    : `${name}: ${pattern.kind === 'own' ? '' : `${course.stage} bells, `}one ribbon each, and ${changes} ${changes === 1 ? 'row' : 'rows'} before they are back in order.`;
  describe();
  $('announce').textContent = '';
  reset();
  showEditor();
  update();
}

/** A change made by the visitor, as opposed to one read from the address. */
function choose(pattern, highlight) {
  setPattern(pattern, highlight);
  writeHash();
}

/* ---------- own notation and calls ---------- */

function showEditor() {
  const { kind } = state.pattern;
  $('method').value = kind === 'method' ? String(methodIndex(state.pattern.method)) : kind;
  $('own').hidden = kind !== 'own';
  $('calls').hidden = kind !== 'calls';
  document.querySelector('main').classList.toggle('editing', kind !== 'method');
  if (kind === 'own') {
    // Do not rewrite the field under the visitor's cursor.
    if (finished($('notation').value) !== state.pattern.notation.trim()) $('notation').value = state.pattern.notation;
    $('bells').value = String(state.pattern.bells);
    showProblem('');
    $('own-truth').textContent = truthText(state.course);
  }
  if (kind === 'calls') showCalls();
}

function showProblem(message) {
  $('notation').setAttribute('aria-invalid', String(!!message));
  $('notation-problem').textContent = message;
  if (message) $('own-truth').textContent = 'The ribbons still show your last working pattern.';
}

/** The notation without a single closing dot, which only means "still typing". */
const finished = (text) => text.trim().replace(/(?<=[^.\s])\s*\.$/, '');

function typed() {
  const pattern = { kind: 'own', bells: Number($('bells').value), notation: finished($('notation').value) };
  const unchanged = state.pattern.kind === 'own' && state.pattern.bells === pattern.bells &&
    state.pattern.notation.trim() === pattern.notation.trim();
  if (unchanged) {
    showEditor();
    return;
  }
  try {
    choose(pattern, state.highlight);
  } catch (error) {
    showProblem(error.message);
  }
}

function showCalls() {
  const { calls } = state.pattern;
  const list = $('lead-list');
  // Keep the buttons that exist, so keyboard focus stays where it is.
  while (list.children.length > calls.length) list.lastElementChild.remove();
  while (list.children.length < calls.length) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.lead = String(list.children.length);
    item.append(button);
    list.append(item);
  }
  [...calls].forEach((call, i) => {
    const button = list.children[i].firstElementChild;
    button.textContent = call;
    button.className = `call-${call}`;
    const unused = i >= state.course.leads;
    button.classList.toggle('unrung-lead', unused);
    button.setAttribute('aria-label',
      `Lead ${i + 1}: ${CALLS[call].name}${unused ? ', not reached' : ''}. Change the call.`);
  });
  $('add-lead').disabled = calls.length >= MAX_LEADS;
  $('remove-lead').disabled = calls.length <= 1;
  const { leads, rows } = state.course;
  $('calls-summary').textContent =
    `${calls.length === 1 ? 'This lead is' : `These ${calls.length} leads are`} ${blockText(calls.length, leads)}: ` +
    `${leads} leads, ${rows.length - 1} changes. ${truthText(state.course)}`;
}

const setCalls = (calls) => choose({ kind: 'calls', calls }, state.highlight);
const currentCalls = () => state.pattern.calls;

$('lead-list').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const i = Number(button.dataset.lead);
  const calls = [...currentCalls()];
  calls[i] = { p: 'b', b: 's', s: 'p' }[calls[i]];
  setCalls(calls.join(''));
  $('announce').textContent = `Lead ${i + 1}: ${CALLS[calls[i]].name}.`;
});
/** A button that has just disabled itself would drop keyboard focus; hand it to its partner. */
function changeLength(calls, button, partner) {
  setCalls(calls);
  if ($(button).disabled) $(partner).focus();
}
$('add-lead').addEventListener('click', () => changeLength(`${currentCalls()}p`, 'add-lead', 'remove-lead'));
$('remove-lead').addEventListener('click', () => changeLength(currentCalls().slice(0, -1), 'remove-lead', 'add-lead'));
$('plain-course').addEventListener('click', () => setCalls('p'));
$('extent').addEventListener('click', () => setCalls(EXTENT_CALLS));
$('notation').addEventListener('input', typed);
$('bells').addEventListener('change', typed);

function chooseKind(value) {
  if (value === 'own') {
    // Start from what is on screen, so there is something to alter.
    const from = state.pattern.kind === 'method' ? state.notation : 'x.14.x.14.x.14.x.12';
    const bells = state.pattern.kind === 'method' ? state.course.stage : 4;
    choose({ kind: 'own', bells, notation: from });
  } else if (value === 'calls') {
    choose({ kind: 'calls', calls: 'p' });
  } else {
    choose(methodPattern(Number(value)));
  }
}

/* ---------- link and card ---------- */

/** Show what the address asks for; anything not understood gives the opening state. */
function readHash() {
  const asked = location.hash.length > 1;
  const link = asked ? decodeHash(location.hash) : null;
  state.rule = link?.rule ?? 'woven';
  document.querySelector(`input[value=${state.rule}]`).checked = true;
  setPattern(link?.pattern ?? methodPattern(0), link?.bell ?? 0);
  $('link-note').textContent = asked && !link ? 'That link could not be read, so here is the opening pattern.' : '';
  $('link-field').hidden = true;
  $('share-note').textContent = '';
}

async function copyLink() {
  writeHash();
  const address = new URL(encodeHash({ pattern: state.pattern, rule: state.rule, bell: state.highlight }), location.href).href;
  try {
    await navigator.clipboard.writeText(address);
    $('share-note').textContent = 'Link copied.';
  } catch {
    $('link-field').hidden = false;
    $('link-field').value = address;
    $('link-field').select();
    $('share-note').textContent = 'Copy the link from the box.';
  }
}

function downloadCard() {
  const svgText = renderCard({
    name: state.name,
    notation: state.notation,
    ruleWords: RULE_WORDS[state.rule],
    verdict: verdictText(state.course, state.rule, state.answer),
    course: state.course,
    signed: state.signed,
    highlight: state.highlight,
  });
  const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `bellbraid-${state.pattern.kind === 'method' ? state.pattern.method : state.pattern.kind}-${state.rule}.svg`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

$('scrub').addEventListener('input', (e) => scrub(Number(e.target.value)));
svg.addEventListener('wheel', onWheel, { passive: false });
$('copy-link').addEventListener('click', copyLink);
$('card').addEventListener('click', downloadCard);
window.addEventListener('hashchange', readHash);

$('method').replaceChildren(
  ...METHODS.map((m, i) => new Option(`${m.name} (${m.stage} bells)`, String(i))),
  new Option('Your own notation…', 'own'),
  new Option('Plain Bob Minor with calls…', 'calls'),
);
$('method').addEventListener('change', (e) => chooseKind(e.target.value));
$('ring').addEventListener('click', () => (starting || state.phase === 'playing' ? pause() : start()));
$('restart').addEventListener('click', () => { reset(); update(); });
$('pull').addEventListener('click', () => (state.pulled ? putBack() : pullApart()));
for (const input of document.querySelectorAll('input[name=rule]')) {
  input.addEventListener('change', () => setRule(input.value));
}
$('highlight').addEventListener('change', (e) => { state.highlight = Number(e.target.value); writeHash(); update(); });
$('speed').addEventListener('input', (e) => {
  state.speed = Number(e.target.value);
  $('speed-value').textContent = `${state.speed}×`;
  e.target.setAttribute('aria-valuetext', `${state.speed} times normal speed`);
  transport.setInterval(BELL_INTERVAL / state.speed);
  cancelPending();
  if (state.phase === 'playing') resync();
});
$('volume').addEventListener('input', (e) => {
  $('volume-value').textContent = `${e.target.value}%`;
  e.target.setAttribute('aria-valuetext', `${e.target.value} per cent`);
  bells?.volume.gain.setTargetAtTime(e.target.value / 100, context.currentTime, 0.02);
});
document.addEventListener('visibilitychange', () => document.hidden && pause());
reducedMotion.addEventListener('change', () => requestDraw(true));
new ResizeObserver(() => requestDraw()).observe(svg);

// Browsers may restore form values on reload; make the page agree with its state.
$('speed').value = '1';
$('notation').value = '';
readHash();

// Read-only view for the browser tests.
window.__bellbraid = Object.freeze({
  get state() {
    return Object.freeze({
      method: state.name, verdict: state.answer, changes: state.course.rows.length - 1, rule: state.rule, phase: state.phase, pulled: state.pulled, pull: state.pull,
      speed: state.speed, highlight: state.highlight, beat: transport.beat(), next: state.next,
      strikes: state.strikes.length, scheduled: state.scheduled.map((s) => s.slice()),
      audio: context?.state ?? 'none', voices: bells?.voices.size ?? 0,
    });
  },
  geometry: () => ({ ...geometry, camera, x: Array.from({ length: geometry.n }, (_, i) => positionX(geometry, i + 1)), y0: rowY(geometry, 0) }),
});
