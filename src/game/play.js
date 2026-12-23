// The puzzle page: state and wiring. The rules live in rules.js; this file only shows them.
import { LEVELS, CHAPTERS } from './levels.js';
import { start, ring, undo, goals, won, added, rung, isHome, rowText, parseChange, writeChange } from './rules.js';
import { isLoose, withoutRibbon, linkSums } from '../engine/word.js';
import { drawRibbons, drawLabels, drawPlayhead, positionX, rowY } from '../ribbon.js';
import { Bells } from '../audio.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const STORE = 'bellbraid.play.v1';
const BELL_GAP = 0.17; // seconds between bells of a row
const REPLAY_GAP = 0.07;
const PULL_MS = 1400;
const LABEL_WIDTH = 66;
const LINKED = 'A pair is “level”, not linked, if the left ribbon goes over as often as the right one. “Off by one” counts the difference.';
const COACH = {
  'the-plait': LINKED,
  'next-door': 'Tap ⇄ between two bells, then press Ring.',
  'slip-off': 'Now it matters who goes over. Drag a bell across its neighbour (the one you drag goes over), or tap ⇄ once or twice. Then Ring.',
};

let level = null; // null while the list is shown
let game = null;
let staged = new Map(); // position → sign
let geometry = null;
let scroll = 0; // how far back the ribbons have been scrolled, in pixels
let pull = 0;
let straighten = false;
let gone = 0; // ribbon taken away
let phase = 'play'; // play | replay | tug
let replayRow = -1;
let hints = 0;
let ready = false; // whether a win has played out, so the main button may move on
let readyTimer = 0;
let timers = [];
let frame = 0;
let context = null;
let bells = null;
let muted = false;

/* ---------- progress ---------- */

const better = (a, b) => (a === 'fewest' || b === 'fewest' ? 'fewest' : a ?? b);

function readProgress() {
  const out = {};
  try {
    const stored = JSON.parse(localStorage.getItem(STORE));
    for (const { id } of LEVELS) {
      const mark = stored && Object.hasOwn(stored, id) ? stored[id] : null;
      if (mark === 'solved' || mark === 'fewest') out[id] = mark;
    }
  } catch {
    // Refused or spoiled storage: play without it.
  }
  return out;
}
const progress = readProgress();

/** Take in whatever another tab has stored since. */
function refreshProgress() {
  for (const [id, mark] of Object.entries(readProgress())) progress[id] = better(progress[id], mark);
}

function remember(id, mark) {
  refreshProgress();
  progress[id] = better(progress[id], mark);
  try {
    localStorage.setItem(STORE, JSON.stringify(progress));
  } catch {
    // Kept for this visit only.
  }
}

/* ---------- sound ---------- */

/** Make or wake the audio context. Called on a press, and never waited for. */
function wake() {
  try {
    if (!context) {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      context = new Context();
      bells = new Bells(context);
    }
    if (context.state !== 'running') context.resume().catch(() => {});
  } catch {
    context = null;
    bells = null;
  }
}

function strikeRows(rows, gap, after = 0) {
  if (!bells || muted) return;
  let time = context.currentTime + 0.03 + after;
  for (const row of rows) {
    for (const bell of row) {
      bells.strike(bell, level.bells, time);
      time += gap;
    }
    if (rows.length > 1) time += gap;
  }
}
const cancelSound = () => bells?.cancelPending();

/* ---------- small helpers ---------- */

function later(ms, fn) {
  timers.push(setTimeout(fn, ms));
}
function stopTimers() {
  timers.forEach(clearTimeout);
  timers = [];
  cancelAnimationFrame(frame);
  frame = 0;
}

const announce = (text) => {
  $('announce').textContent = '';
  requestAnimationFrame(() => { $('announce').textContent = text; });
};

/** A line over the ribbons, with an optional button. It is read out once. */
function say(text, action) {
  $('msg').hidden = !text;
  $('msg-text').textContent = text;
  $('msg-act').hidden = !action;
  $('msg-act').textContent = action?.label ?? '';
  $('msg-act').onclick = action?.run ?? null;
  if (text) announce(text);
}

const stagedText = () => writeChange([...staged].map(([position, sign]) => ({ position, sign })), level.choose);
const present = () => game.rows.at(-1);
const solved = () => won(game);
const factorial = (n) => (n < 2 ? 1 : n * factorial(n - 1));
const permutations = (items) => (items.length
  ? items.flatMap((x) => permutations(items.filter((y) => y !== x)).map((rest) => [x, ...rest])) : [[]]);

