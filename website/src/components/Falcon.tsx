"use client";

import { isMotionValue, useSpring, type MotionValue } from "motion/react";
import { useEffect, useId, useRef, type RefObject } from "react";
import { AMBERS, curve } from "./feathers";

// Baaz himself, the falcon of the how-to video (video/film/cast.js), as an
// actor that can look, blink, sleep, fly and pull his goggles down.

export const INK = "#171b26";
const SLATE = "#465778", SLATE_2 = "#33415e", CREAM = "#fbefd6", RED = "#e4572e", AMBER = "#ffb020";
/** The line that all of him is drawn with. */
export const PEN = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round" } as const;

type Num = number | MotionValue<number>;
const value = (v?: Num) => (typeof v === "object" ? v.get() : (v ?? 0));

/**
 * An attribute of a drawing that follows motion values. It is written straight
 * to the element: a falcon has some forty moving parts, a page up to ten
 * falcons, and the ones that stand still should cost nothing.
 */
function follows(name: "transform" | "d" | "opacity", say: (...v: number[]) => string, ...from: (Num | undefined)[]) {
  const now = () => say(...from.map(value));
  return {
    [name]: now(),
    ref: (el: SVGElement | null) => {
      if (!el) return;
      const stop = from.filter((v) => isMotionValue(v)).map((v) => v.on("change", () => el.setAttribute(name, now())));
      return () => stop.forEach((f) => f());
    },
  };
}
const n = (v: number) => v.toFixed(2);

export interface Face {
  /** Where he looks, -1 to 1 each way. */
  x?: MotionValue<number>;
  y?: MotionValue<number>;
  /** 0: on the forehead, 1: over the eyes. */
  goggles?: MotionValue<number>;
  /** 0: wide awake, 1: shut. */
  lid?: MotionValue<number>;
  /** 0: shut, 1: talking. */
  mouth?: MotionValue<number>;
  /** -1: worried, 1: determined. */
  brow?: number;
  /** Eyes shut and a night cap on. */
  asleep?: boolean;
}
export interface Mood extends Face {
  tilt?: MotionValue<number>;
  /** The scarf flutters without a rest. */
  windy?: boolean;
}

