# Brief 5: build the puzzles

**Goal:** someone who knows nothing about ringing or braids opens `play.html` on a phone, solves the first levels without help, and at “The plait” finds out for themselves that rock-paper-scissors is what holds a hair plait together.

Work in `/home/user/bellbraid`. Read `GAME.md` first: its rules, goals, words, facts and scope are binding. Then `DESIGN.md` (conventions) and the present code. No runtime dependencies, no build step, no network requests, nothing installed (Node 22 and Playwright with Chromium are there; Playwright is found through `NODE_PATH`).

Do not edit `reference/make_levels.py` or `reference/levels.json`, and do not port one language to the other. If your solver disagrees with them, find out why and report it. If a level seems wrong or no fun, report it; do not change it.

## Files

```
play.html   play.css (or additions to style.css)
src/engine/word.js    braid words: pure
src/game/levels.js    definitions, facts and words, in play order
src/game/rules.js     game state: pure
src/game/solver.js    exhaustive solver: pure, used by tests only, never loaded by the page
src/game/play.js      page state and wiring
test/unit/word.test.js  game.test.js  solver.test.js     test/browser/play.test.js
```

`package.json` runs `test/unit/*.test.js` and `test/browser/*.test.js`, so tests in those folders are picked up.

## 1. Engine: `word.js`

A word is a list of `{position, sign}`; signs as in `DESIGN.md` (+1: the ribbon starting on the left passes over).

- `reduceWord(word)`: handle reduction as given in `GAME.md`. Take the handle that ends first; the replacement is only valid for it.
- `isLoose(word)`: whether that ends empty. Only ask it about words that bring everyone home.
- `withoutRibbon(word, bell)`: as in `GAME.md`, for a word starting from rounds.
- `linkSums(word, stage)`: sum of signs per pair.

Test against Artin's action on the free group, written in the test file only, on at least 10,000 seeded random words on 3 to 6 ribbons. Purely random words are almost never loose, so build many loose ones: insert `u · (i, i+1, i, −(i+1), −i, −(i+1)) · u⁻¹` at random places, then flip one sign in some of them. Assert that both answers occur at least 1,000 times. Check that the two braid relations and `i, −i` are loose, and that the hair plait `1+ 2-` three times is not, but is without any one ribbon.

## 2. Game rules: `rules.js`

A pure state machine: `start(level)`, `ring(state, change)`, `undo(state)`, `goals(state)`, `won(state)`. A change is text as in `levels.json`: `"1+3-"` when `choose` is true, `"13"` when false (there the lower number goes over). `ring` returns either the next state or a refusal with a code and the values its sentence needs: no swap, bell in two swaps, row already rung, already home (with `noRepeat`), no rows left. `goals` returns one entry per chip with `met`, `pending` (not home yet) or `unmet`.

Edge cases to get right: the opening rounds does not count as rung until returned to; rows already in place do count; `maxRows` counts only added rows; undo cannot remove the rows already in place; a level is checked only after a change the player rang.

## 3. Solver: `solver.js`

Breadth-first by rows, merging equal states, as `GAME.md` describes. State: present row; rows rung as far as the rules or goals need them; braid as Dynnikov coordinates; link sums and reduced braids if a goal needs them. For each state carry the number of ways to reach it and the probability that even random choice among allowed changes reaches it. Stop at the first depth with a win. Do not prune.

Dynnikov step. Write `x⁺ = max(x,0)`, `x⁻ = min(x,0)`. The vector starts `(0,1,0,1,…)`, two entries per ribbon. A crossing at position `i` changes entries `(a,b,c,d)`, numbers `2i−1` to `2i+2` counting from 1:

```
sign +1:  z = a − b⁻ − c + d⁺            sign −1:  z = a + b⁻ − c − d⁺
  a' = a + b⁺ + (d⁺ − z)⁺                  a' = a − b⁺ − (d⁺ + z)⁺
  b' = d − z⁺                              b' = d + z⁻
  c' = c + d⁻ + (b⁻ + z)⁻                  c' = c − d⁻ − (b⁻ − z)⁻
  d' = b + z⁺                              d' = b − z⁻
```

