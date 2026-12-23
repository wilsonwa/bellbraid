// Braid words: pure. A word is a list of {position, sign}; sign +1 means the ribbon that
// starts on the left passes over. Other properties are ignored.

/**
 * The handle that ends first, as [from, to], or null.
 * A handle is e·i … −e·i with no i or i−1 of either sign between.
 */
function firstHandle(w) {
  for (let to = 1; to < w.length; to++) {
    const i = Math.abs(w[to]);
    for (let from = to - 1; from >= 0; from--) {
      const j = Math.abs(w[from]);
      if (j === i || j === i - 1) {
        if (w[from] === -w[to]) return [from, to];
        break;
      }
    }
  }
  return null;
}

/**
 * Dehornoy's handle reduction. Every step is a legal move of the ribbons, and the result is
 * empty exactly when the braid is trivial.
 */
export function reduceWord(word) {
  let w = word.map(({ position, sign }) => position * sign); // +i left over, −i left under
  for (let handle = firstHandle(w); handle; handle = firstHandle(w)) {
    const [from, to] = handle;
    const e = Math.sign(w[from]);
    const i = Math.abs(w[from]);
    const middle = w.slice(from + 1, to).flatMap((x) =>
      Math.abs(x) === i + 1 ? [-e * (i + 1), Math.sign(x) * i, e * (i + 1)] : [x]);
    w = [...w.slice(0, from), ...middle, ...w.slice(to + 1)];
  }
  return w.map((x) => ({ position: Math.abs(x), sign: Math.sign(x) }));
}

/** Whether the ribbons come apart. Only ask about words that bring everyone home. */
export const isLoose = (word) => reduceWord(word).length === 0;

/** The word left when one ribbon is taken away. Bells start in rounds. */
export function withoutRibbon(word, bell) {
  let at = bell;
  const out = [];
  for (const { position, sign } of word) {
    if (position === at) at++;
    else if (position + 1 === at) at--;
    else out.push({ position: position > at ? position - 1 : position, sign });
  }
  return out;
}

/** The sum of crossing signs for every pair of bells, keyed "1-2". Bells start in rounds. */
export function linkSums(word, stage) {
  const sums = {};
  for (let a = 1; a <= stage; a++) {
    for (let b = a + 1; b <= stage; b++) sums[`${a}-${b}`] = 0;
  }
  const row = Array.from({ length: stage }, (_, i) => i + 1);
  for (const { position, sign } of word) {
    const [a, b] = [row[position - 1], row[position]];
    sums[`${Math.min(a, b)}-${Math.max(a, b)}`] += sign;
    row[position - 1] = b;
    row[position] = a;
  }
  return sums;
}
