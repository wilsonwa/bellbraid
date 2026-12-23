// A printable ribbon card: one standalone SVG, black, white and grey only. Pure: returns text.
import { sCurve, piece, curve, joined } from './ribbon.js';

export const ROWS_PER_COLUMN = 60;
export const MAX_COLUMNS = 16;

const SPACING = 22;
const STEP = 22;
const RIBBON = 10;
const MARGIN = 30;
const COLUMN_GAP = 30;
const MIN_WIDTH = 560;

// Each bell differs by shade and centre line, so no colour is needed to tell them apart.
const LOOKS = [
  { fill: '#ffffff' },
  { fill: '#555555' },
  { fill: '#bbbbbb' },
  { fill: '#ffffff', line: '#000000', dash: '5 3' },
  { fill: '#bbbbbb', line: '#000000', dash: '1.5 3' },
  { fill: '#555555', line: '#ffffff', dash: '5 3' },
];

const escapeXml = (text) => String(text)
  // Characters XML does not allow at all.
  .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD]/g, '')
  .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Break text into lines of at most `max` characters, splitting very long words. */
export function wrap(text, max) {
  const lines = [''];
  for (let word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.length - 1;
    if (lines[last] && lines[last].length + word.length + 1 <= max) lines[last] += ` ${word}`;
    else {
      if (lines[last]) lines.push('');
      while (word.length > max) {
        lines[lines.length - 1] = word.slice(0, max);
        word = word.slice(max);
        lines.push('');
      }
      lines[lines.length - 1] = word;
    }
  }
  return lines;
}

const stroke = (d, colour, width, extra = '') =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}"${extra}/>`;

export function renderCard({ name, notation, ruleWords, verdict, course, signed, highlight = 0 }) {
  const n = course.stage;
  const changes = course.rows.length - 1;
  const shown = Math.min(changes, ROWS_PER_COLUMN * MAX_COLUMNS);
  const columns = Math.max(1, Math.ceil(shown / ROWS_PER_COLUMN));
  const columnWidth = n * SPACING;
  const width = Math.max(MIN_WIDTH, MARGIN * 2 + columns * columnWidth + (columns - 1) * COLUMN_GAP);
  const chars = Math.floor((width - MARGIN * 2) / 7.4);

  const look = (bell) => {
    if (!highlight) return LOOKS[bell - 1];
    return highlight === bell ? { fill: '#000000', line: '#ffffff', dash: '4 4' } : { fill: '#ffffff' };
  };
  // The outline stops exactly at a join and the fill runs a hair past it, so no seam shows.
  const ribbon = (d, bell, over = d) => {
    const { fill, line, dash } = look(bell);
    return `<g data-bell="${bell}">` + stroke(d, '#000000', RIBBON) + stroke(over, fill, RIBBON - 2.5) +
      (line ? stroke(d, line, 1.5, ` stroke-dasharray="${dash}"`) : '') + '</g>';
  };
  const text = (x, y, value, size, extra = '') =>
    `<text x="${x}" y="${y}" font-size="${size}"${extra}>${escapeXml(value)}</text>`;

  let body = '';
  let y = MARGIN + 20;
  body += text(MARGIN, y, name, 22, ' font-weight="bold"');
  const paragraph = (value, size = 13) => {
    for (const line of wrap(value, chars)) {
      y += size + 5;
      body += text(MARGIN, y, line, size);
    }
    y += 4;
  };
  y += 6;
  paragraph(notation);
  paragraph(`${n} bells, ${changes} changes. ${ruleWords}.`);
  paragraph(verdict);
  if (shown < changes) paragraph(`Excerpt: only the first ${shown} of ${changes} changes are drawn.`);
  else if (columns > 1) paragraph('Read each column downwards, then carry on at the top of the next.');

  const byChange = Array.from({ length: shown }, () => []);
  for (const c of signed) if (c.change < shown) byChange[c.change].push(c);

  const top = y + 52;
  const rowsInColumn = Math.min(ROWS_PER_COLUMN, shown);
  const left = (width - (columns * columnWidth + (columns - 1) * COLUMN_GAP)) / 2;
  for (let column = 0; column < columns; column++) {
    const from = column * ROWS_PER_COLUMN;
    const to = Math.min(shown, from + ROWS_PER_COLUMN);
    const x = (position) => left + column * (columnWidth + COLUMN_GAP) + (position - 0.5) * SPACING;
    const rowY = (row) => top + (row - from) * STEP;
    const segment = (change, bell) => sCurve(
      x(course.rows[change].indexOf(bell) + 1), rowY(change),
      x(course.rows[change + 1].indexOf(bell) + 1), rowY(change + 1),
    );
    // `head` and `tail` let the fill run into the neighbouring piece, not past a free end.
    const ends = (row, at, a, b, head, tail) => {
      let out = '';
      course.rows[row].forEach((bell, i) => {
        const line = (p, q) => `M${x(i + 1)},${p}L${x(i + 1)},${q}`;
        out += ribbon(line(a, b), bell, line(a - head, b + tail)) +
          text(x(i + 1), at, bell, 13, ' text-anchor="middle" font-weight="bold"');
      });
      return out;
    };
    body += text(x(1) - SPACING / 2, top - 34, `Changes ${from + 1}–${to}`, 11);
    body += ends(from, top - 18, top - 14, top, 0, 0.7);
    for (let change = from; change < to; change++) {
      const crossing = new Set(byChange[change].flatMap((c) => [c.left, c.right]));
      for (const bell of course.rows[change]) {
        if (!crossing.has(bell)) body += ribbon(curve(segment(change, bell)), bell, joined(segment(change, bell)));
      }
      for (const c of byChange[change]) {
        const over = c.sign > 0 ? c.left : c.right;
        const under = c.sign > 0 ? c.right : c.left;
        const path = segment(change, over);
        body += `<g class="crossing" data-change="${change}" data-position="${c.position}" data-over="${over}">` +
          ribbon(curve(segment(change, under)), under, joined(segment(change, under))) +
          stroke(curve(piece(path, 0.24, 0.76)), '#ffffff', RIBBON + 6) +
          ribbon(curve(path), over, joined(path)) + '</g>';
      }
    }
    body += ends(to, rowY(to) + 28, rowY(to), rowY(to) + 14, 0.7, 0);
  }
  const height = Math.ceil(top + rowsInColumn * STEP + 34 + MARGIN);

  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" ` +
    'font-family="Georgia, \'Times New Roman\', serif" fill="#000000">' +
    `<title>${escapeXml(`${name}: ${ruleWords}`)}</title>` +
    `<rect width="${width}" height="${height}" fill="#ffffff"/>${body}</svg>\n`;
}
