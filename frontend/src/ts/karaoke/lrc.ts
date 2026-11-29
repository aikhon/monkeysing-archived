export type Line = {
  /** start time, seconds */
  t: number;
  /** empty string = instrumental break */
  text: string;
};

const TIME_TAG = /\[(\d+):(\d+(?:[.:]\d+)?)\]/g;
const OFFSET_TAG = /^\s*\[offset:\s*([+-]?\d+)\s*\]/i;

/**
 * Parses LRC: several time tags per line, metadata tags ([ar:], [ti:], ...)
 * ignored, word-level tags <mm:ss.xx> stripped, [offset:±ms] respected.
 */
export function parseLRC(source: string): Line[] {
  const out: Line[] = [];
  let offset = 0;
  for (const raw of source.split(/\r?\n/)) {
    const offsetMatch = OFFSET_TAG.exec(raw);
    if (offsetMatch !== null) {
      offset = Number(offsetMatch[1]) / 1000;
      continue;
    }
    const tags = [...raw.matchAll(TIME_TAG)];
    if (tags.length === 0) continue;
    const text = raw
      .replace(/\[[^\]]*\]/g, "")
      .replace(/<[^>]*>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    for (const [, minutes = "0", seconds = "0"] of tags) {
      const t =
        Number(minutes) * 60 + parseFloat(seconds.replace(":", ".")) - offset;
      out.push({ t: Math.max(0, t), text });
    }
  }
  out.sort((a, b) => a.t - b.t);
  // collapse consecutive instrumental markers
  return out.filter(
    (line, i) => line.text !== "" || i === 0 || out[i - 1]?.text !== "",
  );
}

/** Fallback for unsynced lyrics: spread the lines evenly over the track. */
export function spreadPlain(text: string, duration: number): Line[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const start = duration * 0.06;
  const end = duration * 0.94;
  return lines.map((line, i) => ({
    t: start + ((end - start) * i) / lines.length,
    text: line,
  }));
}

export function looksLikeLRC(text: string): boolean {
  return /\[\d+:\d+(?:[.:]\d+)?\]/.test(text);
}