/** Eyes that follow the pointer, or wander where there is none. */
export function useLook(ref: RefObject<Element | null>, awake = true) {
  const x = useSpring(0, { stiffness: 160, damping: 18 });
  const y = useSpring(0.25, { stiffness: 160, damping: 18 });
  useEffect(() => {
    if (!awake || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (matchMedia("(hover: hover)").matches) {
      const follow = (e: PointerEvent) => {
        const r = ref.current?.getBoundingClientRect();
        if (!r) return;
        const reach = (d: number, far: number) => Math.max(-1, Math.min(1, d / far));
        x.set(reach(e.clientX - r.left - r.width / 2, 380));
        y.set(reach(e.clientY - r.top - r.height * 0.3, 320));
      };
      addEventListener("pointermove", follow, { passive: true });
      return () => removeEventListener("pointermove", follow);
    }
    const spots = [[0, 0.9], [-0.9, 0.2], [0.8, 0.5], [0, -0.3], [0.2, 0.9]];
    let i = 0;
    const wander = setInterval(() => { const [a, b] = spots[i++ % spots.length]!; x.set(a!); y.set(b!); }, 3400);
    return () => clearInterval(wander);
  }, [ref, awake, x, y]);
  return { x, y };
}

export function Tail() {
  return <path d="M168 398l-26 74 34-16 24 24 24-24 34 16-26-74z" fill={SLATE_2} stroke={INK} strokeWidth={4} strokeLinejoin="round" />;
}

/** From the feet to the shoulders: about 210 wide around x 200, down to y 452. */
export function Torso() {
  return (
    <>
      <g fill={AMBER}>
        <path d="M150 424c-4 14-22 16-28 24 12-2 14 4 24 2 6 6 14 6 18-2 10 2 12-4 22-4-8-8-14-8-16-20z" /><path d="M250 424c4 14 22 16 28 24-12-2-14 4-24 2-6 6-14 6-18-2-10 2-12-4-22-4 8-8 14-8 16-20z" />
      </g>
      <path d="M200 176c74 0 104 76 104 146 0 74-46 112-104 112S96 396 96 322c0-70 30-146 104-146z" fill={SLATE} />
      <path d="M200 214c48 0 72 54 72 112 0 60-32 92-72 92s-72-32-72-92c0-58 24-112 72-112z" fill={CREAM} stroke="none" />
      <path d="M166 296l10 9 10-9M214 296l10 9 10-9M190 322l10 9 10-9M150 332l10 9 10-9M230 332l10 9 10-9M170 356l10 9 10-9M210 356l10 9 10-9M190 384l10 9 10-9" fill="none" stroke={SLATE_2} strokeWidth={5.5} />
    </>
  );
}

/** The scarf: round his neck, and the end of it that the wind plays with. */
export const Scarf = () => <path d="M118 214q82 44 164 0l-4 -30H122z" fill={RED} />;
export const ScarfEnd = ({ className }: { className?: string }) => <path className={className} d="M268 206c30 2 49 14 78 9l-6 26c-30 6-60 0-82-10z" fill={RED} />;

export function Head({ x, y, goggles, lid, mouth, brow = 0.35, asleep }: Face) {
  const id = useId();
  return (
    <>
      <path d="M200 26c62 0 104 44 104 98 0 58-44 92-104 92S96 182 96 124c0-54 42-98 104-98z" fill={SLATE} />
      <path d="M200 120c10-22 42-34 66-22 26 14 24 62 0 84-18 18-44 26-66 26s-48-8-66-26c-24-22-26-70 0-84 24-12 56 0 66 22z" fill={CREAM} stroke="none" />
      <path d="M146 138c-18 18-20 44-8 60 18-6 30-24 32-46zM254 138c18 18 20 44 8 60-18-6-30-24-32-46z" fill={SLATE_2} stroke="none" />
      {[154, 246].map((cx) => asleep ? (
        <g key={cx}><circle cx={cx} cy={120} r={32} fill={SLATE} /><path d={`M${cx - 23} 124q23 17 46 0`} fill="none" /></g>
      ) : (
        <g key={cx}>
          <circle cx={cx} cy={120} r={31} fill={AMBER} />
          <g {...follows("transform", (a, b) => `translate(${n(a * 7)} ${n(b * 7)})`, x, y)}>
            <circle cx={cx} cy={120} r={22} fill={INK} />
            <g {...follows("transform", (a, b) => `translate(${n(a * 2.4)} ${n(b * 1.6)})`, x, y)} fill="#fff"><circle cx={cx + 8} cy={111} r={7.5} /><circle cx={cx - 7} cy={130} r={3.4} opacity={0.8} /></g>
          </g>
          <clipPath id={`${id}${cx}`}><circle cx={cx} cy={120} r={33} /></clipPath>
          <g clipPath={`url(#${id}${cx})`}><g {...follows("transform", (v) => `translate(0 ${n(v * 66)})`, lid)}><rect className="lid" x={cx - 36} y={17} width={72} height={70} fill={SLATE} /></g></g>
        </g>
      ))}
      {[1, -1].map((s) => <path key={s} transform={s < 0 ? "matrix(-1 0 0 1 400 0)" : undefined} d={`M112 ${96 - brow * 4}q40 -26 78 ${(8 + brow * 12).toFixed(1)}l-3 -20q-36 -26 -70 -2z`} fill={SLATE_2} stroke="none" />)}
      <path {...follows("d", (v) => `M182 ${n(156 + v * 4)}q18 14 36 0l-5 ${n(16 + v * 20)}q-13 ${n(9 + v * 9)} -26 0z`, mouth)} fill="#d97a06" />
      <path d="M176 142c2-18 46-18 48 0 2 16-8 28-19 44-2 5-8 5-10 0-11-16-21-28-19-44z" fill={AMBER} />
      <path d="M190 172c5 4 15 4 20 0l-5 14c-2 5-8 5-10 0z" fill={INK} stroke="none" />
      <path d="M187 144h.1M213 144h.1" strokeWidth={7} />
      {asleep ? (
        <>
          <path d="M104 92C112 22 180 -6 236 6c44 10 88 54 104 112l-26 6C300 92 282 74 268 70l24 22C230 74 164 74 104 92z" fill="#4a6fb5" />
          <path d="M100 96q100 -44 196 -2l-4 -24Q200 28 106 72z" fill="#fff" /><circle cx={330} cy={126} r={17} fill="#fff" />
        </>
      ) : (
        <g {...follows("transform", (v) => `translate(200 ${n(48 + v * 72)}) scale(${(0.86 + v * 0.24).toFixed(3)})`, goggles)}>
          <path d="M-112 -9Q0 -34 112 -9l0 18Q0 -14 -112 9z" fill="#6b4a1d" />
          {[-41, 41].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={0} r={33} fill="#c9ecff" {...follows("opacity", (v) => n(0.95 - 0.53 * v), goggles)} />
              <circle cx={cx} cy={0} r={33} fill="none" stroke="#9c6a1c" strokeWidth={7} /><circle cx={cx} cy={0} r={37} fill="none" strokeWidth={3.5} />
              <path d={`M${cx - 17} -10q7 -13 21 -13`} fill="none" stroke="#fff" strokeWidth={5.5} />
            </g>
          ))}
        </g>
      )}
    </>
  );
}

/** raise: 0 hangs down, 90 points sideways, 170 up. spread: 0 folded, 1 open. */
export interface Wings {
  raise: Num;
  spread: Num;
  /** Degrees added to raise while he flies. */
  flap?: MotionValue<number>;
}

