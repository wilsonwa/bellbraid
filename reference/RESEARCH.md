# Research notes (23 December 2026)

Tags: **[S]** sourced, **[C]** computed, **[M]** from memory, unverified. Many sites were unreachable, so **[S snippet]** means only a search-result summary was read, not the page.

## 1. Bell sound

Use frequencies relative to the strike note (= prime). Ratios are the tuning ideal; **levels and decays are a design starting point, not measurements** (no per-partial measured table found). Tune by ear.

```js
// freq = strikeHz * ratio; gain: peak, relative; tau: seconds for setTargetAtTime
export const PARTIALS = [
  { name: 'hum',           ratio: 0.5,    gain: 0.30, tau: 2.0  },
  { name: 'prime',         ratio: 1.0,    gain: 0.60, tau: 1.2  },
  { name: 'tierce',        ratio: 1.1892, gain: 0.50, tau: 1.0  }, // minor third
  { name: 'quint',         ratio: 1.4983, gain: 0.25, tau: 0.7  },
  { name: 'nominal',       ratio: 2.0,    gain: 1.00, tau: 0.6  },
  { name: 'superquint',    ratio: 2.9966, gain: 0.35, tau: 0.35 },
  { name: 'octaveNominal', ratio: 4.04,   gain: 0.20, tau: 0.2  },
];
```

- Hum, prime, tierce, nominal at -2400, -1200, -900, 0 cents from nominal, quint a fifth above prime. [S snippet: [Hibbert](https://www.hibberts.co.uk/basic-principles-of-bell-tuning/)]
- Superquint about 700 cents and octave nominal about 1220 cents above nominal (varies with bell thickness). [S snippet: [Hibbert, Westminster tenor](https://www.hibberts.co.uk/the-tuning-of-westminster-abbey-tenor/), [thesis](https://oro.open.ac.uk/44498/1/bill_hibbert_thesis.pdf)]
- Hum falls to about 60% amplitude in 1 s, giving tau ≈ 2 s. [S snippet: same thesis; C: -1/ln 0.6]
- Higher partials die faster. [S snippet: [arXiv 1803.08090](https://arxiv.org/pdf/1803.08090)]
- All other numbers: chosen by me [M]. A comparable open-source synth preset has the same shape ([campana `engine/synth.py`, "bronze"](https://github.com/bassimatte/campana), read directly) [S].
- Suggested: 2–5 ms attack; keep a master limiter, as tails overlap. [M]

## 2. Rhythm

- **Default: 0.30 s between bells**, about 2 s per row on six. A recorded 5040-change peal of 2 h 49 min is 2.0 s per row. [S search summary, likely from [Wikipedia, Peal](https://en.wikipedia.org/wiki/Peal); C] That figure may not be from six bells.
- **Handstroke gap:** one extra bell-interval before each handstroke row, so after every pair of rows: `123456 123456 _ 123456 123456 _`. [S snippet: [Wikipedia](https://en.wikipedia.org/wiki/Change_ringing), [ART](https://ringingteachers.org/resources/Method-Toolboxes/rounds-toolbox)]
- Opening rounds row = backstroke, first change = handstroke, so with rows numbered from 0 the gap precedes rows 1, 3, 5… (lead heads are backstrokes). [M]
- A handstroke+backstroke pair lasts (2n+1) intervals. [C]

## 3. Tuning

Diatonic major scale, tenor (highest number) = key note. [S snippet: [Wikipedia](https://en.wikipedia.org/wiki/Change_ringing)] A ring of n takes the first n scale degrees, treble highest. [M; for five this matches "2–6 of 6", S snippet: [Dove conventions](https://dove.cccbr.org.uk/help/conventions)] Real rings vary.

| Bells | Semitones above tenor, treble → tenor |
|---|---|
| 3 | 4, 2, 0 |
| 4 | 5, 4, 2, 0 |
| 5 | 7, 5, 4, 2, 0 |
| 6 | 9, 7, 5, 4, 2, 0 |

Suggested tenor strike note: F♯4, 370 Hz (a design choice, audible on small speakers). [M]

## 4. Method data

**No mismatches.** All eight match the CCCBR Methods Library in notation (expanded from its symmetric shorthand) and lead head. [C: script comparison against the [kneasle/cc-method-lib](https://github.com/kneasle/cc-method-lib) copy of the [library](https://methods.cccbr.org.uk/), commit 4c53aa6, September 2023; not checked against today's live library]

Naming: the library calls Plain Hunt on Three "Original Singles" and Plain Hunt on Four "Original Minimus" (stage names from [M]). "Plain Hunt" is what ringers say; keep it.

## 5. Prior art

The link is **not new**; do not claim it.

- [Change Ringing in the Browser: Plain Bob, Heard](https://artwaste.land/instruments/plain-changes/): sound plus a scrolling braid with one bell traceable. Closest work. [S snippet]
- [NRICH, "Ding Dong Bell"](https://nrich.maths.org/1320): braid diagrams of ringing. [S snippet]
- Isabella Whitworth, ringer and textile artist, [on the plaiting comparison](https://isabellawhitworth.com/2013/07/29/learning-the-ropes-learning-methods/), objecting that a true plait holds each step in place. [S snippet]
- [TNRiley/every-bell-once](https://github.com/TNRiley/every-bell-once): draws methods as interwoven paths. [S]
- Jeanette Johns (weaving) and Edward Bruce with Nick O'Neill (woven banners) made textile art from change ringing. [S snippet: [CLARK](https://centreclark.com/en/exhibition/change-ringing/), [Architecture Today](https://architecturetoday.co.uk/ringing-the-changes-nick-oneill-edward-bruce-st-marys-episcopal-cathedral/)]

Not found in a brief search: anything using a chosen over/under rule to test whether the braid comes apart, or the Borromean connection. Absence is not proof.

## 6. Borromean rings

The closure of σ₁σ₂⁻¹σ₁σ₂⁻¹σ₁σ₂⁻¹ is the Borromean rings. [S snippet: [arXiv 1104.5144](https://arxiv.org/pdf/1104.5144)] [MathWorld](https://mathworld.wolfram.com/BorromeanRings.html) (listed in search, not read) is a second reference; a summary of the older CRC entry shows the mirror word, the same link since the rings are amphichiral [M]. Woven Plain Hunt on Three gives exactly this word. [C: signs +,−,+,−,+,− at positions 1,2,1,2,1,2]

## 7. Words

- **Peal:** a performance of at least 5000 changes. [S snippet: [CCCBR Framework](https://framework.cccbr.org.uk/latest/fundamentals.html)]
- **Extent:** every possible row on that number of bells, each once. [S snippet: same]
- **Touch:** a piece of ringing shorter than a peal, usually made with calls. [M]
- **Lead:** one repeating block of a method; also a bell's turn in first place. [M]
- **Course:** leads rung until the starting row returns; the *plain course* has no calls. [M]
- **True:** no row is rung twice. [M]
- **Rounds:** bells ringing in order, highest to lowest. [M]
- The set of bells in a tower is a **ring**, not a "peal of bells". [M]

**Tagline:** change it. "Ring a peal" means thousands of changes; this page rings at most 120. Use **"Ring the changes, get a plait."**
