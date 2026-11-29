import {
  createSignal,
  For,
  Index,
  JSXElement,
  onCleanup,
  onMount,
  Show,
  untrack,
} from "solid-js";

import type { KaraokeDeck } from "../../../karaoke/deck";

import { getConfig } from "../../../config/store";
import { createEffectOn } from "../../../hooks/effects";
import {
  type KaraokeLine,
  type KaraokeResult,
  type KaraokeStats,
  KaraokeEngine,
  normalizeKey,
} from "../../../karaoke/engine";
import { formatSeconds, type KaraokeLoadedTrack } from "../../../karaoke/track";
import { karaokeSettings } from "../../../states/karaoke";
import { isAnyModalOpen } from "../../../states/modals";
import { isFocusMode, setFocusMode } from "../../../states/test";
import { cn } from "../../../utils/cn";
import { Button } from "../../common/Button";
import { Fa } from "../../common/Fa";
import { liveStatsTextColor } from "../test/live-stats/styles";
import { KaraokeConfig } from "./KaraokeConfig";
import { Vinyl } from "./Vinyl";

type Props = {
  deck: KaraokeDeck;
  track: KaraokeLoadedTrack;
  onFinish: (result: KaraokeResult) => void;
  onRestart: () => void;
  onExit: () => void;
};

type Phase = "ready" | "playing" | "paused";

// same speeds as the test caret (caret.ts)
const SMOOTH_CARET_MS = { off: 0, slow: 150, medium: 100, fast: 85 } as const;