const LONG = 7, SMALL = 5;
/** Feather i of a small wing: seven long ones, then five short ones on top. */
function plume(at: number, raise: number, spread: number) {
  const long = at < LONG, i = long ? at : at - LONG;
  const turn = long ? (i - 3) * (3.2 + 11.5 * spread) : (i - 2) * (5 + 13 * spread);
  return { transform: `rotate(${(90 - raise + turn).toFixed(1)})`, d: long ? curve(172 - i * 9 + 40 * spread, 36 + 6 * spread, 0) : curve(92 - i * 3 + 12 * spread, 38, 0) };
}

function Wing({ side, raise, spread, flap }: Wings & { side: 1 | -1 }) {
  const box = useRef<SVGGElement>(null);
  useEffect(() => {
    const moving = [raise, spread].filter((v) => isMotionValue(v));
    if (!moving.length) return;
    const draw = () => box.current?.querySelectorAll("path").forEach((path, i) => {
      const { transform, d } = plume(i, value(raise), value(spread));
      path.setAttribute("transform", transform);
      path.setAttribute("d", d);
    });
    draw();
    const stop = moving.map((v) => v.on("change", draw));
    return () => stop.forEach((f) => f());
  }, [raise, spread]);
  return (
    <g transform={`translate(${200 + side * 80} 238) scale(${side} 1)`} stroke={INK} strokeWidth={4} strokeLinejoin="round">
      <g {...follows("transform", (v) => `rotate(${n(-v)})`, flap)}>
        <g ref={box}>{Array.from({ length: LONG + SMALL }, (_, i) => <path key={i} {...plume(i, value(raise), value(spread))} fill={i < LONG ? AMBERS[i % 2] : i % 2 ? "#ffd88c" : "#ffcb67"} />)}</g>
        <circle r={17} fill="#ffcb67" />
      </g>
    </g>
  );
}

/** The whole falcon with his small wings, for everywhere but the first screen.
 *  Two pairs of numbers move his wings one by one; `front` puts them before his body. */
export function Falcon({ wings = { raise: 8, spread: 0 }, front, className, tilt, windy, ...face }: Mood & { wings?: Wings | [Wings, Wings]; front?: boolean; className?: string }) {
  const [left, right] = Array.isArray(wings) ? wings : [wings, wings];
  const pair = <><Wing side={-1} {...left} /><Wing side={1} {...right} /></>;
  return (
    <svg viewBox="0 0 400 480" aria-hidden="true" className={className} style={{ overflow: "visible" }}>
      <Tail />
      {!front && pair}
      <g {...PEN}>
        <Torso />
        <g {...follows("transform", (v) => `rotate(${n(v)} 200 200)`, tilt)}>
          <Scarf /><ScarfEnd className={face.asleep ? undefined : `scarf ${windy ? "windy" : ""}`} />
          <Head {...face} />
        </g>
      </g>
      {front && pair}
    </svg>
  );
}

/** The tortoise: every ordinary download. walk: any number that grows while he walks. */
export function Tortoise({ walk, load, className }: { walk?: MotionValue<number>; load?: React.ReactNode; className?: string }) {
  const leg = (at: number, way: 1 | -1) => (
    <g transform={`translate(${at} 168)`}><path {...follows("transform", (v) => `rotate(${n(way * Math.sin(v) * 17)})`, walk)} d="M-17 -10h34l3 44q-19 9 -40 0z" fill="#9db384" /></g>
  );
  return (
    <svg viewBox="0 0 400 220" aria-hidden="true" className={className} style={{ overflow: "visible" }} {...PEN}>
      <path d="M66 152q-34 4 -44 20 24 8 52 -2z" fill="#9db384" />
      {leg(120, 1)}{leg(256, -1)}
      <g {...follows("transform", (v) => `translate(0 ${n(Math.sin(v * 2) * 2.4)})`, walk)}>
        <path d="M262 142c30 6 40-20 46-44 8-34 66-38 76 2 8 36-20 60-50 62-24 2-44 14-70 10z" fill="#b3c79a" />
        <circle cx={350} cy={98} r={15} fill="#fff" /><circle cx={355} cy={99} r={8} fill={INK} stroke="none" />
        <path d="M333 81h34v15h-34z" fill="#b3c79a" stroke="none" /><path d="M334 96h32M356 132q16 -2 26 -8" fill="none" />
      </g>
      <path d="M44 160C40 74 112 30 176 30s136 44 132 130q-132 30 -264 0z" fill="#8a7a5c" />
      <path d="M176 30c-18 24-24 44-24 60l48 0c0-16-6-36-24-60zM152 90l-34 26 14 50M200 90l34 26-14 50M152 90h48M118 116L62 108M234 116l56-8" fill="none" />
      <path d="M44 160q132 30 264 0l4 18q-136 30 -272 0z" fill="#6f6146" />
      {leg(94, -1)}{leg(230, 1)}
      {load}
    </svg>
  );
}
