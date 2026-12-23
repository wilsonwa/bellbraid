# Brief 1: research

**Goal:** make sure Bellbraid is accurate and respectful of a living craft, and sounds like bells.

Read `/home/user/bellbraid/DESIGN.md`. Write `/home/user/bellbraid/reference/RESEARCH.md`, at most about 900 words, each answer first, then its source. Change nothing else.

Most websites are blocked here; package registries and GitHub are reachable, and web search may work. Mark every statement as *sourced* (with link), *computed* (say how) or *from memory, unverified*. Don't spend time fighting blocked hosts.

Questions, most important first:

1. **Bell sound.** Partial ratios (hum, prime, tierce, quint, nominal and a few above) for a true-harmonic English church bell, with relative levels and decay times suitable for additive synthesis. Give one table a developer can paste into code.
2. **Rhythm.** Typical time per row on six bells, and the "handstroke gap": where exactly the pause goes and how long it is.
3. **Tuning.** Which scale notes 3, 4, 5 and 6 bells are normally tuned to, tenor as key note.
4. **Method data.** Check the eight methods in `reference/vectors.json` against a published source: name, notation, lead head. Report any mismatch prominently.
5. **Prior art.** Has anyone already linked change ringing to braids, in papers, art or software? Name them so the README can credit them. Do not claim novelty if you find some.
6. **Borromean rings.** A citable source that they are the closure of the three-strand braid (σ₁σ₂⁻¹)³.
7. **Words.** Ringing terms a newcomer page is likely to misuse (peal, extent, course, lead, touch, true, rounds). One correct plain sentence each. DESIGN.md's tagline says "Ring a peal": say whether that is wrong enough to change, and suggest an alternative.

**Done when** each question has an answer or an explicit "not found", and the sound table is complete. Report back: mismatches, prior art, and anything that should change the design.