export function KaraokeGame(props: Props): JSXElement {
  // one game per mount: the page remounts it (keyed) for every run
  const deck = untrack(() => props.deck);
  const engine = untrack(
    () =>
      new KaraokeEngine(
        props.track.lines,
        props.track.buffer.duration,
        karaokeSettings.easy,
      ),
  );

  // the engine mutates plain objects: bump `revision` to re-read them
  const [revision, setRevision] = createSignal(0);
  const bump = (): void => void setRevision((r) => r + 1);
  const [getActive, setActive] = createSignal(-1);
  const [getPhase, setPhase] = createSignal<Phase>("ready");
  const [getLive, setLive] = createSignal<KaraokeStats>({ wpm: 0, acc: 100 });
  const [getClock, setClock] = createSignal(0);
  const [isTyping, setTyping] = createSignal(false);

  let discRef: SVGGElement | undefined;
  let ringRef: SVGCircleElement | undefined;
  let linesRef: HTMLDivElement | undefined;
  let caretRef: HTMLDivElement | undefined;
  let progressRef: HTMLDivElement | undefined;
  let lineBarRef: HTMLDivElement | undefined;
  let restartWrapRef: HTMLDivElement | undefined;
  let frame = 0;
  let lastFrameTs = performance.now();
  let liveAt = 0;
  let angle = 0;
  let velocity = 0;
  let kickAt = -1e9;
  let typingTimer: ReturnType<typeof setTimeout> | undefined;
  let finished = false;

  const lyricNow = (): number => deck.time() - karaokeSettings.offsetMs / 1000;
  const restartButton = (): HTMLButtonElement | null =>
    restartWrapRef?.querySelector("button") ?? null;

  const showTimer = (): boolean => getConfig.timerStyle !== "off";
  const showSpeed = (): boolean => getConfig.liveSpeedStyle !== "off";
  const showAcc = (): boolean => getConfig.liveAccStyle !== "off";

  const tick = (ts: number): void => {
    const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
    lastFrameTs = ts;

    if (getPhase() === "playing") {
      const now = lyricNow();
      if (engine.update(now)) {
        setActive(engine.active);
        bump();
      }
      engine.sample(now);
      const line = engine.current;
      const left =
        line !== undefined && line.pos < line.target.length
          ? 1 - (now - line.t) / Math.max(0.1, line.end - line.t)
          : 0;
      if (lineBarRef !== undefined) {
        lineBarRef.style.transform = `scaleX(${Math.max(0, Math.min(1, left))})`;
      }
      const progress = deck.time() / deck.duration;
      if (progressRef !== undefined) {
        progressRef.style.transform = `scaleX(${progress})`;
      }
      if (ringRef !== undefined) {
        ringRef.style.strokeDashoffset = String(1 - progress);
      }
      if (ts - liveAt > 250) {
        liveAt = ts;
        setLive(engine.stats(now));
        setClock(deck.time());
      }
      if (deck.time() >= deck.duration - 0.03) {
        finish();
        return;
      }
    }

    // vinyl physics: steady 200°/s, yanked back on a scratch
    const since = (ts - kickAt) / 1000;
    if (since < 0.16) {
      velocity = -760;
    } else if (since < 0.3) {
      velocity = 520;
    } else {
      const target = getPhase() === "playing" ? 200 : 0;
      velocity += (target - velocity) * Math.min(1, dt * 5);
    }
    angle = (angle + velocity * dt) % 360;
    discRef?.setAttribute("transform", `rotate(${angle} 100 100)`);

    frame = requestAnimationFrame(tick);
  };

  const start = async (): Promise<void> => {
    if (isAnyModalOpen()) return;
    deck.setVolume(karaokeSettings.musicVolume);
    await deck.play();
    lastFrameTs = performance.now();
    setPhase("playing");
  };

  const pause = (): void => {
    if (getPhase() !== "playing") return;
    deck.pause();
    setPhase("paused");
    setFocusMode(false);
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const now = lyricNow();
    deck.stop();
    setFocusMode(false);
    props.onFinish(engine.finish(now));
  };

  const onMistake = (): void => {
    if (deck.scratch(karaokeSettings.scratchVolume)) {
      engine.scratches++;
      kickAt = performance.now();
    }
    const lineEl = linesRef?.children[engine.active];
    lineEl?.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-4px)" },
        { transform: "translateX(3px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 160, easing: "ease-out" },
    );
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    // global hotkeys (quick restart, commandline) stop propagation before this
    if (e.key === "Tab") {
      e.preventDefault();
      // like the test page: with quick restart off, tab reaches the restart button
      const button = restartButton();
      if (document.activeElement === button) button?.blur();
      else button?.focus();
      return;
    }
    if (document.activeElement === restartButton() && e.key === "Enter") {
      return; // the button handles it
    }
    if (e.metaKey || (e.ctrlKey && !e.altKey)) return; // keep AltGr layouts working
    if (e.key.length !== 1 && e.key !== "Enter") return;
    // a focused button must not eat the space
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (getPhase() !== "playing") {
      e.preventDefault();
      void start();
      return;
    }
    if (e.key.length !== 1) return;
    e.preventDefault();
    setFocusMode(true);
    setTyping(true);
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => setTyping(false), 600);
    const result = engine.key(normalizeKey(e.key, karaokeSettings.easy));
    if (result === "ignore") return;
    bump();
    if (result === "err") onMistake();
  };

  const onWindowBlur = (): void => pause();

  /** scrolls the active line into place and moves the caret onto its letter */
  const layout = (): void => {
    const active = getActive();
    const lineEl = linesRef?.children[Math.max(0, active)];
    if (!(lineEl instanceof HTMLElement) || linesRef === undefined) return;
    linesRef.style.transform = `translateY(${-lineEl.offsetTop}px)`;
    const line = engine.lines[active];
    if (caretRef === undefined) return;
    if (line === undefined || line.target === "") {
      caretRef.style.opacity = "0";
      return;
    }
    const letters = lineEl.querySelectorAll<HTMLElement>("[data-letter]");
    const letter = letters[Math.min(line.pos, letters.length - 1)];
    if (letter === undefined) return;
    const x =
      letter.offsetLeft + (line.pos >= letters.length ? letter.offsetWidth : 0);
    const y = lineEl.offsetTop + letter.offsetTop + letter.offsetHeight * 0.05;
    caretRef.style.opacity = "1";
    caretRef.style.height = `${letter.offsetHeight * 0.9}px`;
    caretRef.style.transform = `translate(${x}px, ${y}px)`;
  };

  createEffectOn([revision, getActive], layout);
  createEffectOn(
    () => getConfig.fontSize,
    () => requestAnimationFrame(layout),
    { defer: true },
  );
  // the commandline (esc) or any other modal pauses the track
  createEffectOn(isAnyModalOpen, (open) => {
    if (open) pause();
  });

  onMount(() => {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("resize", layout);
    frame = requestAnimationFrame(tick);
  });
  onCleanup(() => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("blur", onWindowBlur);
    window.removeEventListener("resize", layout);
    cancelAnimationFrame(frame);
    clearTimeout(typingTimer);
    setFocusMode(false);
    deck.stop();
  });

  const letterClass = (line: KaraokeLine, i: number, j: number): string => {
    revision();
    const active = getActive();
    if (j < line.pos) {
      return line.errAt.has(j)
        ? "text-text underline decoration-error-extra decoration-[0.08em] underline-offset-[0.2em]"
        : "text-text";
    }
    if (i === active && j === line.pos && line.errAt.has(j)) {
      return "text-error";
    }
    if (i < active) return "text-error-extra";
    return "";
  };
  const isLineDone = (line: KaraokeLine): boolean => {
    revision();
    return line.target !== "" && line.pos >= line.target.length;
  };

  return (
    <div class="flex flex-col">
      <KaraokeConfig
        hidden={getPhase() === "playing"}
        onModeChange={props.onRestart}
      />

      <div class="my-auto flex flex-col gap-4 pb-[4vh]">
        {/* in focus mode the meta collapses and the record glides to the center */}
        <div class="flex h-16 items-center justify-center">
          <Vinyl
            cover={props.track.meta.cover}
            discRef={(el) => (discRef = el)}
            ringRef={(el) => (ringRef = el)}
            playing={getPhase() === "playing"}
            class={cn(
              "size-15 transition-transform duration-500 ease-out",
              isFocusMode() && "scale-130",
            )}
          />
          <div
            class={cn(
              "ml-6 flex max-w-[min(70vw,60rem)] items-baseline gap-4 overflow-hidden whitespace-nowrap",
              "transition-[max-width,margin,opacity] duration-500 ease-out",
              isFocusMode() && "pointer-events-none ml-0 max-w-0 opacity-0",
            )}
          >
            <span class="text-text">{props.track.meta.title}</span>
            <span class="text-sub">{props.track.meta.artists}</span>
            <span class="flex gap-2 text-xs">
              <span class="rounded-half bg-sub-alt px-2 py-0.5 text-sub">
                {props.track.meta.source}
              </span>
              <Show when={props.track.preview}>
                <span class="rounded-half bg-sub-alt px-2 py-0.5 text-error">
                  30s preview
                </span>
              </Show>
              <Show when={!props.track.synced}>
                <span class="rounded-half bg-sub-alt px-2 py-0.5 text-error">
                  approximate timings
                </span>
              </Show>
            </span>
          </div>
        </div>

        <div
          class="relative"
          style={{ "font-size": `${getConfig.fontSize}rem` }}
        >
          <div
            class={cn(
              "flex h-[1.5em] gap-[1em] leading-[1.5em] tabular-nums transition-opacity",
              liveStatsTextColor(),
            )}
            style={{
              opacity: getPhase() === "ready" ? 0 : getConfig.timerOpacity,
            }}
          >
            <Show when={showTimer()}>
              <span>{formatSeconds(getClock())}</span>
            </Show>
            <Show when={showSpeed()}>
              <span>{getLive().wpm}</span>
            </Show>
            <Show when={showAcc()}>
              <span>{getLive().acc}%</span>
            </Show>
            <span class="flex items-center gap-[0.25em]">
              <Fa icon="fa-compact-disc" size={0.7} />
              {(revision(), engine.scratches)}
            </span>
          </div>

          <div
            class={cn(
              "relative h-[6.6em] overflow-hidden transition-[filter,opacity] duration-250",
              "[mask-image:linear-gradient(to_bottom,transparent_0,black_12%,black_78%,transparent_100%)]",
              getPhase() !== "playing" && "opacity-25 blur-[4px]",
            )}
          >
            <div
              ref={(el) => (linesRef = el)}
              class="relative top-[1.3em] transition-transform duration-400 ease-out"
            >
              <For each={engine.lines}>
                {(line, i) => (
                  <div
                    class={cn(
                      "relative pt-[0.05em] pb-[0.25em] leading-normal break-words whitespace-pre-wrap text-sub transition-opacity duration-350",
                      i() === getActive()
                        ? "opacity-100"
                        : i() === getActive() + 1 ||
                            (getActive() < 0 && i() === 0)
                          ? "opacity-60"
                          : i() < getActive()
                            ? "opacity-20"
                            : "opacity-35",
                      isLineDone(line) && "text-main",
                      line.target === "" &&
                        "py-[0.6em] text-[0.6em] tracking-[0.4em]",
                    )}
                  >
                    <Show
                      when={line.target !== ""}
                      fallback={<span>♪ ♪ ♪</span>}
                    >
                      <span>
                        <Index each={Array.from(line.target)}>
                          {(char, j) => (
                            <span
                              data-letter
                              class={cn(
                                letterClass(line, i(), j),
                                isLineDone(line) && "text-main",
                              )}
                            >
                              {char()}
                            </span>
                          )}
                        </Index>
                      </span>
                    </Show>
                    <Show when={i() === getActive() && line.target !== ""}>
                      <div class="absolute inset-x-0 bottom-[0.05em] h-[max(2px,0.08em)] overflow-hidden rounded-full bg-sub-alt">
                        <div
                          ref={(el) => (lineBarRef = el)}
                          class="h-full origin-left bg-sub"
                        ></div>
                      </div>
                    </Show>
                  </div>
                )}
              </For>
              <div
                ref={(el) => (caretRef = el)}
                class={cn(
                  "pointer-events-none absolute top-0 left-0 w-[0.1em] rounded-full bg-caret opacity-0",
                  !isTyping() && "animate-[caretFlashSmooth_1s_infinite]",
                  getConfig.caretStyle === "off" && "hidden",
                )}
                style={{
                  "transition-property": "transform, height",
                  "transition-duration": `${SMOOTH_CARET_MS[getConfig.smoothCaret]}ms`,
                }}
              ></div>
            </div>
            <Show when={getActive() < 0 && getPhase() === "playing"}>
              <div class="absolute top-[0.2em] left-0 animate-[fadeIn_0.3s_ease] text-[0.5em] text-sub">
                ♪ intro
              </div>
            </Show>
          </div>

          <Show when={getPhase() !== "playing"}>
            <div
              class="absolute inset-0 z-10 flex animate-[fadeIn_0.2s_ease] cursor-pointer items-center justify-center text-base"
              onClick={() => void start()}
            >
              <Show
                when={getPhase() === "ready"}
                fallback={
                  <div
                    class="flex cursor-default flex-col items-center gap-4 rounded bg-bg p-6 shadow-[0_10px_40px_rgb(0_0_0/0.35)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div class="flex items-center gap-2 text-2xl text-text">
                      <Fa icon="fa-pause" />
                      paused
                    </div>
                    <div class="flex flex-wrap justify-center gap-2">
                      <Button
                        fa={{ icon: "fa-play", fixedWidth: true }}
                        text="resume"
                        onClick={() => void start()}
                      />
                      <Button
                        fa={{ icon: "fa-redo-alt", fixedWidth: true }}
                        text="restart"
                        onClick={() => props.onRestart()}
                      />
                      <Button
                        fa={{ icon: "fa-chevron-right", fixedWidth: true }}
                        text="results"
                        onClick={finish}
                      />
                      <Button
                        fa={{ icon: "fa-search", fixedWidth: true }}
                        text="search"
                        onClick={() => props.onExit()}
                      />
                    </div>
                    <div class="text-xs text-sub">press any key to resume</div>
                  </div>
                }
              >
                <div class="flex items-center gap-2 text-text select-none">
                  <Fa icon="fa-mouse-pointer" fixedWidth />
                  click here or press any key to start
                </div>
              </Show>
            </div>
          </Show>
        </div>

        <div class="mt-2 h-1 overflow-hidden rounded-full bg-sub-alt">
          <div
            ref={(el) => (progressRef = el)}
            class="h-full origin-left scale-x-0 rounded-full bg-main"
          ></div>
        </div>

        <div ref={(el) => (restartWrapRef = el)} class="contents">
          <Button
            variant="text"
            class={cn(
              "mx-auto mt-4 w-max px-8 py-4 text-base transition-opacity",
              "focus:opacity-100 focus:transition-none",
              getConfig.quickRestart !== "off" && "hidden",
              "pointer-coarse:block",
              isFocusMode() && "opacity-0",
            )}
            balloon={{ text: "Restart", position: "down" }}
            fa={{ icon: "fa-redo-alt", fixedWidth: true }}
            onClick={() => props.onRestart()}
          />
        </div>
      </div>
    </div>
  );
}
