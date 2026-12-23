# Iterations

## v0.1: ring it, plait it, pull it

Eight methods on 3 to 6 bells, ribbons with over and under, synthesised bells, the Woven/Layered switch, “Pull it apart”, and following one bell.

Choices made while building:

- Each bell is rendered once into a buffer from its partials, instead of seven live oscillators per strike. Cheaper on phones and testable without a browser.
- The verdict sits inside the ribbon frame so it can be read on a phone without scrolling.
- Short courses are squeezed to fit whole; long ones scroll with the playhead.
- A hidden tab pauses the ringing.

Known weak points:

- Nobody has listened to the bells yet. Pitch, decay and clipping were checked numerically only; loudness balance and character need ears.
- Timing against the audio clock is tested in headless Chromium only. No real phone, Safari or Firefox.
- “Drawn tight” for woven ribbons is a gentle squeeze; it could look more like a pull.
- On long methods only part of the course is in view when pulled apart.
- You cannot scroll the ribbon by hand; it follows the playhead.

To look into:

- Every woven course may be provably tangled without the matrix check: each neighbouring pair of positions is always crossed the same way round, and Dehornoy’s ordering says such a braid is never trivial. Verify against a source before relying on it.
