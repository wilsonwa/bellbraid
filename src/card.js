// A printable ribbon card: one standalone SVG, black, white and grey only. Pure: returns text.
import { sCurve, piece, curve } from './ribbon.js';

export const MAX_ROWS = 960;
/** Printed width. The height follows from the drawing, which is kept shallow enough for A4 or Letter. */
export const PRINT_WIDTH_MM = 190;
export const MAX_ASPECT = 1.3;

const SPACING = 22;
const STEP = 22;
const RIBBON = 10;
const MARGIN = 30;
const COLUMN_GAP = 22;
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

// How far each end runs into its neighbour. The fill reaches further than the outline, so it
// covers the next outline's overlap, and no seam shows on screen or in print.
const OUTLINE_LAP = 0.4;
const FILL_LAP = 1.2;
const lapped = (p, by) => `M${p[0][0]},${p[0][1] - by}L${p[0]}C${p[1]} ${p[2]} ${p[3]}L${p[3][0]},${p[3][1] + by}`;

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

/** Header lines and sizes for a card with this many columns. */
function arrange(n, shown, columns, title, paragraphs) {
  const rows = Math.ceil(shown / columns);
  const columnWidth = n * SPACING;
  const width = Math.max(MIN_WIDTH, MARGIN * 2 + columns * columnWidth + (columns - 1) * COLUMN_GAP);
  // Wider cards print smaller, so their header text grows to match.
  const scale = width / MIN_WIDTH;
  const size = 12 * scale;
  const chars = Math.floor((width - MARGIN * 2) / (size * 0.57));
  let y = MARGIN + 20 * scale;
  const lines = [{ y, size: 22 * scale, value: title, extra: ' font-weight="bold"' }];
  y += 6;
  for (const paragraph of paragraphs) {
    for (const value of wrap(paragraph, chars)) {
      y += size + 5 * scale;
      lines.push({ y, size, value, extra: '' });
    }
    y += 4 * scale;
  }
  const heading = Math.min(11 * scale, (columnWidth + COLUMN_GAP) / 9);
  const top = y + 46 + heading;
  const height = Math.ceil(top + rows * STEP + 34 + MARGIN);
  return { rows, columns, columnWidth, width, height, lines, heading, top };
}

export function renderCard({ name, notation, ruleWords, verdict, course, signed, highlight = 0 }) {
  const n = course.stage;
  const changes = course.rows.length - 1;
  const shown = Math.min(changes, MAX_ROWS);

  const look = (bell) => {
    if (!highlight) return LOOKS[bell - 1];
    return highlight === bell ? { fill: '#000000', line: '#ffffff', dash: '4 4' } : { fill: '#ffffff' };
  };
  const ribbon = (d, bell, over = d) => {
    const { fill, line, dash } = look(bell);
    return `<g data-bell="${bell}">` + stroke(d, '#000000', RIBBON) + stroke(over, fill, RIBBON - 2.5) +
      (line ? stroke(d, line, 1.5, ` stroke-dasharray="${dash}"`) : '') + '</g>';
  };
  const text = (x, y, value, size, extra = '') =>
    `<text x="${x}" y="${y}" font-size="${size}"${extra}>${escapeXml(value)}</text>`;

  // Use the fewest columns that give a page-like shape.
  let card;
  for (let columns = 1; columns <= Math.max(1, Math.ceil(shown / 6)); columns++) {
    const paragraphs = [notation, `${n} bells, ${changes} changes. ${ruleWords}.`, verdict];
    if (highlight) paragraphs.push(`The black ribbon is bell ${highlight}.`);
    if (shown < changes) paragraphs.push(`Excerpt: only the first ${shown} of ${changes} changes are drawn.`);
    if (columns > 1) paragraphs.push('Read each column downwards, then carry on at the top of the next.');
    card = arrange(n, shown, columns, name, paragraphs);
    if (card.height <= card.width * MAX_ASPECT) break;
  }
  const { rows, columns, columnWidth, width, height, heading, top } = card;
  let body = card.lines.map((l) => text(MARGIN, l.y, l.value, l.size, l.extra)).join('');

  const byChange = Array.from({ length: shown }, () => []);
  for (const c of signed) if (c.change < shown) byChange[c.change].push(c);

  const left = (width - (columns * columnWidth + (columns - 1) * COLUMN_GAP)) / 2;
  for (let column = 0; column < columns; column++) {
    const from = column * rows;
    const to = Math.min(shown, from + rows);
    if (from >= to) break;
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
        out += ribbon(line(a - head * OUTLINE_LAP, b + tail * OUTLINE_LAP), bell,
          line(a - head * FILL_LAP, b + tail * FILL_LAP)) +
          text(x(i + 1), at, bell, 15, ' text-anchor="middle" font-weight="bold"');
      });
      return out;
    };
    body += text(x(1) - SPACING / 2, top - 34, `Changes ${from + 1}–${to}`, heading);
    body += ends(from, top - 18, top - 14, top, 0, 1);
    for (let change = from; change < to; change++) {
      const crossing = new Set(byChange[change].flatMap((c) => [c.left, c.right]));
      for (const bell of course.rows[change]) {
        if (!crossing.has(bell)) body += ribbon(lapped(segment(change, bell), OUTLINE_LAP), bell, lapped(segment(change, bell), FILL_LAP));
      }
      for (const c of byChange[change]) {
        const over = c.sign > 0 ? c.left : c.right;
        const under = c.sign > 0 ? c.right : c.left;
        const path = segment(change, over);
        body += `<g class="crossing" data-change="${change}" data-position="${c.position}" data-over="${over}">` +
          ribbon(lapped(segment(change, under), OUTLINE_LAP), under, lapped(segment(change, under), FILL_LAP)) +
          stroke(curve(piece(path, 0.24, 0.76)), '#ffffff', RIBBON + 6) +
          ribbon(lapped(path, OUTLINE_LAP), over, lapped(path, FILL_LAP)) + '</g>';
      }
    }
    body += ends(to, rowY(to) + 28, rowY(to), rowY(to) + 14, 1, 0);
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PRINT_WIDTH_MM}mm" viewBox="0 0 ${width} ${height}" ` +
    'preserveAspectRatio="xMidYMin meet" ' +
    'font-family="Georgia, \'Times New Roman\', serif" fill="#000000">' +
    `<title>${escapeXml(`${name}: ${ruleWords}`)}</title>` +
    `<rect width="${width}" height="${height}" fill="#ffffff"/>${body}</svg>\n`;
}
