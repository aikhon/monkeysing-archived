import {
  createSignal,
  JSXElement,
  Match,
  onCleanup,
  onMount,
  Switch,
} from "solid-js";

import type { KaraokeResult as Result } from "../../../karaoke/engine";

import { createEffectOn } from "../../../hooks/effects";
import {
  getKaraokeAudio,
  getKaraokeHealth as fetchKaraokeHealth,
  getKaraokeLyrics,
  type KaraokeTrack,
} from "../../../karaoke/api";
import { KaraokeDeck } from "../../../karaoke/deck";
import { makeKaraokeDemo } from "../../../karaoke/demo";
import { looksLikeLRC } from "../../../karaoke/lrc";
import {
  type KaraokeLoadedTrack,
  prepareKaraokeTrack,
} from "../../../karaoke/track";
import {
  getKaraokeRestartRequest,
  karaokeSettings,
  setKaraokeHealth,
} from "../../../states/karaoke";
import {
  showErrorNotification,
  showNoticeNotification,
} from "../../../states/notifications";
import { setFocusMode } from "../../../states/test";
import { cn } from "../../../utils/cn";
import { KaraokeConfig } from "./KaraokeConfig";
import { KaraokeGame } from "./KaraokeGame";
import { KaraokeResult } from "./KaraokeResult";
import { KaraokeSearch } from "./KaraokeSearch";
import { Vinyl } from "./Vinyl";

type Screen =
  | { name: "search" }
  | { name: "loading"; label: string }
  | { name: "game"; track: KaraokeLoadedTrack; run: number }
  | { name: "result"; track: KaraokeLoadedTrack; result: Result };

/** same as the page fade */
const FADE_MS = 125;

// one AudioContext for the whole session, created on the first visit
let deckInstance: KaraokeDeck | undefined;
function getDeck(): KaraokeDeck {
  deckInstance ??= new KaraokeDeck();
  return deckInstance;
}

/**
 * Karaoke typing: lyric lines appear in time with the song, a typo scratches
 * the record. Tracks come from the self-hosted karaoke-api (Yandex Music,
 * LRCLIB), local files or the built-in demo.
 */
