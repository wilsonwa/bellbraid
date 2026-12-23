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
- Plain Bob Minor with a plain, bob or single for each lead. A block of up to 60 leads is repeated until a lead ends in rounds. The preset `ppppbbsppb` rings six times for all 720 rows; a unit test checks it.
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
- ~~A touch that came round part way through a block rang on to the block's end.~~ Fixed after the second review.
- Notation shorthand with commas is refused.
- The card is checked in Chromium only and has not been printed on paper. See the second review below for paper sizes.
- Still no listening test, real phone, Safari or Firefox.

### Second-tier review of v0.2

Fixed:

- Cards did not fit paper: the Cambridge card broke across two sheets mid-column and the 720-row card lost columns 8 to 12. Cards now have a physical width, choose their columns for a page-like shape, and print on one A4 or Letter sheet. A test prints them to PDF. The card names the followed bell.
- Rounds was only checked at the end of a block of calls, so adding a lead to the plain course gave a false 120 changes. Ringing now stops at the first lead end in rounds.
- Long patterns could only be seen by ringing through. A row slider and the mouse wheel move through them while idle or paused, ringing carries on from the chosen row, a “row n of N” readout shows the place and the current lead is marked.
- A single closing dot no longer counts as an error while typing, and the empty-field example suits the bell count. Links still refuse it in other positions.
- Links now survive trailing punctuation, empty parts and added parameters; the page's own values are checked as strictly as before.
- A bad-link message stayed after changes; the lead list looked complete when it was not; focus was lost when Add or Remove disabled itself; the link length cap had no test.

Open:

- A 720-row card fits one sheet, but its ribbons are about 1 mm wide and its column labels very small. A larger sheet or several pages would read better.
- The row slider appears only for courses over 12 changes. On touch screens the ribbon itself cannot be dragged, only the slider.
- Printing is checked with Chromium's PDF output only, not other browsers or a real printer.
- The open points listed under v0.2 above, except the one about ringing on past rounds, which is fixed.

## v0.3: the puzzles

Changed:

- A second page, `play.html`, with 18 levels in three chapters, as set out in `GAME.md`. The two pages link to each other.
- Handle reduction decides loose or tangled; a separate solver with Dynnikov coordinates checks every level against the Python oracle.
- The ribbon drawing gained options for the puzzles. Their defaults leave the first page as it was.
- Published with GitHub Pages from the repository root, so all paths are relative.

Choices:

- The next step is always drawn faintly, straight until a swap is chosen, so the ribbons reach the bells.
- The gap buttons sit in their own line below the bells, so neither covers the other.
- On a wide screen the bells and gaps stay under the ribbons; everything else is on the right.
- While a loose braid is pulled straight, two ribbons can pass each other away from where they crossed. The one that was on top when that pair crossed stays on top.

Open:

- The pull is an illustration. It does not play out the reduction step by step.
- A long tangle on a small phone is drawn very flat once solved, and can still need scrolling.
- The bells under the ribbons show the present order, while the faint next step ends in the next one.
- No newcomer has played it. No real phone, screen reader, Safari or Firefox has been tried, and nobody has listened to it.

### Review of the puzzle page

Fixed:

- A second tap on Ring after the winning change went straight to the next level. The button now reads Ring and does nothing until the replay and tug are over; a press during the replay only skips it.
- “Take one away” was missing on The plait.
- “Show next change” wrapped and squeezed the ribbons on a narrow phone. It reads “Next change”.
- “Linked”, “level” and “off by one” are explained on The plait and in How to play.
- The link to the puzzles wrapped to two lines on a narrow phone.
- The first chapter, which has no over or under, no longer tugs the ribbons or says they come apart.
- Keyboard focus was lost at a win and after “Go back there”.
- Taking a ribbon away on a solved level did not bring back the pulled view or the last line.
- A second open tab could overwrite progress.
- With every level solved the list still offered to carry on; it now closes the set.
- Sound is also woken by clicks, for browsers that need one.

Open:

- The points listed under v0.3 above. None of these fixes has been tried on a real phone or in Safari.
