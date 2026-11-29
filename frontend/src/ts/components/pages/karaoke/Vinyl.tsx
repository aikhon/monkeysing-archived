import { For, JSXElement, Show } from "solid-js";

import { cn } from "../../../utils/cn";

type Props = {
  cover?: string | null;
  /** receives the rotating group; the caller drives its transform each frame */
  discRef?: (el: SVGGElement) => void;
  /** when given, a progress ring around the record (stroke-dashoffset 1 → 0) */
  ringRef?: (el: SVGCircleElement) => void;
  /** spin with a css animation instead of being driven by the caller */
  idle?: boolean;
  /** when defined, a tonearm that drops onto the record while true */
  playing?: boolean;
  class?: string;
};

const GROOVES = Array.from({ length: 14 }, (_, i) => 44 + i * 3.6);
let uid = 0;

/** A themed vinyl record: sub-alt disc, main-colored label (or the cover). */
export function Vinyl(props: Props): JSXElement {
  const id = `karaokeVinyl${uid++}`;
  return (
    <div class={cn("relative shrink-0", props.class)}>
      <svg
        class="block size-full drop-shadow-[0_0.4em_0.8em_rgb(0_0_0/0.3)]"
        viewBox="0 0 200 200"
        aria-hidden="true"
      >
        <defs>
          <clipPath id={`${id}Label`}>
            <circle cx="100" cy="100" r="34"></circle>
          </clipPath>
          <linearGradient id={`${id}Shine`} x1="0" y1="0" x2="1" y2="1">
            <stop
              offset="0%"
              class="[stop-color:var(--text-color)] [stop-opacity:0]"
            ></stop>
            <stop
              offset="45%"
              class="[stop-color:var(--text-color)] [stop-opacity:0.1]"
            ></stop>
            <stop
              offset="55%"
              class="[stop-color:var(--text-color)] [stop-opacity:0]"
            ></stop>
            <stop
              offset="100%"
              class="[stop-color:var(--text-color)] [stop-opacity:0.05]"
            ></stop>
          </linearGradient>
        </defs>
        <g
          ref={(el) => props.discRef?.(el)}
          class={cn(
            props.idle === true &&
              "origin-center animate-spin [animation-duration:1.8s] [transform-box:fill-box]",
          )}
        >
          <circle cx="100" cy="100" r="98" class="fill-sub-alt"></circle>
          <For each={GROOVES}>
            {(r) => (
              <circle
                cx="100"
                cy="100"
                r={r}
                class="fill-none stroke-sub stroke-[0.6] opacity-20"
              ></circle>
            )}
          </For>
          <circle cx="100" cy="100" r="36" class="fill-main"></circle>
          <Show
            when={props.cover}
            fallback={
              <circle
                cx="100"
                cy="100"
                r="26"
                class="fill-none stroke-bg stroke-1 opacity-25"
              ></circle>
            }
          >
            {(cover) => (
              <image
                href={cover()}
                x="66"
                y="66"
                width="68"
                height="68"
                style={{ "clip-path": `url(#${id}Label)` }}
                preserveAspectRatio="xMidYMid slice"
              ></image>
            )}
          </Show>
          <rect
            x="98.5"
            y="68"
            width="3"
            height="8"
            rx="1.5"
            class="fill-bg opacity-50"
          ></rect>
          <circle cx="100" cy="100" r="3.2" class="fill-bg"></circle>
        </g>
        <circle
          cx="100"
          cy="100"
          r="98"
          fill={`url(#${id}Shine)`}
          class="pointer-events-none"
        ></circle>
      </svg>
      <Show when={props.ringRef}>
        <svg
          class="pointer-events-none absolute top-[-14%] left-[-14%] size-[128%] overflow-visible"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r="47"
            class="fill-none stroke-sub-alt stroke-[2.5]"
          ></circle>
          <circle
            ref={(el) => props.ringRef?.(el)}
            cx="50"
            cy="50"
            r="47"
            class="fill-none stroke-main stroke-[2.5] [stroke-dasharray:1] [stroke-dashoffset:1] [stroke-linecap:round]"
            pathLength="1"
            transform="rotate(-90 50 50)"
          ></circle>
        </svg>
      </Show>
      <Show when={props.playing !== undefined}>
        <svg
          class={cn(
            "pointer-events-none absolute top-[-8%] right-[-24%] h-[80%] w-[36%] origin-[73%_10%] transition-transform duration-600 ease-out",
            props.playing === true ? "rotate-0" : "-rotate-28",
          )}
          viewBox="0 0 60 140"
          aria-hidden="true"
        >
          <circle
            cx="44"
            cy="14"
            r="10"
            class="fill-sub-alt stroke-sub stroke-2"
          ></circle>
          <circle cx="44" cy="14" r="3" class="fill-sub"></circle>
          <path
            d="M44 14 L44 92 L26 118"
            class="fill-none stroke-sub stroke-[3.5] [stroke-linecap:round] [stroke-linejoin:round]"
          ></path>
          <rect
            x="16"
            y="112"
            width="16"
            height="11"
            rx="2"
            transform="rotate(35 24 117)"
            class="fill-main"
          ></rect>
        </svg>
      </Show>
    </div>
  );
}
