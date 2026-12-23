# Brief 2: build v0.1

**Goal:** someone who has never heard of change ringing opens the page, presses Ring, hears bells while a ribbon plaits itself, and within a minute discovers that one version pulls apart and the other doesn't.

Read `/home/user/bellbraid/DESIGN.md` first; its conventions and honesty rules are binding. If `reference/RESEARCH.md` exists, use its sound, rhythm and tuning values. If not, use sensible ones and keep them in one constants block.

Work in `/home/user/bellbraid`. No runtime dependencies, no build step, no network requests. Node 22 and Playwright with Chromium are preinstalled (`require('playwright')`); never install them. Do not edit `reference/make_vectors.py` or `reference/vectors.json`. If the engine disagrees with them, find out why and report it.

## Engine (build and test this first)

Pure functions in `src/engine/`:

- Parse place notation (`x`, `-`, `.`, digits) for a stage. Reject bad input with a message naming the change and the problem: place out of range, duplicate, or an odd gap that leaves a bell with nobody to swap with. Do not silently add implied places in v0.1.
- Generate the rows and crossings of a course, with a safety cap on length.
- Check truth; sign crossings by rule; compute linking numbers, permutation cycles and the Burau certificate.
- `verdict(course, rule)` returns `comes-apart`, `tangled` or `undetermined`, as DESIGN.md defines.

Watch out: multiplying numbers near 10⁹ overflows JavaScript's safe integers. Use BigInt or a small enough prime.

## Interface

- Opens on Plain Hunt on Three, woven: the hair plait. Say so in one plain sentence. Don't start sound until the user presses something.
- The ribbon is the hero: big, smooth curves, an unmistakable gap or shadow where one strand goes under. Crossings must match the engine's signs. Longer methods scroll with the playhead.
- Sound comes from the audio clock with look-ahead scheduling, and the visuals follow that clock. Pause, resume, method change and speed change must leave no stuck or doubled notes. If audio is unavailable, the visuals still run.
- "Pull it apart": layered strands separate into straight parallel lines; woven strands draw tight and stop. The result is also stated in words. It is an illustration driven by the verdict, not a physics simulation, so don't describe it as one.
- Controls: method, Woven/Layered, Ring/Pause, speed, volume, highlight a bell.
- Look: a winter evening and dyed ribbon, not a dashboard. Pick a considered palette with six strands that are distinguishable without colour alone (numbers at both ends). Use system fonts or none that need downloading.
- Accessible: labelled controls, visible focus, full keyboard use, AA text contrast, verdict announced to screen readers, reduced motion respected. No horizontal page scroll at 360 px.
- Plain words. Explain a ringing term where it first appears, or don't use it.

## Tests

- `npm test` runs `node:test`: every field in `vectors.json` for all eight methods, plus parser errors and the "undetermined" path.
- `npm run test:browser` serves the folder and checks with Playwright: loads with no console errors and no external requests; the drawn over/under matches the engine for at least two methods and both rules; play, pause and switching mid-play; both pull-apart outcomes; keyboard-only use; 360 px layout. Expose a small read-only state hook for tests if you need one.
- Take desktop and phone screenshots of the opening state, mid-ring, both pull-apart results and Cambridge Surprise Minor. **Look at every one** and fix what looks wrong. Keep the best few in `docs/`.

## Also

Write a short `README.md` (what it is, a picture, how to run, how to test, what "tangled" does and doesn't claim, credits), and start `ITERATIONS.md` with a v0.1 entry. Commit in sensible steps.

**Done when** both test commands pass and you have checked the screenshots yourself. Report: what works, exact test results, anything skipped, and what you're least sure of. You can't hear the audio, so say how you checked it (for example, rendering offline and inspecting pitch, level and clipping).
