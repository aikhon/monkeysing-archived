import { For, JSXElement } from "solid-js";

import { karaokeSettings, setKaraokeSettings } from "../../../states/karaoke";
import { isFocusMode } from "../../../states/test";
import { FaObject } from "../../../types/font-awesome";
import { cn } from "../../../utils/cn";
import { Button } from "../../common/Button";
import { Fa } from "../../common/Fa";

// same sizing as the test config (TestConfig.tsx)
const variables = cn(
  "[--card-gap:0.5em] [--font-size:0.6em] [--horizontal-padding:0.4em] [--vertical-padding:0.5rem]",
  "md:[--card-gap:1em] md:[--font-size:0.6em] md:[--horizontal-padding:0.45em] md:[--vertical-padding:0.75rem]",
  "lg:[--card-gap:1em] lg:[--font-size:0.75em] lg:[--horizontal-padding:0.5em] lg:[--vertical-padding:0.75rem]",
  "xl:[--card-gap:2em] xl:[--font-size:0.75em] xl:[--horizontal-padding:1em] xl:[--vertical-padding:0.75rem]",
);
const buttonClass = "px-(--horizontal-padding) py-(--vertical-padding)";
const cardClass =
  "flex items-center rounded-(--roundness) bg-sub-alt px-(--horizontal-padding)";

export const SCRATCH_LEVELS: [string, number][] = [
  ["off", 0],
  ["soft", 0.45],
  ["medium", 0.9],
  ["loud", 1.3],
];

function ConfigButton(props: {
  text: string;
  fa?: FaObject;
  active?: boolean;
  balloon?: string;
  onClick: () => void;
}): JSXElement {
  return (
    <Button
      variant="text"
      class={buttonClass}
      fa={props.fa ? { ...props.fa, fixedWidth: true } : undefined}
      text={props.text}
      active={props.active}
      balloon={
        props.balloon !== undefined ? { text: props.balloon } : undefined
      }
      disabled={isFocusMode()}
      onClick={() => props.onClick()}
    />
  );
}

/** The karaoke settings bar: mode, scratch volume, lyrics offset. */
export function KaraokeConfig(props: {
  /** called after the mode changes (the running track restarts) */
  onModeChange?: () => void;
  hidden?: boolean;
}): JSXElement {
  const setEasy = (easy: boolean): void => {
    if (karaokeSettings.easy === easy) return;
    setKaraokeSettings("easy", easy);
    props.onModeChange?.();
  };
  const shiftOffset = (ms: number): void => {
    setKaraokeSettings("offsetMs", (current) => (ms === 0 ? 0 : current + ms));
  };

  return (
    <div
      class={cn(
        variables,
        "mx-auto mb-8 flex w-max max-w-full flex-wrap justify-center gap-(--card-gap) [font-size:var(--font-size)]",
        "transition-opacity duration-125",
        (isFocusMode() || props.hidden === true) &&
          "pointer-events-none opacity-0",
      )}
      // keep keyboard focus on the page so typing keeps working
      onMouseDown={(e) => e.preventDefault()}
    >
      <div class={cardClass}>
        <ConfigButton
          text="easy"
          fa={{ icon: "fa-feather-alt" }}
          active={karaokeSettings.easy}
          balloon="no case, no punctuation"
          onClick={() => setEasy(true)}
        />
        <ConfigButton
          text="strict"
          fa={{ icon: "fa-font" }}
          active={!karaokeSettings.easy}
          onClick={() => setEasy(false)}
        />
      </div>
      <div class={cardClass}>
        <span class={cn(buttonClass, "text-sub")}>
          <Fa icon="fa-compact-disc" fixedWidth />
        </span>
        <For each={SCRATCH_LEVELS}>
          {([label, volume]) => (
            <ConfigButton
              text={label}
              active={karaokeSettings.scratchVolume === volume}
              onClick={() => setKaraokeSettings("scratchVolume", volume)}
            />
          )}
        </For>
      </div>
      <div class={cardClass}>
        <span class={cn(buttonClass, "text-sub")}>
          <Fa icon="fa-volume-up" fixedWidth />
        </span>
        <For
          each={
            [
              ["25%", 0.25],
              ["50%", 0.5],
              ["80%", 0.8],
              ["100%", 1],
            ] as const
          }
        >
          {([label, volume]) => (
            <ConfigButton
              text={label}
              active={karaokeSettings.musicVolume === volume}
              onClick={() => setKaraokeSettings("musicVolume", volume)}
            />
          )}
        </For>
      </div>
      <div class={cardClass}>
        <ConfigButton
          text="-50"
          fa={{ icon: "fa-clock" }}
          balloon="lyrics offset"
          onClick={() => shiftOffset(-50)}
        />
        <ConfigButton
          text={`${karaokeSettings.offsetMs > 0 ? "+" : ""}${karaokeSettings.offsetMs}ms`}
          active={karaokeSettings.offsetMs !== 0}
          balloon="reset"
          onClick={() => shiftOffset(0)}
        />
        <ConfigButton text="+50" onClick={() => shiftOffset(50)} />
      </div>
    </div>
  );
}
