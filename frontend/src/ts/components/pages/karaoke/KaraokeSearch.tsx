import {
  createSignal,
  For,
  JSXElement,
  onCleanup,
  onMount,
  Show,
} from "solid-js";

import { type KaraokeTrack, searchKaraokeTracks } from "../../../karaoke/api";
import { formatSeconds } from "../../../karaoke/track";
import {
  getKaraokeHealth,
  getKaraokeQuery,
  getKaraokeResults,
  setKaraokeQuery,
  setKaraokeResults,
} from "../../../states/karaoke";
import {
  showErrorNotification,
  showNoticeNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Balloon } from "../../common/Balloon";
import { Button } from "../../common/Button";
import { Fa } from "../../common/Fa";

type Props = {
  onPick: (track: KaraokeTrack) => void;
  onDemo: () => void;
  onLocal: (audio: File, lrc: File) => void;
};

const AUDIO_FILE = /\.(mp3|ogg|oga|wav|flac|m4a|aac|opus|webm)$/i;
const LYRICS_FILE = /\.(lrc|txt)$/i;

export function KaraokeSearch(props: Props): JSXElement {
  const [isBusy, setBusy] = createSignal(false);
  const [getSelected, setSelected] = createSignal(0);
  const [isDragging, setDragging] = createSignal(false);
  const [getLocalAudio, setLocalAudio] = createSignal<File | null>(null);
  const [getLocalLrc, setLocalLrc] = createSignal<File | null>(null);
  let inputRef: HTMLInputElement | undefined;
  let fileInputRef: HTMLInputElement | undefined;
  let listRef: HTMLUListElement | undefined;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  let searchAbort: AbortController | undefined;
  let dragDepth = 0;

  const health = (): ReturnType<typeof getKaraokeHealth> => getKaraokeHealth();
  const isOnline = (): boolean => health()?.yandex === true;

  const sourceBalloon = (): string => {
    const h = health();
    if (h === undefined) return "checking karaoke-api...";
    if (h === null) return "karaoke-api is not running";
    if (!h.yandex) return "no YANDEX_MUSIC_TOKEN in karaoke-api/.env";
    return "connected";
  };

  const runSearch = async (): Promise<void> => {
    searchAbort?.abort();
    searchAbort = new AbortController();
    setBusy(true);
    try {
      const tracks = await searchKaraokeTracks(
        getKaraokeQuery().trim(),
        searchAbort.signal,
      );
      setKaraokeResults(tracks);
      setSelected(0);
      if (tracks.length === 0) showNoticeNotification("Nothing found");
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        showErrorNotification((error as Error).message);
      }
    } finally {
      setBusy(false);
    }
  };

  const onInput = (value: string): void => {
    setKaraokeQuery(value);
    clearTimeout(searchTimer);
    if (value.trim() === "") {
      searchAbort?.abort();
      setKaraokeResults([]);
      setBusy(false);
      return;
    }
    searchTimer = setTimeout(() => void runSearch(), 350);
  };

  const pick = (track: KaraokeTrack | undefined): void => {
    if (track === undefined) return;
    if (track.lyrics) props.onPick(track);
    else showNoticeNotification("This track has no lyrics");
  };

  const moveSelection = (delta: number): void => {
    setSelected((i) =>
      Math.max(0, Math.min(getKaraokeResults().length - 1, i + delta)),
    );
    listRef?.children[getSelected()]?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveSelection(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveSelection(-1);
    } else if (e.key === "Enter") {
      const track = getKaraokeResults()[getSelected()];
      if (track !== undefined) pick(track);
      else if (getKaraokeQuery().trim() !== "") void runSearch();
    }
  };

  const addFiles = (files: FileList | null | undefined): void => {
    if (files === null || files === undefined) return;
    for (const file of files) {
      if (LYRICS_FILE.test(file.name)) {
        setLocalLrc(file);
      } else if (file.type.startsWith("audio/") || AUDIO_FILE.test(file.name)) {
        setLocalAudio(file);
      }
    }
    const audio = getLocalAudio();
    const lrc = getLocalLrc();
    if (audio !== null && lrc !== null) props.onLocal(audio, lrc);
    else if (audio !== null) showNoticeNotification("Now add the .lrc file");
    else if (lrc !== null) showNoticeNotification("Now add the audio file");
  };

  // files can be dropped anywhere on the page
  const isFileDrag = (e: DragEvent): boolean =>
    e.dataTransfer?.types.includes("Files") === true;
  const onDragEnter = (e: DragEvent): void => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth++;
    setDragging(true);
  };
  const onDragOver = (e: DragEvent): void => {
    if (isFileDrag(e)) e.preventDefault();
  };
  const onDragLeave = (): void => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) setDragging(false);
  };
  const onDrop = (e: DragEvent): void => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth = 0;
    setDragging(false);
    addFiles(e.dataTransfer?.files);
  };

  onMount(() => {
    inputRef?.focus();
    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
  });
  onCleanup(() => {
    clearTimeout(searchTimer);
    searchAbort?.abort();
    window.removeEventListener("dragenter", onDragEnter);
    window.removeEventListener("dragover", onDragOver);
    window.removeEventListener("dragleave", onDragLeave);
    window.removeEventListener("drop", onDrop);
  });

  return (
    <div class="mx-auto flex w-full max-w-250 flex-col gap-4">
      <div class="flex justify-center gap-6">
        <Balloon
          text={sourceBalloon()}
          class={cn(
            "flex items-center gap-2 text-sub",
            (health() === null || health()?.yandex === false) && "text-error",
          )}
        >
          <Show when={health() !== null} fallback={<Fa icon="fa-music" />}>
            {/* hotlinked, not bundled: the logo is Yandex's trademark */}
            <img
              class={cn(
                "size-[1.25em] rounded-[0.3em] transition-[filter,opacity]",
                !isOnline() && "opacity-50 grayscale",
              )}
              src="https://music.yandex.ru/favicon.svg"
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => e.currentTarget.remove()}
            />
          </Show>
          yandex music
        </Balloon>
        <Show when={health()?.plus !== null && health()?.plus !== undefined}>
          <Balloon
            text={
              health()?.plus === true
                ? "full tracks"
                : "without Yandex Plus only 30s previews are available"
            }
            class="flex items-center gap-2 text-sub"
          >
            <Fa icon="fa-crown" />
            {health()?.plus === true ? "plus" : "30s previews"}
          </Balloon>
        </Show>
      </div>

      <div
        class={cn(
          "relative flex items-center gap-3 overflow-hidden rounded bg-sub-alt px-4 text-xl text-sub transition-[opacity,color] focus-within:text-text",
          !isOnline() && "opacity-50",
        )}
      >
        <Fa icon="fa-search" fixedWidth />
        <input
          ref={(el) => (inputRef = el)}
          class="min-w-0 flex-1 bg-transparent py-3.5 text-text caret-caret outline-none placeholder:text-sub"
          placeholder={
            isOnline()
              ? "search a track or an artist"
              : health() === undefined
                ? "checking karaoke-api..."
                : "search unavailable"
          }
          value={getKaraokeQuery()}
          disabled={!isOnline()}
          onInput={(e) => onInput(e.currentTarget.value)}
          onKeyDown={onKeyDown}
          autocomplete="off"
        />
        <div
          class={cn(
            "absolute inset-x-0 bottom-0 h-0.5 overflow-hidden opacity-0 transition-opacity",
            isBusy() && "opacity-100",
          )}
        >
          <div class="h-full w-full animate-[loader_1s_linear_infinite] bg-main"></div>
        </div>
      </div>

      <Show
        when={getKaraokeResults().length > 0}
        fallback={
          <div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <Button
              variant="text"
              fa={{ icon: "fa-play", fixedWidth: true }}
              text="demo"
              balloon={{
                text: "twinkle twinkle little star, synthesized in the browser",
              }}
              onClick={() => props.onDemo()}
            />
            <Button
              variant="text"
              fa={{ icon: "fa-upload", fixedWidth: true }}
              text="your files"
              balloon={{ text: "or drop an audio file and an .lrc anywhere" }}
              onClick={() => fileInputRef?.click()}
            />
            <Show when={getLocalAudio() !== null || getLocalLrc() !== null}>
              <span class="text-xs text-main">
                {getLocalAudio()?.name ?? "..."} +{" "}
                {getLocalLrc()?.name ?? "..."}
              </span>
            </Show>
            <input
              ref={(el) => (fileInputRef = el)}
              type="file"
              multiple
              accept="audio/*,.lrc,.txt"
              hidden
              onChange={(e) => addFiles(e.currentTarget.files)}
            />
          </div>
        }
      >
        <ul
          ref={(el) => (listRef = el)}
          class="flex max-h-[50vh] flex-col gap-0.5 overflow-y-auto"
        >
          <For each={getKaraokeResults()}>
            {(track, i) => (
              <li
                class={cn(
                  "group grid animate-[fadeIn_0.25s_ease_both] cursor-pointer grid-cols-[2.6rem_1fr_auto] items-center gap-4 rounded px-3 py-2 transition-colors",
                  i() === getSelected() && "bg-sub-alt",
                  !track.lyrics && "cursor-not-allowed opacity-40",
                )}
                style={{ "animation-delay": `${Math.min(i(), 12) * 18}ms` }}
                onMouseMove={() => setSelected(i())}
                onClick={() => pick(track)}
              >
                <div
                  class={cn(
                    "relative grid size-[2.6rem] place-items-center overflow-hidden rounded-half bg-sub-alt bg-cover bg-center",
                    i() === getSelected() && "bg-bg",
                  )}
                  style={{
                    "background-image":
                      track.cover !== null
                        ? `url(${track.cover.replace("400x400", "100x100")})`
                        : undefined,
                  }}
                >
                  <div
                    class={cn(
                      "absolute inset-0 grid scale-75 place-items-center bg-bg/60 text-main opacity-0 transition-[opacity,transform]",
                      i() === getSelected() &&
                        track.lyrics &&
                        "scale-100 opacity-100",
                    )}
                  >
                    <Fa icon="fa-play" />
                  </div>
                </div>
                <div class="min-w-0">
                  <div
                    class={cn(
                      "truncate text-text transition-colors",
                      i() === getSelected() && "text-main",
                    )}
                  >
                    {track.title}
                    <Show when={track.explicit}>
                      <span class="ml-2 rounded-half bg-sub px-1 align-[0.15em] text-[0.6rem] text-bg">
                        e
                      </span>
                    </Show>
                  </div>
                  <div class="truncate text-xs text-sub">
                    {track.artists.join(", ")}
                    {track.album !== null ? ` · ${track.album}` : ""}
                  </div>
                </div>
                <div class="flex items-center gap-3 text-xs">
                  <span
                    class={cn(
                      "rounded-half bg-sub-alt px-2 py-0.5 text-sub",
                      i() === getSelected() && "bg-bg",
                      track.syncedLyrics && "text-main",
                    )}
                  >
                    {track.syncedLyrics
                      ? "lrc"
                      : track.lyrics
                        ? "text"
                        : "no lyrics"}
                  </span>
                  <span class="min-w-10 text-right text-sub tabular-nums">
                    {track.durationMs !== null
                      ? formatSeconds(track.durationMs / 1000)
                      : ""}
                  </span>
                </div>
              </li>
            )}
          </For>
        </ul>
        <div class="text-center text-xs text-sub">↑ ↓ select · enter play</div>
      </Show>

      <Show when={health() === null}>
        <div class="text-center text-xs text-sub">
          start it:{" "}
          <code>cd karaoke-api && uvicorn app.main:app --port 8000</code>
        </div>
      </Show>

      <Show when={isDragging()}>
        <div class="pointer-events-none fixed inset-4 z-50 flex animate-[fadeIn_0.15s_ease] flex-col items-center justify-center gap-4 rounded-double border-4 border-dashed border-main bg-bg/85 text-2xl text-main">
          <Fa icon="fa-upload" size={2} />
          drop the audio and the .lrc
        </div>
      </Show>
    </div>
  );
}
