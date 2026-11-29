import type { Line } from "./lrc";

/** Normalize a lyric line into the string the player has to type. */
export function normalizeLyric(text: string, easy: boolean): string {
  let out = text
    .replace(/[’‘ʼ`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\s+/g, " ")
    .trim();
  if (easy) {
    out = out
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/[^\p{L}\p{N}\s']/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  return out;
}

export function normalizeKey(key: string, easy: boolean): string {
  if (/[’‘ʼ`´]/.test(key)) return "'";
  return easy ? key.toLowerCase().replace("ё", "е") : key;
}

export type KaraokeLine = {
  t: number;
  end: number;
  target: string;
  pos: number;
  errors: number;
  errAt: Set<number>;
  seen: boolean;
  closed: boolean;
};

export type KaraokeStats = {
  wpm: number;
  acc: number;
};

export type KaraokeSample = {
  /** seconds since the first lyric line */
  t: number;
  /** cumulative wpm at t */
  wpm: number;
  /** burst raw wpm during this second (correct + wrong keys) */
  raw: number;
  err: number;
  /** active line index */
  line: number;
};

export type KaraokeResult = KaraokeStats & {
  raw: number;
  consistency: number;
  correct: number;
  errors: number;
  scratches: number;
  missed: number;
  total: number;
  time: number;
  samples: KaraokeSample[];
  lineText: string[];
};

export type KeyResult = "ok" | "err" | "ignore";

/** monkeytype's consistency: kogasa of the coefficient of variation */
function consistency(values: number[]): number {
  if (values.length < 2) return 100;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean === 0) return 0;
  const sd = Math.sqrt(
    values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length,
  );
  const cov = sd / mean;
  return Math.round(100 * (1 - Math.tanh(cov + cov ** 3 / 3 + cov ** 5 / 5)));
}

/**
 * Typing engine, stop-on-letter: a wrong key doesn't advance the cursor.
 * The active line is the last line with t <= now. Untyped chars of a line
 * that went by count as `missed`.
 */
export class KaraokeEngine {
  readonly lines: KaraokeLine[];
  readonly startT: number;
  readonly samples: KaraokeSample[] = [];
  active = -1;
  correct = 0;
  errors = 0;
  scratches = 0;
  missed = 0;
  private secTyped = 0;
  private secErr = 0;

  constructor(lines: Line[], duration: number, easy: boolean) {
    this.lines = lines.map((line, i) => ({
      t: line.t,
      end: lines[i + 1]?.t ?? duration,
      target: normalizeLyric(line.text, easy),
      pos: 0,
      errors: 0,
      errAt: new Set(),
      seen: false,
      closed: false,
    }));
    this.startT = this.lines.find((line) => line.target !== "")?.t ?? 0;
  }

  get current(): KaraokeLine | undefined {
    return this.lines[this.active];
  }

  /** advances the active line by time; returns true if it changed */
  update(now: number): boolean {
    let i = this.active;
    while ((this.lines[i + 1]?.t ?? Infinity) <= now) i++;
    if (i === this.active) return false;
    for (let k = Math.max(0, this.active); k < i; k++) this.close(k);
    this.active = i;
    const line = this.lines[i];
    if (line !== undefined) line.seen = true;
    return true;
  }

  private close(index: number): void {
    const line = this.lines[index];
    if (line === undefined || line.closed) return;
    line.closed = true;
    line.seen = true;
    this.missed += line.target.length - line.pos;
  }

  key(key: string): KeyResult {
    const line = this.current;
    if (line === undefined || line.pos >= line.target.length) return "ignore";
    if (key === line.target[line.pos]) {
      line.pos++;
      this.correct++;
      this.secTyped++;
      return "ok";
    }
    // don't punish a stray space at the very start of a line
    if (key === " " && line.pos === 0) return "ignore";
    this.secTyped++;
    this.secErr++;
    this.errors++;
    line.errors++;
    line.errAt.add(line.pos);
    return "err";
  }

  stats(now: number): KaraokeStats {
    const minutes = Math.max(now - this.startT, 1) / 60;
    const typed = this.correct + this.errors;
    return {
      wpm: Math.max(0, Math.round(this.correct / 5 / minutes)),
      acc: typed > 0 ? Math.round((this.correct / typed) * 100) : 100,
    };
  }

  /** call every frame; records one sample per elapsed second */
  sample(now: number): void {
    const elapsed = now - this.startT;
    while (elapsed >= this.samples.length + 1) {
      this.push(this.samples.length + 1, 1);
    }
  }

  private push(t: number, span: number): void {
    this.samples.push({
      t,
      wpm: Math.round(this.correct / 5 / (t / 60)),
      raw: Math.round(this.secTyped / 5 / (span / 60)),
      err: this.secErr,
      line: this.active,
    });
    this.secTyped = 0;
    this.secErr = 0;
  }

  finish(now: number): KaraokeResult {
    if (this.active >= 0) this.close(this.active);
    const elapsed = now - this.startT;
    const last = this.samples.length;
    if (elapsed - last > 0.5) {
      this.push(Math.round(elapsed * 10) / 10, elapsed - last);
    }
    const seen = this.lines.filter((line) => line.seen && line.target !== "");
    const typed = this.correct + this.errors;
    const singing = this.samples
      .filter((sample) => (this.lines[sample.line]?.target ?? "") !== "")
      .map((sample) => sample.raw);
    return {
      ...this.stats(now),
      raw: Math.round(typed / 5 / (Math.max(elapsed, 1) / 60)),
      consistency: consistency(singing),
      correct: this.correct,
      errors: this.errors,
      scratches: this.scratches,
      missed: this.missed,
      total: seen.reduce((sum, line) => sum + line.target.length, 0),
      time: Math.max(0, elapsed),
      samples: this.samples,
      lineText: this.lines.map((line) => line.target),
    };
  }
}