/* ---------- drawing ---------- */

/** The course to draw: the rows rung, then the next one, faint, while the turn is open. */
function drawing() {
  const rows = [...game.rows];
  const crossings = [...game.crossings];
  let waiting = -1;
  if (phase === 'play' && !pull && !gone && !solved()) {
    const next = [...present()];
    waiting = game.changes.length;
    for (const [position, sign] of staged) {
      const [left, right] = [present()[position - 1], present()[position]];
      next[position - 1] = right;
      next[position] = left;
      crossings.push({ change: waiting, position, left, right, sign: level.choose ? sign : (left < right ? 1 : -1) });
    }
    rows.push(next);
  }
  return { course: { stage: level.bells, rows }, crossings, waiting };
}

function measure(changes) {
  const { width, height } = $('loom').getBoundingClientRect();
  const n = level.bells;
  const spacing = Math.min(84, (width - LABEL_WIDTH - 8) / n);
  const top = 52;
  const foot = 34;
  // Once the turn is over, squeeze harder so that the whole braid is in view.
  const least = phase === 'play' ? spacing * 0.55 : spacing * 0.28;
  const step = Math.max(least, Math.min(spacing * 1.15, (height - top - foot) / Math.max(changes, 1)));
  const total = top + changes * step + foot;
  return { n, changes, spacing, step, top, width, height, view: height, total, ribbon: Math.min(spacing * 0.42, step * 0.55), centre: (width - LABEL_WIDTH) / 2 + 4 };
}

function draw() {
  if (!level) return;
  const { course, crossings, waiting } = drawing();
  geometry = measure(course.rows.length - 1);
  if (!geometry.width || !geometry.height) return;
  const back = Math.max(0, geometry.total - geometry.height);
  scroll = Math.max(0, Math.min(scroll, back));
  // The newest row sits at the bottom, next to the bells.
  let camera = geometry.total - geometry.height - scroll;
  if (phase === 'replay' && replayRow >= 0 && back) {
    camera = Math.max(0, Math.min(back, rowY(geometry, replayRow) - geometry.height * 0.55));
  }
  geometry.camera = camera;
  $('cloth').setAttribute('viewBox', `0 ${camera} ${geometry.width} ${geometry.height}`);
  $('braid').innerHTML = drawRibbons(course, crossings, geometry, {
    pull, straighten, camera, gone, waiting, endBadges: false, squeeze: 0.3,
  });
  $('labels').innerHTML = pull ? '' : drawLabels(course, geometry, 0, [0, game.rows.length - 1]);
  $('playhead').innerHTML = phase === 'replay' && replayRow >= 0
    ? drawPlayhead(course, geometry, { row: replayRow, float: replayRow, place: -1 }) : '';
  $('cloth-title').textContent = `${level.bells} ribbons, ${game.changes.length} rows. Bells now ${present().join(' ')}.`;
  placeRail();
}

const bellEls = new Map();
const gapEls = [];

/** Put the bells and gaps under their ribbons. */
function placeRail() {
  const width = geometry.spacing;
  present().forEach((bell, i) => {
    const el = bellEls.get(bell);
    el.style.width = `${width}px`;
    el.style.left = `${positionX(geometry, i + 1) - width / 2}px`;
  });
  const gap = Math.min(width, 60);
  gapEls.forEach((el, i) => {
    el.style.width = `${gap}px`;
    el.style.left = `${(positionX(geometry, i + 1) + positionX(geometry, i + 2)) / 2 - gap / 2}px`;
  });
}

/** A small picture of the swap, the ribbon that goes over drawn on top. */
function icon(left, right, sign) {
  if (!sign) return '<svg viewBox="0 0 30 26" aria-hidden="true"><path class="idle" d="M5 9H24M20 5L25 9L20 13M25 18H6M10 14L5 18L10 22"/></svg>';
  const a = 'M7 1C7 13 23 13 23 25';
  const b = 'M23 1C23 13 7 13 7 25';
  const [under, over] = sign > 0 ? [[b, right], [a, left]] : [[a, left], [b, right]];
  return `<svg viewBox="0 0 30 26" aria-hidden="true"><path class="ribbon b${under[1]}" d="${under[0]}"/>` +
    `<path class="casing" d="${over[0]}"/><path class="ribbon b${over[1]}" d="${over[0]}"/></svg>`;
}

