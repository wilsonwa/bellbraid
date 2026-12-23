// Draws a course as ribbons in SVG. Time runs down the page; positions run left to right.

const LABEL_WIDTH = 74;
/** Courses longer than this are drawn a window at a time. */
export const WINDOW_ABOVE = 150;
const lerp = (a, b, t) => a + (b - a) * t;

/** Sizes chosen to fit the course in the box where possible, scrolling when it is long. */
export function layout(course, width, height) {
  const n = course.stage;
  const changes = course.rows.length - 1;
  const spacing = Math.min(84, (width - LABEL_WIDTH - 16) / n);
  const step = Math.max(spacing * 0.95, Math.min(spacing * 1.5, (height - 130) / changes));
  const ribbon = spacing * 0.42;
  const top = 58;
  const centre = (width - LABEL_WIDTH) / 2 + 6;
  const bottom = top + changes * step + 58;
  // Short courses are always shown whole, zoomed out evenly if need be; long ones scroll.
  const view = changes <= 12 ? Math.max(height, bottom) : height;
  return { n, changes, spacing, step, ribbon, top, centre, width, height, view, total: bottom };
}

export const positionX = (g, position) => g.centre + (position - (g.n + 1) / 2) * g.spacing;
export const rowY = (g, row) => g.top + row * g.step;

/** The first and last row in view, after allowing `spread` times the view around its middle. */
export function rowsInView(g, camera, spread = 1) {
  const middle = camera + g.view / 2;
  const half = (g.view / 2) * spread;
  const clamp = (v) => Math.max(0, Math.min(g.changes, v));
  return [clamp(Math.floor((middle - half - g.top) / g.step) - 1), clamp(Math.ceil((middle + half - g.top) / g.step) + 1)];
}

/** Where the camera sits so that `row` is a little below the middle. */
export function cameraFor(g, row) {
  if (g.total <= g.view) return (g.total - g.view) / 2;
  return Math.max(0, Math.min(g.total - g.view, rowY(g, row) - g.view * 0.55));
}

export const curve = (p) => `M${p[0]}C${p[1]} ${p[2]} ${p[3]}`;
// A hair of overlap at each end hides the seam between one change and the next.
export const joined = (p) => `M${p[0][0]},${p[0][1] - 0.7}L${p[0]}C${p[1]} ${p[2]} ${p[3]}L${p[3][0]},${p[3][1] + 0.7}`;
export const sCurve = (x0, y0, x1, y1) => [[x0, y0], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2], [x1, y1]];

/** The part of a cubic between parameters a and b. */
export function piece(p, a, b) {
  const at = (u, v, w) => {
    let pts = p;
    for (const t of [u, v, w]) {
      pts = pts.slice(1).map((q, i) => [lerp(pts[i][0], q[0], t), lerp(pts[i][1], q[1], t)]);
    }
    return pts[0];
  };
  return [at(a, a, a), at(a, a, b), at(a, b, b), at(b, b, b)];
}

const strand = (d, bell, width, extra = '') =>
  `<path class="ribbon b${bell}${extra}" d="${d}" stroke-width="${width}"/>` +
  `<path class="sheen" d="${d}" stroke-width="${width * 0.14}"/>`;
const casing = (d, width) => `<path class="casing" d="${d}" stroke-width="${width}"/>`;

function badge(x, y, bell, r, extra = '') {
  return `<g class="badge b${bell}${extra}"><circle cx="${x}" cy="${y}" r="${r}"/>` +
    `<text x="${x}" y="${y}" font-size="${r * 1.25}">${bell}</text></g>`;
}

/**
 * The ribbons and their end numbers.
 * `pull` is 0 (at rest) to 1 (pulled). `apart` chooses what pulling does:
 * true slides each ribbon to its own straight line, false draws the weave tight.
 */
