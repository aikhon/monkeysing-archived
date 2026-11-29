import { type Line, parseLRC, spreadPlain } from "./lrc";

export type KaraokeTrackMeta = {
  title: string;
  artists: string;
  cover: string | null;
  /** where the lyrics came from: yandex, lrclib, local, demo */
  source: string;
};

/** A track ready to play: decoded audio plus timed lyric lines. */
export type KaraokeLoadedTrack = {
  meta: KaraokeTrackMeta;
  lines: Line[];
  buffer: AudioBuffer;
  /** only a ~30s preview is available (no Yandex Plus) */
  preview: boolean;
  /** false: plain lyrics spread evenly over the track */
  synced: boolean;
};

export function prepareKaraokeTrack(options: {
  meta: KaraokeTrackMeta;
  lyrics: string;
  synced: boolean;
  buffer: AudioBuffer;
  preview: boolean;
}): KaraokeLoadedTrack {
  const lines = options.synced
    ? parseLRC(options.lyrics)
    : spreadPlain(options.lyrics, options.buffer.duration);
  if (!lines.some((line) => line.text !== "")) {
    throw new Error("the lyrics have no lines");
  }
  return {
    meta: options.meta,
    lines,
    buffer: options.buffer,
    preview: options.preview,
    synced: options.synced,
  };
}

export const formatSeconds = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
