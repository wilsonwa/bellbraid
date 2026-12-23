# Brief 4: build v0.2, "Make your own"

Start only when v0.1's must-fix review findings are fixed. Read `DESIGN.md`, `ITERATIONS.md` and the current code. Brief 2's constraints, conventions and definition of done still apply.

**Goal:** a visitor can make a pattern that is theirs, share it with a link, and print it.

1. **Type your own notation**, 3 to 6 bells. Show the ribbon as they type once it is valid; otherwise explain the problem in plain words beside the field and keep the last good ribbon. If the pattern repeats a row, say so kindly: it can still be a fine braid. An own pattern may give an `undetermined` verdict, so give that state real wording and test it.
2. **Bobs and singles for Plain Bob Minor.** The last change of a lead is `12` normally, `14` for a bob, `1234` for a single. Let the user toggle the call for each lead. Include this preset, which rings all 720 possible rows exactly once: the ten calls `p p p p b b s p p b`, repeated six times (p = plain, b = bob, s = single). It was found by computer search and checked for truth; confirm it in a unit test. Keep drawing smooth at this length: render only what is visible.
3. **Share link.** Put the pattern, crossing rule and highlighted bell in the URL hash. Treat the hash as untrusted: validate it, cap its length, never insert it as HTML, and fall back to the opening state with a brief message.
4. **Print card.** Download a standalone SVG of the ribbon with its name, notation and verdict, correct over/under, readable in black and white. Long patterns wrap into columns or state clearly that an excerpt is shown.

Add tests for each, including malformed hashes and SVG well-formedness. Extend `README.md` and add an `ITERATIONS.md` entry saying what changed and what the v0.1 review found, fixed and left open. If time runs short, drop item 4 first and say so.
