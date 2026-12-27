import type { Download, Live } from "./types";

type Seg = readonly number[];

/** How much of each of `n` equal slices of the file has arrived, 0 to 1. */
export function slices(segments: readonly Seg[], total: number, n: number): number[] {
  const out = new Array<number>(n).fill(0);
  const size = total / n;
  if (!(size > 0)) return out;
  for (const [from, to] of segments) {
    for (let k = Math.floor(from / size); k < n && k * size < to; k++) {
      out[k] += Math.max(0, Math.min(to, (k + 1) * size) - Math.max(from, k * size)) / size;
    }
  }
  return out.map((x) => Math.min(1, x));
}

export interface Progress {
  done: number;
  total: number | null;
  speed: number;
  eta: number | null;
  connections: number;
  segments: readonly Seg[];
  /** 0 to 1, or null while the size is unknown. */
  part: number | null;
  stage: string;
}

/** Live numbers while running, saved ones otherwise. */
export function progressOf(d: Download, live?: Live): Progress {
  const done = live ? live.downloaded : d.downloaded;
  const total = live ? (live.total ?? d.total) : d.total;
  const work = live?.work;
  let segments: readonly Seg[] = live?.segments.length ? live.segments : d.segments;
  // Videos arrive as two files; show them as one stretch.
  if (!segments.length && total) segments = [[0, done, total]];
  return {
    done,
    total,
    speed: live?.speed ?? 0,
    eta: live?.eta ?? null,
    connections: live?.connections ?? 0,
    segments,
    part: work ?? (total ? Math.min(1, done / total) : null),
    stage: live?.stage ?? "",
  };
}
