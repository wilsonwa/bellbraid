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