export function drawRibbons(course, signed, g, {
  pull = 0, apart = false, highlight = 0, camera = 0, range = [0, course.rows.length - 1],
} = {}) {
  const { rows } = course;
  const [from, to] = range; // changes from..to-1 are drawn
  const atStart = from === 0;
  const atEnd = to === rows.length - 1;
  const tight = !apart && pull !== 0;
  const middle = camera + g.view / 2;
  const x = (position, bell) => {
    const at = positionX(g, position);
    if (apart) return lerp(at, positionX(g, bell), pull);
    return tight ? g.centre + (at - g.centre) * (1 - 0.2 * pull) : at;
  };
  const y = (value) => (tight ? middle + (value - middle) * (1 - 0.34 * pull) : value);
  const width = g.ribbon;
  const muted = (bell) => (highlight && highlight !== bell ? ' muted' : '');
  const stub = Math.min(34, g.step * 0.5);
  const first = rows[0];
  const last = rows[rows.length - 1];
  const yTop = y(rowY(g, 0) - stub);
  const yEnd = y(rowY(g, rows.length - 1) + stub);

  let out = '';
  const ends = (row, a, b) =>
    row.map((bell, i) => strand(`M${x(i + 1, bell)},${y(a)}L${x(i + 1, bell)},${y(b)}`, bell, width, muted(bell))).join('');

  const segment = (change, bell) => {
    const from = rows[change].indexOf(bell) + 1;
    const to = rows[change + 1].indexOf(bell) + 1;
    return sCurve(x(from, bell), y(rowY(g, change)), x(to, bell), y(rowY(g, change + 1)));
  };

  if (apart && pull > 0) {
    // Layered ribbons each lie at one height, so draw whole ribbons, bell 1 last (on top).
    for (let bell = g.n; bell >= 1; bell--) {
      // One path from end to end, so there is no seam where the end pieces would join.
      let d = '';
      for (let change = from; change < to; change++) {
        const p = segment(change, bell);
        if (change === from) d += atStart ? `M${p[0][0]},${yTop}L${p[0]}` : `M${p[0]}`;
        d += `C${p[1]} ${p[2]} ${p[3]}`;
      }
      if (atEnd) d += `L${x(last.indexOf(bell) + 1, bell)},${yEnd}`;
      out += casing(d, width + 7) + strand(d, bell, width, muted(bell));
    }
  } else {
    if (atStart) out += ends(first, rowY(g, 0) - stub, rowY(g, 0) + 0.7);
    if (atEnd) out += ends(last, rowY(g, rows.length - 1) - 0.7, rowY(g, rows.length - 1) + stub);
    const byChange = Array.from({ length: to - from }, () => []);
    for (const c of signed) if (c.change >= from && c.change < to) byChange[c.change - from].push(c);
    byChange.forEach((crossings, i) => {
      const change = from + i;
      const crossing = new Set(crossings.flatMap((c) => [c.left, c.right]));
      for (const bell of rows[change]) {
        if (!crossing.has(bell)) out += strand(joined(segment(change, bell)), bell, width, muted(bell));
      }
      for (const c of crossings) {
        const over = c.sign > 0 ? c.left : c.right;
        const under = c.sign > 0 ? c.right : c.left;
        const top = segment(change, over);
        out += `<g class="crossing" data-change="${change}" data-position="${c.position}" data-over="${over}">` +
          strand(joined(segment(change, under)), under, width, muted(under)) +
          casing(curve(piece(top, 0.22, 0.78)), width + 9) +
          strand(joined(top), over, width, muted(over)) +
          '</g>';
      }
    });
  }

  const r = Math.min(15, g.spacing * 0.27);
  // While pulled apart the numbers stay in view even if the true ends are off screen.
  const keep = (value) => (apart && pull > 0 ? Math.max(camera + r + 6, Math.min(camera + g.view - r - 6, value)) : value);
  first.forEach((bell, i) => { out += badge(x(i + 1, bell), keep(yTop), bell, r, muted(bell)); });
  last.forEach((bell, i) => { out += badge(x(i + 1, bell), keep(yEnd), bell, r, muted(bell)); });
  return out;
}

/** The column of rows written as numbers. */
export function drawLabels(course, g, highlight = 0, range = [0, course.rows.length - 1]) {
  const size = Math.min(15, g.step * 0.42);
  const left = positionX(g, g.n) + g.ribbon / 2 + 14;
  const cell = Math.min(size * 0.72, (g.width - left - 4) / g.n);
  return course.rows.slice(range[0], range[1] + 1).map((row, k) =>
    `<g class="rowlabel" data-row="${range[0] + k}">` +
    row.map((bell, i) =>
      `<text class="${highlight === bell ? `hot b${bell}` : ''}" x="${left + i * cell + cell / 2}" y="${rowY(g, range[0] + k)}" font-size="${size}">${bell}</text>`,
    ).join('') + '</g>').join('');
}

/** Playhead line, dimming of what has not been rung yet, and the bell now sounding. */
export function drawPlayhead(course, g, { row, float, place, highlight = 0 }) {
  const y = rowY(g, float);
  const r = Math.min(14, g.spacing * 0.25);
  let out = `<rect class="unrung" x="0" y="${y + r}" width="${g.width}" height="${Math.max(0, g.total + g.height - y)}"/>` +
    `<line class="playline" x1="${positionX(g, 1) - g.spacing / 2}" x2="${positionX(g, g.n) + g.ribbon / 2 + 8}" y1="${y}" y2="${y}"/>`;
  course.rows[row].forEach((bell, i) => {
    const sounding = i === place;
    const muted = highlight && highlight !== bell ? ' muted' : '';
    out += badge(positionX(g, i + 1), rowY(g, row), bell, sounding ? r * 1.3 : r * 0.85, `${muted}${sounding ? ' sounding' : ''}`);
  });
  return out;
}
