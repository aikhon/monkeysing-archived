import { JSXElement, onCleanup, onMount, untrack } from "solid-js";

import type { KaraokeResult as Result } from "../../../karaoke/engine";

import { formatSeconds, type KaraokeLoadedTrack } from "../../../karaoke/track";
import { cn } from "../../../utils/cn";
import { Balloon, buildBalloonHtmlProperties } from "../../common/Balloon";
import { Fa } from "../../common/Fa";
import { KaraokeChart } from "./KaraokeChart";

type Props = {
  track: KaraokeLoadedTrack;
  result: Result;
  mode: string;
  onRestart: () => void;
  onExit: () => void;
};

const statValue = "text-[2em] leading-[1em] text-main";

/** Same layout as the test result: big wpm/acc, chart, secondary stats. */
export function KaraokeResult(props: Props): JSXElement {
  // a finished result never changes: read it once
  const r = untrack(() => props.result);
  let buttonsRef: HTMLDivElement | undefined;

  // tab focuses "next", like the test result; enter presses the focused button
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== "Tab" || buttonsRef === undefined) return;
    if (buttonsRef.contains(document.activeElement)) return;
    e.preventDefault();
    buttonsRef.querySelector("button")?.focus();
  };
  onMount(() => window.addEventListener("keydown", onKeyDown));
  onCleanup(() => window.removeEventListener("keydown", onKeyDown));

  const completion = r.total > 0 ? Math.round((r.correct / r.total) * 100) : 0;

  return (
    <div class="my-auto grid animate-[fadeIn_0.25s_ease] gap-8 pb-[4vh] md:grid-cols-[auto_1fr]">
      <div class="grid items-center justify-center gap-2 sm:grid-cols-2 sm:justify-items-center md:grid-cols-1 md:justify-items-start">
        <div class="text-[2rem]">
          <div class="leading-[0.5em] text-sub">wpm</div>
          <Balloon
            class="text-[2em] text-main"
            text={`${(r.correct / 5 / Math.max(r.time / 60, 1 / 60)).toFixed(2)} wpm`}
          >
            {r.wpm}
          </Balloon>
        </div>
        <div class="text-[2rem]">
          <div class="leading-[0.5em] text-sub">acc</div>
          <Balloon
            class="text-[2em] text-main"
            text={`${r.correct} correct\n${r.errors} incorrect`}
            break
          >
            {r.acc}%
          </Balloon>
        </div>
      </div>

      <KaraokeChart samples={r.samples} lineText={r.lineText} />

      <div
        class={cn(
          "grid grid-flow-col items-start justify-between gap-2 gap-x-8 md:col-span-2",
          "max-lg:grid-cols-[repeat(3,max-content)] max-lg:grid-rows-[1fr_1fr]",
          "max-md:grid-cols-2 max-md:grid-rows-[1fr_1fr_1fr_1fr] max-md:justify-items-start max-md:gap-4",
        )}
      >
        <div class="max-w-72">
          <div class="text-sub">test type</div>
          <div class="text-main">
            karaoke {props.mode}
            <div class="truncate">{props.track.meta.title}</div>
            <div class="truncate text-sub">{props.track.meta.artists}</div>
          </div>
        </div>
        <div>
          <div class="text-sub">raw</div>
          <div class={statValue}>{r.raw}</div>
        </div>
        <div>
          <div class="text-sub">characters</div>
          <Balloon class={statValue} text="correct, incorrect, missed, total">
            {r.correct}/{r.errors}/{r.missed}/{r.total}
          </Balloon>
        </div>
        <div>
          <div class="text-sub">consistency</div>
          <div class={statValue}>{r.consistency}%</div>
        </div>
        <div>
          <div class="text-sub">sung</div>
          <Balloon class={statValue} text="share of the lyrics you typed">
            {completion}%
          </Balloon>
        </div>
        <div>
          <div class="text-sub">scratches</div>
          <div class={statValue}>{r.scratches}</div>
        </div>
        <div>
          <div class="text-sub">time</div>
          <div class={statValue}>{formatSeconds(r.time)}</div>
        </div>
      </div>

      <div
        ref={(el) => (buttonsRef = el)}
        class="grid grid-flow-col justify-center gap-4 md:col-span-2"
      >
        <button
          type="button"
          class="text px-[2em] py-[1em]"
          {...buildBalloonHtmlProperties({ text: "Restart", position: "down" })}
          onClick={() => props.onRestart()}
        >
          <Fa icon="fa-redo-alt" fixedWidth />
        </button>
        <button
          type="button"
          class="text px-[2em] py-[1em]"
          {...buildBalloonHtmlProperties({
            text: "Another track",
            position: "down",
          })}
          onClick={() => props.onExit()}
        >
          <Fa icon="fa-chevron-right" fixedWidth />
        </button>
      </div>
    </div>
  );
}
