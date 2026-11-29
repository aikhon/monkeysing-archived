import { createRoot, createSignal } from "solid-js";
import { z } from "zod";

import { useLocalStorageStore } from "../hooks/useLocalStorageStore";
import type { KaraokeHealth, KaraokeTrack } from "../karaoke/api";

// karaoke-only settings: kept in local storage, not in the synced account
// config (the karaoke page is a fork feature, the backend doesn't know it)
export const KaraokeSettingsSchema = z.object({
  /** no case and punctuation, ё = е, typographic apostrophes as ' */
  easy: z.boolean(),
  musicVolume: z.number().min(0).max(1),
  scratchVolume: z.number().min(0).max(2),
  /** positive = lyrics appear later */
  offsetMs: z.number().int().min(-10000).max(10000),
});
export type KaraokeSettings = z.infer<typeof KaraokeSettingsSchema>;

export const [karaokeSettings, setKaraokeSettings] = createRoot(() =>
  useLocalStorageStore({
    key: "karaokeSettings",
    schema: KaraokeSettingsSchema,
    fallback: { easy: true, musicVolume: 0.8, scratchVolume: 0.9, offsetMs: 0 },
  }),
);

// the search survives leaving the page
export const [getKaraokeQuery, setKaraokeQuery] = createSignal("");
export const [getKaraokeResults, setKaraokeResults] = createSignal<
  KaraokeTrack[]
>([]);

/** undefined while checking, null when karaoke-api is unreachable */
export const [getKaraokeHealth, setKaraokeHealth] = createSignal<
  KaraokeHealth | null | undefined
>(undefined);

// bumped by the quick restart hotkey while the karaoke page is open
const [getKaraokeRestartRequest, setKaraokeRestartRequest] = createSignal(0);
export { getKaraokeRestartRequest };

export function requestKaraokeRestart(): void {
  setKaraokeRestartRequest((count) => count + 1);
}