function showGaps() {
  gapEls.forEach((el, i) => {
    const [left, right] = [present()[i], present()[i + 1]];
    let sign = staged.get(i + 1) ?? 0;
    if (sign && !level.choose) sign = left < right ? 1 : -1;
    const over = sign > 0 ? left : right;
    const words = !sign ? 'no swap' : level.choose ? `${over} goes over` : 'swap';
    el.innerHTML = `${icon(left, right, sign)}<span>${!sign ? '' : level.choose ? `${over} over` : 'swap'}</span>`;
    el.classList.toggle('chosen', !!sign);
    el.setAttribute('aria-label', `${left} and ${right}: ${words}`);
    el.disabled = solved();
  });
}

function showChips() {
  $('chips').replaceChildren(...goals(game).map((g) => {
    const li = document.createElement('li');
    li.className = g.rule ? 'rule' : g.status;
    li.textContent = g.text;
    li.dataset.goal = g.id;
    li.dataset.status = g.status;
    if (!g.rule) li.setAttribute('aria-label', `${g.text}: ${g.status === 'met' ? 'done' : 'not yet'}`);
    return li;
  }));
}

const OFF = ['level', 'off by one', 'off by two', 'off by three', 'off by four'];

function showExtras() {
  const { goal } = level;
  const home = game.changes.length > 0 && isHome(game);

  $('pairs').hidden = !goal.unlinked;
  if (goal.unlinked) {
    const title = document.createElement('span');
    title.textContent = home ? 'Pairs:' : 'Pairs so far:';
    $('pairs').replaceChildren(title, ...Object.entries(linkSums(game.crossings, level.bells)).map(([pair, sum]) => {
      const mark = document.createElement(sum ? 'span' : 'b');
      mark.textContent = `${pair.replace('-', '–')} ${OFF[Math.abs(sum)] ?? `off by ${Math.abs(sum)}`}`;
      return mark;
    }));
  }

  $('rows').hidden = !goal.allRows;
  if (goal.allRows) {
    const seen = rung(game);
    const all = permutations(Array.from({ length: level.bells }, (_, i) => i + 1)).map(rowText);
    $('rows').replaceChildren(...all.map((row) => {
      const li = document.createElement('li');
      li.textContent = row;
      li.classList.toggle('lit', seen.has(row));
      if (seen.has(row)) li.setAttribute('aria-label', `${row}, rung`);
      return li;
    }));
  }

  $('take').hidden = !(home && (goal.looseWithout || goal.tangledWithout || goal.unlinked));
}

function showButtons() {
  const done = solved();
  $('game').classList.toggle('done', done);
  const last = LEVELS.indexOf(level) === LEVELS.length - 1;
  $('ring').textContent = done && ready ? (last ? 'All levels' : 'Next level') : 'Ring';
  // Not `disabled`, which would drop the keyboard focus moved here at a win.
  $('ring').setAttribute('aria-disabled', String(done && !ready));
  $('undo').disabled = added(game) === 0;
  $('hint').disabled = done;
  $('hint').textContent = hints ? 'Next change' : 'Hint';
}

function update() {
  if (!level) return;
  showChips();
  showExtras();
  showButtons();
  showGaps();
  $('bells').setAttribute('aria-label', `Bells now, left to right: ${present().join(' ')}`);
  draw();
}

/* ---------- pulling ---------- */

/** Animate the pull from 0 to 1. A tangle is drawn tight with one small recoil. */
function tug(loose, done) {
  cancelAnimationFrame(frame);
  straighten = loose;
  const began = performance.now();
  const step = (time) => {
    const t = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (time - began) / PULL_MS));
    pull = loose ? t * t * (3 - 2 * t) : 1 - Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2;
    pull = Math.max(pull, 0.001);
    draw();
    if (t < 1) frame = requestAnimationFrame(step);
    else done?.();
  };
  frame = requestAnimationFrame(step);
}

/** Let go of the ribbons: back to the ordinary view. */
function settle() {
  stopTimers();
  pull = 0;
  gone = 0;
  phase = 'play';
  replayRow = -1;
  update();
}

/** Put the ribbon back. A solved level returns to its pulled ribbons and its last line. */
function restore() {
  settle();
  if (!solved()) return;
  say(verdictLine());
  pulled();
}

