// Place notation: digits are positions that stay put; everyone else swaps in adjacent pairs.

/**
 * Parse notation such as "x.14.x.12" for a stage (number of bells).
 * Returns one entry per change: { token, swaps } where swaps lists the left position of each pair.
 * Implied places are deliberately not added.
 */
export function parseNotation(text, stage) {
  if (!Number.isInteger(stage) || stage < 2 || stage > 9) {
    throw new Error(`Stage must be a whole number of bells from 2 to 9, not ${stage}.`);
  }
  // "x" (or "-") separates itself from its neighbours, so "x14x14" also works.
  const tokens = String(text).trim().replace(/[xX-]/g, '.x.').split('.').map((t) => t.trim());
  // Drop the empty pieces that splitting around "x" creates, but report genuine "..".
  const raw = String(text).trim();
  if (raw === '') throw new Error('Change 1: the notation is empty.');
  if (/^\.|\.$|\.\s*\./.test(raw)) {
    const before = raw.split(/\.\s*(?=\.|$)/)[0];
    const n = raw.startsWith('.') ? 1 : before.replace(/[xX-]/g, '.x.').split('.').filter(Boolean).length + 1;
    throw new Error(`Change ${n}: nothing between the dots.`);
  }
  return tokens.filter(Boolean).map((token, i) => parseChange(token, stage, i + 1));
}

function parseChange(token, stage, number) {
  const fail = (problem) => {
    throw new Error(`Change ${number} ("${token}"): ${problem}`);
  };
  const places = new Set();
  if (token !== 'x') {
    for (const ch of token) {
      if (!/^[0-9]$/.test(ch)) fail(`"${ch}" is not a place.`);
      const place = Number(ch);
      if (place < 1 || place > stage) fail(`place ${ch} is out of range for ${stage} bells.`);
      if (places.has(place)) fail(`duplicate place ${ch}.`);
      places.add(place);
    }
  }
  const swaps = [];
  for (let p = 1; p <= stage; p++) {
    if (places.has(p)) continue;
    if (p === stage || places.has(p + 1)) {
      fail(`odd gap: the bell in position ${p} has nobody to swap with.`);
    }
    swaps.push(p);
    p++;
  }
  return { token, swaps };
}
