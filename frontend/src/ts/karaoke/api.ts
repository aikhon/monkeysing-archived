// Client for the self-hosted karaoke-api (see karaoke-api/README.md).
// Its shapes live here, not in @monkeytype/contracts: it is a separate
// python service, not part of the monkeytype backend.
import { envConfig } from "virtual:env-config";

export type KaraokeTrack = {
  id: string;
  albumId: string | null;
  title: string;
  artists: string[];
  album: string | null;
  durationMs: number | null;
  cover: string | null;
  lyrics: boolean;
  syncedLyrics: boolean;
  explicit: boolean;
};

export type KaraokeHealth = {
  ok: boolean;
  yandex: boolean;
  plus: boolean | null;
};

export type KaraokeLyrics = {
  source: "yandex" | "lrclib";
  synced: boolean;
  lrc: string;
};

const BASE = envConfig.karaokeApiUrl;

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(BASE + path, init);
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { detail?: string };
      detail = body.detail ?? detail;
    } catch {
      // not json
    }
    throw new Error(detail);
  }
  return response;
}

export async function getKaraokeHealth(): Promise<KaraokeHealth> {
  const response = await request("/api/health");
  return (await response.json()) as KaraokeHealth;
}

export async function searchKaraokeTracks(
  query: string,
  signal?: AbortSignal,
): Promise<KaraokeTrack[]> {
  const response = await request(`/api/search?q=${encodeURIComponent(query)}`, {
    signal,
  });
  return ((await response.json()) as { tracks: KaraokeTrack[] }).tracks;
}

export async function getKaraokeLyrics(id: string): Promise<KaraokeLyrics> {
  const response = await request(`/api/track/${encodeURIComponent(id)}/lrc`);
  return (await response.json()) as KaraokeLyrics;
}

export async function getKaraokeAudio(
  id: string,
): Promise<{ data: ArrayBuffer; preview: boolean }> {
  const response = await request(`/api/track/${encodeURIComponent(id)}/audio`);
  return {
    data: await response.arrayBuffer(),
    preview: response.headers.get("X-Preview") === "1",
  };
}