/** Tug the whole braid, where over and under were the player's to choose. */
function pulled(done) {
  if (!level.choose || !isHome(game)) return;
  phase = 'tug';
  const loose = isLoose(game.crossings);
  tug(loose, () => done?.(loose));
}

function takeAway(bell) {
  if (phase === 'replay') finishWin();
  settle();
  gone = bell;
  scroll = 0;
  const loose = isLoose(withoutRibbon(game.crossings, bell));
  say(`Take ribbon ${bell} away: ${loose ? 'the others come apart.' : 'the others are still tangled.'}`);
  phase = 'tug';
  update();
  later(reducedMotion.matches ? 0 : 400, () => tug(loose));
  later(PULL_MS + 1800, restore);
}

/* ---------- after a change ---------- */

/** What is still missing, in words. */
function missing() {
  const { goal } = level;
  const words = {
    row: () => `the row is not ${goal.row} yet`,
    home: () => 'the bells are not home',
    allRows: () => `only ${rung(game).size} of ${factorial(level.bells)} rows have been rung`,
    braid: () => (goal.braid === 'loose' ? 'they need to come apart' : 'they need to stay tangled'),
    unlinked: () => 'some pairs are linked',
    looseWithout: () => 'taking a ribbon away does not always set the others free',
    tangledWithout: () => 'taking one of the wrong ribbons away sets the others free',
  };
  return goals(game).filter((g) => g.status === 'unmet')
    .map((g) => (g.id.startsWith('visit-') ? `${g.id.slice(6)} has not been rung` : words[g.id]())).join('; ');
}

function verdictLine() {
  return added(game) === level.facts.par ? level.after : `Solved. It can be done in ${level.facts.par} rows.`;
}

/** After the playback: tug if everyone is home, and say the last word. */
function finishWin() {
  stopTimers();
  cancelSound();
  replayRow = -1;
  scroll = 0;
  say(verdictLine());
  phase = 'play';
  update();
  pulled((loose) => { if (!loose) bells?.silence(); });
  // The button moves on only once the tug is over, and never on the press that skipped to it.
  const tugging = phase === 'tug' && !reducedMotion.matches;
  clearTimeout(readyTimer);
  readyTimer = setTimeout(() => {
    ready = true;
    showButtons();
  }, tugging ? PULL_MS : 600);
}

function forgetWin() {
  clearTimeout(readyTimer);
  ready = false;
}

/** Play the whole piece back quickly, lighting the ribbons row by row. */
function replay() {
  phase = 'replay';
  replayRow = -1;
  say('');
  const wait = level.bells * BELL_GAP + 0.3; // let the last row finish first
  if (reducedMotion.matches) {
    finishWin();
    return;
  }
  strikeRows(game.rows, REPLAY_GAP, wait);
  const each = (level.bells + 1) * REPLAY_GAP * 1000;
  game.rows.forEach((row, i) => later(wait * 1000 + i * each, () => { replayRow = i; draw(); }));
  later(wait * 1000 + game.rows.length * each + 200, () => {
    // The last row is left ringing: nothing to cancel by now.
    finishWin();
  });
}

/** Whether any change at all would be accepted from here. */
const canGoOn = () => {
  const sets = (i) => (i >= level.bells ? [[]] : [...sets(i + 1), ...sets(i + 2).map((r) => [i, ...r])]);
  return sets(1).filter((s) => s.length).some((set) => {
    let signs = [''];
    if (level.choose) for (let i = 0; i < set.length; i++) signs = signs.flatMap((s) => [`${s}+`, `${s}-`]);
    return signs.some((s) => !ring(game, set.map((p, i) => `${p}${s[i] ?? ''}`).join('')).refused);
  });
};

const REFUSALS = {
  'no-swap': () => 'Choose a swap first: tap ⇄ between two bells.',
  'two-swaps': ({ bell }) => `Bell ${bell} cannot be in two swaps at once.`,
  repeat: ({ row }) => `${row} has been rung already.`,
  finished: () => 'You are home, so with no row twice the ringing ends here. Use Undo.',
  'no-rows': ({ max }) => `No rows left: this level allows ${max}. Use Undo.`,
};

