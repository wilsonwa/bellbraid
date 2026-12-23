# Bellbraid

**Ring a peal, get a plait.** Bellbraid is a small web page where bell-ringing patterns are heard as bells and drawn as braided ribbon, because they are the same mathematical object.

## Why this

English change ringers don't play tunes. They ring every bell once per row, and from row to row a bell may only swap with a neighbour. A braider does the same thing: at each step, adjacent strands cross. So any ringing "method" is a recipe for a braid once you decide which strand passes over.

The smallest case is the reason to build it:

- The full set of changes on three bells is 6 rows. Weave it over-under and you get the **ordinary three-strand hair plait**.
- Join the ends of that plait and you get the **Borromean rings**: three loops, no two of them linked, that still can't be pulled apart.

People have been ringing and plaiting this same object for centuries. It is a winter project about bells and ribbon that happens to be true.

## The one idea the interface must land

The bells fix *where* strands cross, not *which goes over*. The user picks a crossing rule:

| Rule | Which strand passes over | Result |
|---|---|---|
| **Woven** | The left strand at odd positions, the right strand at even positions | A real plait. Certified tangled for all eight built-in methods. |
| **Layered** | Always the lower-numbered bell | Looks nearly as intricate, but each strand lies at its own height, so a full course slides apart completely. |

The two sound identical. Switching between them, then trying to "pull it apart", is the surprise.

## What can honestly be claimed

- Layered + course returns to rounds: always comes undone (each strand has its own height).
- Woven + returns to rounds: we compute the Burau matrix at a fixed value modulo a prime. If it is **not** the identity, the braid is certainly tangled. If it **is** the identity, the answer is "undetermined", never "undone" (Burau is not faithful in general).
- "Tangled" means with both ends held fixed.
- Pairwise linking numbers can all be 0 in a tangled braid (three bells). They are a detail, not the test.

## v0.1 scope

- Pure engine: place notation, rows, truth check, crossings, linking numbers, Burau certificate, closure components.
- Eight built-in methods on 3 to 6 bells (`reference/vectors.json`).
- Ribbon view with correct over/under; numbers alongside; playhead in step with the sound.
- Synthesised bells through Web Audio (no samples), with speed control.
- Woven/Layered switch and a "Pull it apart" animation whose outcome follows the verdict.
- A bell can be singled out so its path stands out (ringers call this the blue line).
- Works without sound, by keyboard, on a phone, and with reduced motion.

Not in v0.1: custom notation, calls, export, 3D, accounts, analytics, any network request.

## Later iterations

- **v0.2 Make your own:** type place notation with helpful errors; bobs and singles for Plain Bob Minor, including a full 720; shareable link in the URL hash; printable SVG ribbon card.
- **v0.3 By hand:** printable braiding instructions ("left over middle…") so a method can be made in real ribbon; closed-loop view showing the Borromean rings.
- **v0.4 Ring along:** take one bell yourself by tapping a key, with timing feedback.

## Architecture

Static ES modules, no build step, no runtime dependencies.

```
index.html  style.css
src/engine/   pure logic: no DOM, no audio, no clock
src/audio.js  scheduling and synthesis
src/ribbon.js drawing
src/app.js    state and wiring
test/         node:test unit tests; Playwright browser tests
reference/    make_vectors.py, an independent oracle, and its vectors.json
```

The oracle is a separate implementation in another language. The engine must match it; neither should be ported from the other.

## Conventions (fixed here, so all parts agree)

- Positions and bells count from 1. Bell 1 is the treble (highest pitch). Rounds is `123…n`.
- Place notation: digits are the positions that stay put; everyone else swaps in adjacent pairs. `x` or `-` means nobody stays put. `.` separates changes.
- A crossing is `{change, position, left, right, sign}`, where `position` is the left position before the swap. **Sign +1: the strand starting on the left passes over.** −1: it passes under.
- Woven: +1 when `position` is odd, otherwise −1. Layered: +1 when `left < right`, otherwise −1.
- A course is leads repeated until rounds returns. It is *true* if no row repeats, counting the final rounds but not the opening one.
- Linking number of two bells: half the sum of signs of their crossings, for a course that returns to rounds.
