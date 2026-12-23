// Ringing rhythm counted in "beats" (one beat = the gap between two bells), and a
// transport that maps a clock onto beats. Pure: the clock is passed in.

/**
 * Beat on which a row starts. Row 0 (opening rounds) is a backstroke; an extra beat
 * (the handstroke gap) precedes every handstroke row, which are rows 1, 3, 5...
 */
export const rowBeat = (row, stage) => row * stage + Math.ceil(row / 2);

export function strikeList(rows) {
  const stage = rows[0].length;
  return rows.flatMap((bells, row) =>
    bells.map((bell, place) => ({ beat: rowBeat(row, stage) + place, row, place, bell })),
  );
}

export class Transport {
  constructor(now, interval) {
    this.now = now;
    this.interval = interval;
    this.playing = false;
    this.anchorBeat = 0;
    this.anchorTime = 0;
  }

  beat() {
    return this.playing ? this.anchorBeat + (this.now() - this.anchorTime) / this.interval : this.anchorBeat;
  }

  timeOf(beat) {
    return this.anchorTime + (beat - this.anchorBeat) * this.interval;
  }

  seek(beat) {
    this.anchorBeat = beat;
    this.anchorTime = this.now();
  }

  play() {
    this.seek(this.beat());
    this.playing = true;
  }

  pause() {
    this.seek(this.beat());
    this.playing = false;
  }

  setInterval(interval) {
    this.seek(this.beat());
    this.interval = interval;
  }
}