function shake() {
  const moved = [...staged.keys()].flatMap((p) => [present()[p - 1], present()[p]]);
  const which = moved.length ? moved : present();
  for (const bell of which) {
    const el = bellEls.get(bell);
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
    setTimeout(() => el.classList.remove('shake'), 600);
  }
}

function ringStaged() {
  if (!level) return;
  if (solved()) return;
  const next = ring(game, stagedText());
  if (next.refused) {
    shake();
    say(REFUSALS[next.refused.code](next.refused));
    return;
  }
  stopTimers();
  cancelSound();
  game = next;
  staged = new Map();
  scroll = 0;
  pull = 0;
  gone = 0;
  phase = 'play';
  strikeRows([present()], BELL_GAP);
  if (solved()) {
    remember(level.id, added(game) === level.facts.par ? 'fewest' : 'solved');
    replay();
    update();
    $('ring').focus();
    return;
  }
  if (isHome(game)) {
    const loose = level.choose && isLoose(game.crossings);
    const held = !level.choose ? '' : loose ? ', and the ribbons come apart' : ', and the ribbons hold';
    const undoNow = level.noRepeat || (level.maxRows !== undefined && added(game) >= level.maxRows);
    say(`Home${held}. Not solved: ${missing()}.` +
      (undoNow ? ' Use Undo.' : ''));
    update();
    pulled();
    return;
  }
  const left = level.maxRows === undefined ? 1 : level.maxRows - added(game);
  if (!left) say('No rows left, and not there yet. Use Undo.');
  else if (!canGoOn()) say('No new row can be rung from here. Use Undo.');
  else {
    say('');
    announce(`Rung ${present().join(' ')}.`);
  }
  update();
}

function undoRow() {
  if (!level || added(game) === 0) return;
  cancelSound();
  forgetWin();
  game = undo(game);
  staged = new Map();
  scroll = 0;
  say('');
  settle();
  announce(`Undone. Bells now ${present().join(' ')}.`);
}

/* ---------- choosing swaps ---------- */

function stage(position, sign) {
  if (solved()) return;
  if (phase !== 'play' || pull) settle();
  if (sign) {
    staged.delete(position - 1);
    staged.delete(position + 1);
    staged.set(position, sign);
  } else {
    staged.delete(position);
  }
  say('');
  scroll = 0;
  showGaps();
  draw();
}

/** Tap: none → left over → right over → none. Without a choice, none ↔ swap. */
function cycle(position) {
  const now = staged.get(position) ?? 0;
  const next = !level.choose ? (now ? 0 : 1) : now === 0 ? 1 : now === 1 ? -1 : 0;
  stage(position, next);
  announce(gapEls[position - 1].getAttribute('aria-label'));
}

function dragging(el, bell) {
  let from = null;
  let id = 0;
  const drop = () => {
    from = null;
    el.classList.remove('dragging');
    el.style.transform = '';
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button || from !== null || solved()) return;
    e.preventDefault();
    from = e.clientX;
    id = e.pointerId;
    el.setPointerCapture(id);
    el.classList.add('dragging');
  });
  el.addEventListener('pointermove', (e) => {
    if (from === null || e.pointerId !== id) return;
    const reach = geometry.spacing;
    el.style.transform = `translateX(${Math.max(-reach, Math.min(reach, e.clientX - from))}px)`;
  });
  el.addEventListener('pointercancel', drop);
  el.addEventListener('pointerup', (e) => {
    if (from === null || e.pointerId !== id) return;
    const by = e.clientX - from;
    drop();
    if (Math.abs(by) < geometry.spacing / 2) return;
    const place = present().indexOf(bell) + 1;
    const position = by > 0 ? place : place - 1;
    if (position < 1 || position >= level.bells) return;
    // The ribbon that was moved goes over.
    stage(position, !level.choose || by > 0 ? 1 : -1);
    announce(gapEls[position - 1].getAttribute('aria-label'));
  });
}

/* ---------- hints ---------- */

