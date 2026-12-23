# Brief 3: independent review

You did not write this code. Find what is wrong with it before a person does. Review only; change no project files (scratch files go outside the repository).

Project: `/home/user/bellbraid`. Goals and binding conventions: `DESIGN.md`. The build brief for this iteration is in `briefs/`. Form your own view before reading `ITERATIONS.md`.

Run it, don't just read it. `npm test` and `npm run test:browser` run the tests; Playwright and Chromium are preinstalled (never install them).

Look at, in this order:

1. **Truth of claims.** Is every mathematical or historical statement on the page and in the README correct and no stronger than the evidence? Are the over/under crossings on screen really those of the stated rule? Check some by hand on the hair plait.
2. **Correctness.** Try to break the engine with inputs the tests don't cover. Does the oracle comparison really compare everything, or could it pass vacuously?
3. **Sound and timing.** Stuck, doubled or late notes on pause, rapid clicking, method change or a backgrounded tab; clipping; drift between sound and picture.
4. **A newcomer's first minute.** From screenshots at desktop and 360 px that you take yourself: is the idea clear, is it attractive, is anything confusing or jargon?
5. **Accessibility:** keyboard, screen reader, contrast, reduced motion.
6. **Tests** that would still pass if the feature were broken.

Report findings only, worst first. For each: severity (must fix / should fix / minor), file and line, how to reproduce or a concrete failing case, and a suggested fix. Separate what you confirmed by running from what you suspect. Say plainly if an area is fine. End with a verdict: ready, or ready after the must-fix items.
