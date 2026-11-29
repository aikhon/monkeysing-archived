import {
  createMemo,
  createSignal,
  For,
  JSXElement,
  onCleanup,
  onMount,
  Show,
  untrack,
} from "solid-js";

import type { KaraokeSample } from "../../../karaoke/engine";

const HEIGHT = 210;
const PAD = { left: 44, right: 36, top: 12, bottom: 26 };

function niceStep(max: number, target = 4): number {
  const raw = max / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw === 0 ? 1 : raw));
  const n = raw / magnitude;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * magnitude;
}

/** Catmull-Rom → cubic bezier, close to chart.js line tension */
function smoothPath(points: [number, number][]): string {
  const first = points[0];
  if (first === undefined) return "";
  let d = `M${first[0]},${first[1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i] ?? first;
    const p0 = points[i - 1] ?? p1;
    const p2 = points[i + 1] ?? p1;
    const p3 = points[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1.join(",")} ${c2.join(",")} ${p2.join(",")}`;
  }
  return d;
}

/** The result chart: wpm (main), raw (sub), errors (crosses), per second. */
export function KaraokeChart(props: {
  samples: KaraokeSample[];
  lineText: string[];
}): JSXElement {
  let boxRef: HTMLDivElement | undefined;
  const [getWidth, setWidth] = createSignal(700);
  const [getHover, setHover] = createSignal<number | null>(null);

  onMount(() => {
    if (boxRef === undefined) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWidth(entry.contentRect.width);
    });
    observer.observe(boxRef);
    onCleanup(() => observer.disconnect());
  });

  // a finished result never changes: read it once
  const samples = untrack(() => props.samples);
  const maxValue = Math.max(10, ...samples.map((s) => Math.max(s.wpm, s.raw)));
  const yStep = niceStep(maxValue);
  const yMax = Math.ceil(maxValue / yStep) * yStep;
  const errMax = Math.max(1, ...samples.map((s) => s.err));
  const t0 = samples[0]?.t ?? 0;
  const t1 = samples[samples.length - 1]?.t ?? 1;
  const span = t1 - t0 === 0 ? 1 : t1 - t0;
  const xStep = niceStep(span, 8);

  const x = (t: number): number =>
    PAD.left + ((t - t0) / span) * (getWidth() - PAD.left - PAD.right);
  const y = (v: number): number =>
    PAD.top + (1 - v / yMax) * (HEIGHT - PAD.top - PAD.bottom);
  const yErr = (v: number): number =>
    PAD.top + (1 - v / errMax) * (HEIGHT - PAD.top - PAD.bottom);

  const wpmPath = createMemo(() =>
    smoothPath(samples.map((s) => [x(s.t), y(s.wpm)])),
  );
  const rawPath = createMemo(() =>
    smoothPath(samples.map((s) => [x(s.t), y(s.raw)])),
  );
  const yTicks = Array.from({ length: yMax / yStep + 1 }, (_, i) => i * yStep);
  const xTicks: number[] = [];
  for (let t = Math.ceil(t0 / xStep) * xStep; t <= t1; t += xStep) {
    xTicks.push(t);
  }
  const errTicks =
    errMax <= 4
      ? Array.from({ length: errMax + 1 }, (_, i) => i)
      : [0, Math.round(errMax / 2), errMax];

  const hovered = (): KaraokeSample | undefined => {
    const index = getHover();
    return index === null ? undefined : samples[index];
  };

  const onMouseMove = (e: MouseEvent): void => {
    if (boxRef === undefined || samples.length === 0) return;
    const rect = boxRef.getBoundingClientRect();
    const t =
      t0 +
      ((e.clientX - rect.left - PAD.left) /
        (getWidth() - PAD.left - PAD.right)) *
        span;
    let best = 0;
    samples.forEach((s, i) => {
      if (Math.abs(s.t - t) < Math.abs((samples[best]?.t ?? 0) - t)) best = i;
    });
    setHover(best);
  };

  return (
    <div
      ref={(el) => (boxRef = el)}
      class="relative h-[210px] min-w-0"
      onMouseMove={onMouseMove}
      onMouseLeave={() => setHover(null)}
    >
      <Show
        when={samples.length > 1}
        fallback={
          <div class="grid h-full place-items-center text-sm text-sub">
            too short for a chart
          </div>
        }
      >
        <svg
          width={getWidth()}
          height={HEIGHT}
          class="block overflow-visible text-[11px]"
        >
          <For each={yTicks}>
            {(v) => (
              <>
                <line
                  x1={PAD.left}
                  x2={getWidth() - PAD.right}
                  y1={y(v)}
                  y2={y(v)}
                  class="stroke-sub-alt"
                ></line>
                <text
                  x={PAD.left - 8}
                  y={y(v) + 4}
                  class="fill-sub [text-anchor:end]"
                >
                  {v}
                </text>
              </>
            )}
          </For>
          <For each={errTicks}>
            {(v) => (
              <text
                x={getWidth() - PAD.right + 8}
                y={yErr(v) + 4}
                class="fill-sub"
              >
                {v}
              </text>
            )}
          </For>
          <For each={xTicks}>
            {(t) => (
              <text
                x={x(t)}
                y={HEIGHT - 6}
                class="fill-sub [text-anchor:middle]"
              >
                {Math.round(t)}
              </text>
            )}
          </For>
          <text
            class="fill-sub [text-anchor:middle]"
            transform={`translate(11 ${HEIGHT / 2}) rotate(-90)`}
          >
            words per minute
          </text>
          <text
            class="fill-sub [text-anchor:middle]"
            transform={`translate(${getWidth() - 6} ${HEIGHT / 2}) rotate(90)`}
          >
            errors
          </text>

          <path
            d={rawPath()}
            pathLength="1"
            class="animate-[karaokeDraw_0.8s_ease-out_0.2s_forwards] fill-none stroke-sub stroke-2 [stroke-dasharray:1] [stroke-dashoffset:1] [stroke-linecap:round]"
          ></path>
          <path
            d={wpmPath()}
            pathLength="1"
            class="animate-[karaokeDraw_0.8s_ease-out_0.1s_forwards] fill-none stroke-main stroke-3 [stroke-dasharray:1] [stroke-dashoffset:1] [stroke-linecap:round]"
          ></path>
          <For each={samples.filter((s) => s.err > 0)}>
            {(s) => {
              const cy = yErr(s.err);
              const r = 3.5;
              const d = (): string => {
                const cx = x(s.t);
                return `M${cx - r},${cy - r}L${cx + r},${cy + r}M${cx + r},${cy - r}L${cx - r},${cy + r}`;
              };
              return (
                <path
                  d={d()}
                  class="animate-[fadeIn_0.3s_ease_0.6s_both] stroke-error stroke-2 [stroke-linecap:round]"
                ></path>
              );
            }}
          </For>

          <Show when={hovered()}>
            {(s) => (
              <>
                <line
                  x1={x(s().t)}
                  x2={x(s().t)}
                  y1={PAD.top}
                  y2={HEIGHT - PAD.bottom}
                  class="stroke-sub [stroke-dasharray:3_3]"
                ></line>
                <circle
                  cx={x(s().t)}
                  cy={y(s().raw)}
                  r="3.5"
                  class="fill-sub stroke-bg stroke-2"
                ></circle>
                <circle
                  cx={x(s().t)}
                  cy={y(s().wpm)}
                  r="4.5"
                  class="fill-main stroke-bg stroke-2"
                ></circle>
              </>
            )}
          </Show>
        </svg>

        <Show when={hovered()}>
          {(s) => (
            <div
              class="pointer-events-none absolute top-0 z-10 max-w-56 min-w-36 rounded bg-bg/90 px-3 py-2 text-xs leading-relaxed text-text shadow-[0_4px_16px_rgb(0_0_0/0.3)] transition-[left] duration-75"
              style={{
                left: `${Math.min(x(s().t) + 14, getWidth() - 220)}px`,
              }}
            >
              <div class="font-bold">{s().t}s</div>
              <div>
                <span class="mr-2 inline-block size-2 rounded-half bg-main"></span>
                wpm: {s().wpm}
              </div>
              <div>
                <span class="mr-2 inline-block size-2 rounded-half bg-sub"></span>
                raw: {s().raw}
              </div>
              <div>
                <span class="mr-2 inline-block size-2 rounded-half bg-error"></span>
                errors: {s().err}
              </div>
              <Show when={props.lineText[s().line]}>
                {(text) => (
                  <div class="mt-1 truncate text-sub">{`"${text()}"`}</div>
                )}
              </Show>
            </div>
          )}
        </Show>
      </Show>
    </div>
  );
}