function hint() {
  if (!level || solved()) return;
  if (phase !== 'play' || pull) settle();
  if (!hints) {
    hints = 1;
    showButtons();
    say(level.hint);
    return;
  }
  const { solution } = level.facts;
  const mine = game.changes.slice(level.start.length);
  let same = 0;
  while (same < mine.length && mine[same] === solution[same]) same++;
  if (same < mine.length) {
    const where = same ? `after your row ${same}` : 'at the very start';
    say(`You left the stored answer’s path ${where}.`, {
      label: 'Go back there',
      run: () => {
        while (added(game) > same) game = undo(game);
        cancelSound();
        staged = new Map();
        say('Back on the path. Press “Next change” when you like.');
        settle();
        $('ring').focus();
      },
    });
    return;
  }
  staged = new Map(parseChange(solution[same], level.choose).map((s) => [s.position, s.sign || 1]));
  scroll = 0;
  showGaps();
  draw();
  say('The next change is chosen for you. Press Ring.');
}

/* ---------- levels ---------- */

function buildRail() {
  bellEls.clear();
  gapEls.length = 0;
  const bellNodes = [];
  for (let bell = 1; bell <= level.bells; bell++) {
    const el = document.createElement('div');
    el.className = `bell b${bell}`;
    el.dataset.bell = String(bell);
    el.setAttribute('aria-hidden', 'true');
    const disc = document.createElement('span');
    disc.textContent = String(bell);
    el.append(disc);
    dragging(el, bell);
    bellEls.set(bell, el);
    bellNodes.push(el);
  }
  $('bells').replaceChildren(...bellNodes);
  for (let position = 1; position < level.bells; position++) {
    const el = document.createElement('button');
    el.type = 'button';
    el.dataset.gap = String(position);
    el.addEventListener('click', () => cycle(position));
    gapEls.push(el);
  }
  $('gaps').replaceChildren(...gapEls);

  const label = document.createElement('span');
  label.textContent = 'Take one away:';
  $('take').replaceChildren(label, ...Array.from({ length: level.bells }, (_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `b${i + 1}`;
    b.dataset.take = String(i + 1);
    b.textContent = String(i + 1);
    b.addEventListener('click', () => takeAway(i + 1));
    return b;
  }));
}

function openLevel(next) {
  stopTimers();
  forgetWin();
  bells?.silence();
  level = next;
  game = start(level);
  staged = new Map();
  scroll = 0;
  pull = 0;
  gone = 0;
  phase = 'play';
  replayRow = -1;
  hints = 0;
  $('list').hidden = true;
  $('game').hidden = false;
  $('title').textContent = `${LEVELS.indexOf(level) + 1}. ${level.title}`;
  $('say').textContent = level.before;
  document.title = `${level.title}: Bellbraid puzzles`;
  buildRail();
  say(progress[level.id] ? '' : COACH[level.id] ?? '');
  update();
}

/** The next level to offer, the optional one last; none once all are solved. */
const nextUnsolved = () => LEVELS.find((l) => !progress[l.id] && !l.optional) ?? LEVELS.find((l) => !progress[l.id]);
const CLOSING = `All ${LEVELS.length} solved. That is the whole set: thank you for ringing.`;

function openList(note = '') {
  stopTimers();
  forgetWin();
  refreshProgress();
  bells?.silence();
  level = null;
  $('game').hidden = true;
  $('list').hidden = false;
  const next = nextUnsolved();
  $('list-note').textContent = [note, next ? '' : CLOSING].filter(Boolean).join(' ');
  document.title = 'Bellbraid: the puzzles';
  $('begin').hidden = !next;
  if (next) $('begin').textContent = `${Object.keys(progress).length ? 'Carry on with' : 'Start with'} “${next.title}”`;
  $('begin').onclick = () => go(next);
  $('chapters').replaceChildren(...CHAPTERS.flatMap((chapter, c) => {
    const h = document.createElement('h2');
    h.textContent = chapter.title;
    const p = document.createElement('p');
    p.textContent = chapter.note;
    const ol = document.createElement('ol');
    const end = CHAPTERS[c + 1]?.from ?? LEVELS.length;
    ol.append(...LEVELS.slice(chapter.from, end).map((l, i) => {
      const li = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.level = l.id;
      const name = document.createElement('span');
      name.textContent = `${chapter.from + i + 1}. ${l.title}${l.optional ? ' (long, optional)' : ''}`;
      const mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = { solved: '✓ solved', fewest: '★ fewest rows' }[progress[l.id]] ?? '';
      const facts = document.createElement('small');
      const d = l.facts.difficulty;
      facts.textContent = `Difficulty ${'●'.repeat(d)}${'○'.repeat(5 - d)} ${d} of 5 · by luck, about 1 in ${l.facts.luckOneIn.toLocaleString('en-GB')}`;
      button.append(name, mark, facts);
      button.addEventListener('click', () => go(l));
      li.append(button);
      return li;
    }));
    return [h, p, ol];
  }));
}