The entries grow with length. Ordinary numbers are ample for these levels; throw if one is not a safe integer. Watch out for `-0` if you turn them into text keys.

Tests, for **every** level, against `levels.json`:

- the definitions in `levels.js` equal it, in the same order, and so do the facts;
- your solver's fewest rows, number of answers and choice bits equal it (bits to 0.1). `every-row` is the big one: about half a minute in the Python version. Use bit masks for its rows. If it still takes over 20 s, run it only when `SLOW=1` and say so;
- the stored answer, played through `rules.js`, wins on its last change and not before;
- `isLoose` and the Dynnikov test agree on every state at home met while solving at least three levels.

Also test levels that should fail: one with no answer, and one whose `maxRows` is a row too few.

## 4. Page

`GAME.md` sets out the turn, feedback, layout and words. Notes on doing it:

- **Reuse** `ribbon.js`, `audio.js`, `synth.js`, `constants.js` and the colours. The first page must look and behave exactly as before, apart from one link; its tests must pass unchanged. Extend `ribbon.js` only through options whose defaults leave it as it is.
- `drawRibbons` takes a course `{stage, rows, crossings}` and signed crossings, so a growing game state fits it. With no rows yet there are no changes: check `layout` copes. Follow the newest row as the ribbons grow.
- **Pulling apart needs care.** Its `apart` mode draws whole ribbons with bell 1 on top, which is right only for Layered. In the game, a loose braid may have any order of heights or none. Add an option that keeps every crossing as rung while each ribbon slides to its own straight line. No crossing may flip during the pull.
- Taking a ribbon away: fade it, then pull the others according to `isLoose(withoutRibbon(…))`.
- **Dragging:** pointer events with capture, `touch-action: none` on the bells only. The dragged bell ends up over. A cancelled pointer or a drag of less than about half a gap changes nothing. A drag stages the swap; only Ring rings it. Choosing a gap clears a chosen gap next to it.
- **Keys:** as in `GAME.md`. Enter on a focused button other than a gap must do that button's own job, not ring.
- **Sound:** create the audio context on the first press and strike rows straight on the audio clock, about 0.17 s between bells. A new row, undo or level change cancels strikes that have not begun. Everything works if audio is refused or never starts; never wait for it.
- **Focus** stays on the rail after ringing, although the bells have moved.
- Set text with `textContent`, never by building HTML from the address or storage. Read both strictly; ignore what is not understood.
- Expose a small read-only state hook for tests, as the first page does.
- `drawRibbons` marks crossings with `data-change`, `data-position` and `data-over`: use them in tests.

Browser tests (no console errors, no external requests):

- **every level** solved through the real controls from its stored answer, ending in its *after* line. Use gap taps for all, and drags for at least `slip-off` and `the-plait`;
- drawn over and under equal the state, including the waiting swap and throughout a pull;
- a refusal of each kind says why and changes nothing;
- home but not solved: what is missing is named, then undo and carry on;
- a longer answer does not get the *after* line or the fewest-rows mark;
- hints, on and off the stored answer's path; take one away; undo to the start and no further;
- keyboard only, for one whole level with `choose`; touch drag on a phone-sized touch page;
- strikes: each rung row sounds each bell once, in order; undo and a quick next row leave none behind;
- progress survives a reload, spoiled storage and refused storage; good and bad links;
- no page scroll while playing at 360 × 640 for 3, 4 and 6 bells, and no controls overlap; reduced motion.

Extend `test/screenshots.js` with: level list; first level; a waiting swap; `the-plait` half done and solved; `keystone` with 2 taken away; `queens`; `all-for-one` solved; each on phone and desktop. **Look at every one** and fix what is wrong. Ask of each: would a newcomer know what to do next?

## Also

A short “Play” section in `README.md` with one picture, stating how the game decides loose or tangled; a v0.3 entry in `ITERATIONS.md`; version 0.3.0. Leave the README's statements about the first page as they are. No names of AI models and no personal details in the repository, except the attribution lines your session gives you for commits. Commit locally in sensible steps; never push.

**Done when** both test commands pass and you have looked at the screenshots. Report: exact test results and how long they took, anything skipped, any disagreement with `levels.json`, levels that felt wrong to play, and what you are least sure of.
