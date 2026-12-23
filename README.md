# Bellbraid

**Ring the changes, get a plait.** A small web page where English change-ringing patterns are heard as bells and drawn as braided ribbon.

![Three ribbons plaited by Plain Hunt on Three](docs/opening.png)

**Live:** https://wilsonwa.github.io/bellbraid/

Bell ringers ring every bell once per row, and between rows a bell may only swap with a neighbour. Draw each swap as two ribbons crossing and you have a braid. The bells decide where ribbons cross but not which goes over, so you choose:

- **Woven:** over and under in turn. On three bells this is the ordinary hair plait.
- **Layered:** the lower-numbered bell is always on top.

Both sound the same. Press **Pull it apart** on each and see the difference.

| Ringing | Woven, pulled | Layered, pulled |
|---|---|---|
| ![Phone view while ringing](docs/phone-ringing.png) | ![Woven ribbons staying tangled](docs/phone-woven.png) | ![Layered ribbons lying straight](docs/phone-layered.png) |

## Play

There is a second page of 18 puzzles, `play.html`, linked from the first. You choose which neighbours swap and, from the second chapter, which ribbon goes over. Reach the goal; from the second chapter, whenever everyone is home, the ribbons are tugged and come apart or hold.

<img src="docs/puzzle-plait.png" alt="The plait puzzle, solved, on a phone" width="300">

The puzzles decide “loose” or “tangled” exactly, with both ends held still, by **handle reduction** (Dehornoy): the crossings are simplified using only moves the ribbons themselves could make. If none is left they come apart; if the method stops with some left, they cannot. This differs from the first page's check, described below, which can only prove a tangle. The rules and levels are in [GAME.md](GAME.md). Each level's facts were computed by exhaustive search, twice, by separate programs (`reference/make_levels.py` and `src/game/solver.js`).

## Make your own

- **Type notation** for 3 to 6 bells. Each step is one change: the numbers are the places that stay put, everyone else swaps in pairs, `x` means all swap, and dots separate changes. What you type is repeated until the bells are back in order. Comma shorthand is not understood.
- **Call Plain Bob Minor.** Make each lead plain, bob or single. The preset `ppppbbsppb`, rung six times, gives all 720 orders of six bells once each.
- **Share it.** The address bar always holds the pattern, crossing rule and followed bell, for example `#bells=4&own=x.14.x.12&rule=layered&bell=3`.
- **Move through it.** While not ringing, use the row slider or mouse wheel; ringing carries on from there.
- **Print it.** “Download card” saves an SVG in black, white and grey, with its name, notation and verdict. It prints on one A4 or Letter sheet. Long patterns wrap into columns; beyond 960 changes it draws the first 960 and says so.

![All 720 rows, with one bell followed](docs/calls-720.png)

## Run

No build step and no dependencies. ES modules need to be served over HTTP:

```sh
npm start          # then open http://127.0.0.1:8000/
```

## Test

```sh
npm test               # engine, rhythm and bell synthesis (node:test)
npm run test:browser   # the page in Chromium; needs Playwright (print test also uses poppler)
npm run screenshots    # writes pictures of the main states to test-results/
```

The engine is checked against `reference/vectors.json`, produced by a separate Python implementation (`reference/make_vectors.py`).

## What “tangled” does and does not claim

- **Tangled** means the ribbons cannot be straightened with both ends held still. The page computes the Burau matrix of the braid at one fixed value modulo a prime. If it is not the identity, the braid is certainly tangled.
- If it were the identity, the answer would be **undetermined**, never “undone”: the Burau representation does not detect every braid.
- **Comes apart** is only said on a course that returns to rounds, for the layered rule (each ribbon lies at its own height) or when the ribbons never cross at all.
- For your own patterns the same checks run. We have not found a pattern that makes the woven or layered rule answer “cannot tell”; that wording is tested by forcing the check.
- The pulling is an illustration of the answer, not a physics simulation.
- Linking numbers can all be zero in a tangled braid (three bells), so they are not the test.

Drawing ringing as braids is not a new idea; see the prior art in [reference/RESEARCH.md](reference/RESEARCH.md).

## The sound

The bells are synthesised in the browser from seven decaying partials; nothing is recorded or downloaded. The frequency ratios follow bell-tuning practice. The loudness and decay of each partial are design choices, not measurements of a real bell.

## Credits

- Method notation and lead heads were checked against the Central Council of Church Bell Ringers’ Methods Library (via the [kneasle/cc-method-lib](https://github.com/kneasle/cc-method-lib) copy, September 2023).
- Bell partials draw on Bill Hibbert’s writing on bell tuning.
- Sources and their reliability are listed in [reference/RESEARCH.md](reference/RESEARCH.md).

## Licence

MIT. See [LICENSE](LICENSE).
