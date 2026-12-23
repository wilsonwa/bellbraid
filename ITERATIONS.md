# Iterations

## v0.1: ring it, plait it, pull it

Eight methods on 3 to 6 bells, ribbons with over and under, synthesised bells, the Woven/Layered switch, “Pull it apart”, and following one bell.

Choices made while building:

- Each bell is rendered once into a buffer from its partials, instead of seven live oscillators per strike. Cheaper on phones and testable without a browser.
- The verdict sits inside the ribbon frame so it can be read on a phone without scrolling.
- Short courses are squeezed to fit whole; long ones scroll with the playhead.
- A hidden tab pauses the ringing.
- Sound is scheduled about 0.45 s ahead. There is no compressor; the input gain leaves headroom instead.

### Review of v0.1

Fixed:

- Audio that took more than 600 ms to start left bells trailing the picture by seconds. Bells are now scheduled only on the audio clock, and the page changes clock, keeping its place, whenever sound arrives or goes (including an interruption mid-ring).
- The tests passed with all cancel and stop code removed. New tests watch what actually sounds and require each strike exactly once.
- A look-ahead of 0.12 s dropped strikes on a busy page.
- Screen readers could not tell Woven from Layered.
- A disabled button looked enabled.
- Dimming while paused hid the Woven/Layered difference.
- The compressor made loudness swing.
- A course with no crossings now reads as coming apart; sliders have spoken values; a press during the first audio start is no longer ignored; the seam on straightened ribbons is gone.

Open:

- If audio is very slow to start, the first strikes are silent: the ribbons start and sound joins in.
- The slow-audio and interruption cases are simulated in Chromium, not seen on a real device.
- While ringing, the unrung part is still dimmed, so the two rules are easier to compare when paused.
- The weak points below.

Known weak points:

- Nobody has listened to the bells yet. Pitch, decay and clipping were checked numerically only; loudness balance and character need ears.
- Timing against the audio clock is tested in headless Chromium only. No real phone, Safari or Firefox.
- “Drawn tight” for woven ribbons is a gentle squeeze; it could look more like a pull.
- On long methods only part of the course is in view when pulled apart.
- You cannot scroll the ribbon by hand; it follows the playhead.

To look into:

- Every woven course may be provably tangled without the matrix check: each neighbouring pair of positions is always crossed the same way round, and Dehornoy’s ordering says such a braid is never trivial. Verify against a source before relying on it.

## v0.2: make your own

Changed:

- Typed notation for 3 to 6 bells, with the last working ribbon kept while the text is wrong.
- Plain Bob Minor with a plain, bob or single for each lead. A block of up to 60 leads is repeated whole until it ends in rounds. The preset `ppppbbsppb` rings six times for all 720 rows; a unit test checks it.
- The address holds pattern, rule and followed bell. It is checked strictly and capped in length; anything not understood opens the first page with a short message.
- A downloadable ribbon card (SVG, greys only).
- Courses over 150 changes are drawn a few screens at a time.
- An unknown answer now has its own wording, and the pull gives one tug and lets go.
- Ribbons that never cross are no longer explained as lying at different heights.

What the v0.1 review found, fixed and left open is listed under v0.1 above. Its fixes and tests are kept.

Choices:

- Bells are limited to 3 to 6 on the page, the range that has tuning and colours, although the engine accepts up to 9.
- Calls are entered as a repeating block, not as every lead of a long touch, so 720 rows take ten presses or one preset.

Open:

- No pattern is known to give “cannot tell” under either rule (about 59,000 random woven patterns gave none), so that state is tested by forcing it. The Dehornoy note below would explain this if it holds up.
- If a touch comes round part way through a block, ringing carries on to the block's end (and then reports repeated rows). Ringers would stop.
- Notation shorthand with commas is refused.
- The card is checked in Chromium only and has not been printed on paper. A 720-row card is wide (about 2000 by 1600 units), so its text is small on one sheet.
- Still no listening test, real phone, Safari or Firefox.