/** Show a level and let the address say so. */
function go(next) {
  history.pushState(null, '', `#level=${next.id}`);
  openLevel(next);
  $('to-list').focus();
}

function readHash() {
  const asked = location.hash.slice(1);
  if (!asked) {
    openList();
    return;
  }
  const id = /^level=([a-z-]{1,40})$/.exec(asked)?.[1];
  const found = LEVELS.find((l) => l.id === id);
  if (found) openLevel(found);
  else openList('That level could not be found. Here are all of them.');
}

/* ---------- controls ---------- */

/** Any press skips the playback, or lets go of a tug. */
function press() {
  if (!level) return;
  wake();
  if (phase === 'replay') finishWin();
  else if (gone) restore();
  else if (phase === 'tug' && !solved()) settle();
}
document.addEventListener('pointerdown', press, true);
// Some browsers start sound only from a click.
document.addEventListener('click', wake, true);
document.addEventListener('keydown', (e) => {
  if (!level || e.ctrlKey || e.metaKey || e.altKey || ['Shift', 'Tab'].includes(e.key)) return;
  press();
  const gap = gapEls.indexOf(e.target);
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    const by = e.key === 'ArrowLeft' ? -1 : 1;
    const to = gap < 0 ? (by > 0 ? 0 : gapEls.length - 1) : Math.max(0, Math.min(gapEls.length - 1, gap + by));
    gapEls[to].focus();
  } else if (e.key === 'Enter' && (gap >= 0 || !e.target.closest('button, a, summary'))) {
    e.preventDefault();
    if (!e.repeat) ringStaged();
  } else if (e.key === 'Backspace') {
    e.preventDefault();
    undoRow();
  }
});

$('ring').addEventListener('click', () => {
  if (!solved()) {
    ringStaged();
    return;
  }
  if (!ready) return; // the win is still playing out
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  if (next) go(next);
  else {
    history.pushState(null, '', location.pathname);
    openList(nextUnsolved() ? 'That was the last level. Some are still unsolved.' : '');
    (nextUnsolved() ? $('begin') : $('to-first')).focus();
  }
});
$('undo').addEventListener('click', undoRow);
$('hint').addEventListener('click', hint);
$('to-list').addEventListener('click', () => {
  history.pushState(null, '', location.pathname);
  openList();
  (nextUnsolved() ? $('begin') : $('to-first')).focus();
});
$('sound').addEventListener('click', () => {
  muted = !muted;
  if (muted) bells?.silence();
  $('sound').textContent = muted ? 'Sound off' : 'Sound on';
});

// Dragging or wheeling the ribbons looks back over earlier rows.
let held = null;
$('loom').addEventListener('pointerdown', (e) => {
  held = { y: e.clientY, scroll, id: e.pointerId };
  $('loom').setPointerCapture(e.pointerId);
});
$('loom').addEventListener('pointermove', (e) => {
  if (held?.id !== e.pointerId) return;
  scroll = held.scroll + e.clientY - held.y;
  draw();
});
for (const type of ['pointerup', 'pointercancel']) $('loom').addEventListener(type, () => { held = null; });
$('loom').addEventListener('wheel', (e) => {
  scroll -= e.deltaY;
  draw();
}, { passive: true });

window.addEventListener('popstate', readHash);
window.addEventListener('hashchange', readHash);
new ResizeObserver(() => draw()).observe($('loom'));
readHash();

// Read-only view for the browser tests.
window.__bellbraidPlay = Object.freeze({
  get state() {
    return Object.freeze({
      level: level?.id ?? null,
      rows: level ? game.rows.map(rowText) : [],
      changes: level ? [...game.changes] : [],
      crossings: level ? drawing().crossings.map((c) => ({ change: c.change, position: c.position, over: c.sign > 0 ? c.left : c.right, left: c.left, right: c.right })) : [],
      staged: level ? stagedText() : '',
      won: level ? solved() : false,
      phase, pull, straighten, gone, scroll,
      progress: { ...progress },
      audio: context?.state ?? 'none',
    });
  },
  geometry: () => (geometry ? { ...geometry, x: Array.from({ length: geometry.n }, (_, i) => positionX(geometry, i + 1)) } : null),
});
