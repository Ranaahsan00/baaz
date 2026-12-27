// The falcon's wing of the logo and the app: sixteen flight feathers, each one
// slice of a file, under two rows of short ones.

export const curve = (l: number, w: number, root: number) =>
  `M${root} ${(-w * 0.2).toFixed(1)}C${(l * 0.26).toFixed(1)} ${(-w * 0.6).toFixed(1)} ${(l * 0.72).toFixed(1)} ${(-w * 0.62).toFixed(1)} ${l.toFixed(1)} ${(w * 0.04).toFixed(1)}` +
  `C${(l * 0.9).toFixed(1)} ${(w * 0.4).toFixed(1)} ${(l * 0.72).toFixed(1)} ${(w * 0.5).toFixed(1)} ${(l * 0.5).toFixed(1)} ${(w * 0.48).toFixed(1)}C${(l * 0.3).toFixed(1)} ${(w * 0.46).toFixed(1)} ${(l * 0.12).toFixed(1)} ${(w * 0.36).toFixed(1)} ${root} ${(w * 0.2).toFixed(1)}Z`;

/** The same outline as points: along the top to the tip, then back along the bottom. */
export function outline(l: number, w: number, root: number): [number, number][] {
  const bez = (a: number, b: number, c: number, d: number, t: number) => a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
  const side = (p: [number, number][], from: number) =>
    Array.from({ length: 13 - from }, (_, i): [number, number] => [0, 1].map((k) => bez(p[0]![k]!, p[1]![k]!, p[2]![k]!, p[3]![k]!, (i + from) / 12)) as [number, number]);
  return [
    ...side([[root, -w * 0.2], [l * 0.26, -w * 0.6], [l * 0.72, -w * 0.62], [l, w * 0.04]], 0),
    ...side([[l, w * 0.04], [l * 0.9, w * 0.4], [l * 0.72, w * 0.5], [l * 0.5, w * 0.48]], 0),
    ...side([[l * 0.5, w * 0.48], [l * 0.3, w * 0.46], [l * 0.12, w * 0.36], [root, w * 0.2]], 1),
  ];
}

export interface Feather {
  /** Where it grows, and which way it points. */
  x: number;
  y: number;
  turn: number;
  /** Length, width, and how far from the skin the drawing starts. */
  l: number;
  w: number;
  root: number;
  at: string;
  d: string;
}

const fan = (n: number, long: number, short: number, wide: number, root: number): Feather[] =>
  Array.from({ length: n }, (_, i) => {
    const s = i / (n - 1);
    const turn = -23 + 84 * s ** 1.15;
    const l = long - (long - short) * s ** 0.85;
    const w = wide * (1 - 0.24 * s);
    const x = 96 - 40 * s - 16 * Math.sin(s * Math.PI);
    const y = 96 + 138 * s;
    return { x, y, turn, l, w, root, at: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${turn.toFixed(1)})`, d: curve(l, w, root) };
  });

export const PARTS = 16;
export const FEATHERS = { flight: fan(PARTS, 322, 128, 37, 16), coverts: fan(11, 128, 62, 33, 9), shoulder: fan(8, 62, 34, 32, 0) };

/** The part of each flight feather that lies under the short ones; amber starts just before its end. */
const UNDER = Array.from({ length: PARTS }, (_, i) => {
  const s = (i / (PARTS - 1)) ** 0.85;
  return (0.9 * (128 - 66 * s)) / (322 - 194 * s);
});

/** Shows the first part of feather i, 0 to 1. Cheap to change many times a second. */
export const filled = (part: number, i: number, under = UNDER[i]!) =>
  `inset(-20% ${((1 - (part && under + (1 - under) * part)) * 100).toFixed(2)}% -20% -5%)`;

/** A feather cut off after `part` of its length, for places that cannot clip, such as the share pictures. */
export const cut = ({ l, w, root }: Feather, part: number) =>
  `M${outline(l, w, root).map(([x, y]) => `${Math.min(x, l * part).toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;

export const AMBERS = ["#ffb934", "#ffaa14"] as const;
export const COVERTS = ["#ffd27a", "#ffcb67"] as const;

/** Some parts are quicker than others; every part is done by the end. */
export const PACE = [1.12, 1.44, 1.05, 1.6, 1.22, 1, 1.35, 1.18, 1.52, 1.08, 1.3, 1.02, 1.41, 1.15, 1.26, 1.07];
