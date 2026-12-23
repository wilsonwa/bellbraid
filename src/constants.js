// Sound, rhythm and tuning. Ratios follow bell-tuning practice; levels and decays
// are a design starting point, not measurements of a real bell.
export const PARTIALS = [
  { name: 'hum', ratio: 0.5, gain: 0.30, tau: 2.0 },
  { name: 'prime', ratio: 1.0, gain: 0.60, tau: 1.2 },
  { name: 'tierce', ratio: 1.1892, gain: 0.50, tau: 1.0 }, // minor third
  { name: 'quint', ratio: 1.4983, gain: 0.25, tau: 0.7 },
  { name: 'nominal', ratio: 2.0, gain: 1.00, tau: 0.6 },
  { name: 'superquint', ratio: 2.9966, gain: 0.35, tau: 0.35 },
  { name: 'octaveNominal', ratio: 4.04, gain: 0.20, tau: 0.2 },
];
export const ATTACK_SECONDS = 0.003;
export const BELL_SECONDS = 5;

/** Seconds between one bell and the next at normal speed. */
export const BELL_INTERVAL = 0.30;

export const TENOR_HZ = 370; // F sharp 4: the lowest bell, the key note
/** Semitones above the tenor, listed treble (bell 1) to tenor. */
export const SCALE = {
  3: [4, 2, 0],
  4: [5, 4, 2, 0],
  5: [7, 5, 4, 2, 0],
  6: [9, 7, 5, 4, 2, 0],
};
export const strikeHz = (bell, stage) => TENOR_HZ * 2 ** (SCALE[stage][bell - 1] / 12);