export function KaraokePage(): JSXElement {
  const deck = getDeck();
  const [getScreen, setScreen] = createSignal<Screen>({ name: "search" });
  const [isFading, setFading] = createSignal(false);
  let navigationToken = 0;
  let fadeTimer: ReturnType<typeof setTimeout> | undefined;

  const mode = (): string => (karaokeSettings.easy ? "easy" : "strict");

  /** fades the current screen out, swaps, fades in */
  const go = (next: Screen): void => {
    const token = ++navigationToken;
    setFocusMode(false);
    setFading(true);
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
      if (token !== navigationToken) return;
      setScreen(next);
      requestAnimationFrame(() => {
        if (token === navigationToken) setFading(false);
      });
    }, FADE_MS);
  };

  const load = async (
    label: string,
    fetchTrack: () => Promise<KaraokeLoadedTrack>,
  ): Promise<void> => {
    go({ name: "loading", label });
    try {
      const track = await fetchTrack();
      deck.load(track.buffer);
      if (track.preview) {
        showNoticeNotification(
          "Only a 30 second preview is available (no Yandex Plus)",
        );
      }
      if (!track.synced) {
        showNoticeNotification(
          "No synced lyrics: lines are spread evenly over the track",
        );
      }
      go({ name: "game", track, run: Date.now() });
    } catch (error) {
      showErrorNotification((error as Error).message);
      go({ name: "search" });
    }
  };

  const pickRemote = (track: KaraokeTrack): void =>
    void load(`${track.artists.join(", ")} - ${track.title}`, async () => {
      const [lyrics, audio] = await Promise.all([
        getKaraokeLyrics(track.id),
        getKaraokeAudio(track.id),
      ]);
      return prepareKaraokeTrack({
        meta: {
          title: track.title,
          artists: track.artists.join(", "),
          cover: track.cover,
          source: lyrics.source,
        },
        lyrics: lyrics.lrc,
        synced: lyrics.synced,
        buffer: await deck.decode(audio.data),
        preview: audio.preview,
      });
    });

  const pickDemo = (): void =>
    void load("twinkle twinkle little star", async () => {
      const { buffer, lrc } = await makeKaraokeDemo();
      return prepareKaraokeTrack({
        meta: {
          title: "Twinkle, Twinkle, Little Star",
          artists: "demo · public domain",
          cover: null,
          source: "demo",
        },
        lyrics: lrc,
        synced: true,
        buffer,
        preview: false,
      });
    });

  const pickLocal = (audio: File, lrcFile: File): void =>
    void load(audio.name, async () => {
      const [data, text] = await Promise.all([
        audio.arrayBuffer(),
        lrcFile.text(),
      ]);
      const title = /^\[ti:(.*)\]/im.exec(text)?.[1]?.trim();
      const artist = /^\[ar:(.*)\]/im.exec(text)?.[1]?.trim();
      return prepareKaraokeTrack({
        meta: {
          title:
            title !== undefined && title !== ""
              ? title
              : audio.name.replace(/\.[^.]+$/, ""),
          artists:
            artist !== undefined && artist !== "" ? artist : "local file",
          cover: null,
          source: "local",
        },
        lyrics: text,
        synced: looksLikeLRC(text),
        buffer: await deck.decode(data),
        preview: false,
      });
    });

  const restart = (): void => {
    const screen = getScreen();
    if (screen.name !== "game" && screen.name !== "result") return;
    deck.stop();
    deck.load(screen.track.buffer);
    go({ name: "game", track: screen.track, run: Date.now() });
  };

  const exit = (): void => {
    deck.stop();
    go({ name: "search" });
  };

  // the quick restart hotkey (states/hotkeys) while this page is open
  createEffectOn(getKaraokeRestartRequest, restart, { defer: true });
  createEffectOn(
    () => karaokeSettings.musicVolume,
    (volume) => deck.setVolume(volume),
  );

  onMount(() => {
    setKaraokeHealth(undefined);
    fetchKaraokeHealth().then(setKaraokeHealth, () => setKaraokeHealth(null));
  });
  onCleanup(() => {
    clearTimeout(fadeTimer);
    deck.stop();
  });

  const screenOf = <N extends Screen["name"]>(
    name: N,
  ): Extract<Screen, { name: N }> | false => {
    const screen = getScreen();
    return screen.name === name
      ? (screen as Extract<Screen, { name: N }>)
      : false;
  };

  return (
    <div
      class={cn(
        "flex min-h-[calc(100vh-18rem)] flex-col pt-2 transition-opacity duration-125",
        isFading() && "opacity-0",
      )}
    >
      <Switch>
        <Match when={screenOf("search")}>
          <KaraokeConfig />
          <div class="my-auto pb-[6vh]">
            <KaraokeSearch
              onPick={pickRemote}
              onDemo={pickDemo}
              onLocal={pickLocal}
            />
          </div>
        </Match>
        <Match when={screenOf("loading")}>
          {(screen) => (
            <div class="my-auto flex flex-col items-center gap-4 text-center">
              <Vinyl idle class="mb-2 size-32" />
              <div class="h-1 w-48 overflow-hidden rounded-full bg-sub-alt">
                <div class="h-full w-full animate-[loader_1s_linear_infinite] bg-main"></div>
              </div>
              <div class="text-sub">{screen().label}</div>
            </div>
          )}
        </Match>
        <Match when={screenOf("game")} keyed>
          {(screen) => (
            <KaraokeGame
              deck={deck}
              track={screen.track}
              onFinish={(result) =>
                go({ name: "result", track: screen.track, result })
              }
              onRestart={restart}
              onExit={exit}
            />
          )}
        </Match>
        <Match when={screenOf("result")} keyed>
          {(screen) => (
            <KaraokeResult
              track={screen.track}
              result={screen.result}
              mode={mode()}
              onRestart={restart}
              onExit={exit}
            />
          )}
        </Match>
      </Switch>
    </div>
  );
}
