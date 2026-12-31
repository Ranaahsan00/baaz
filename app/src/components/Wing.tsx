import clsx from "clsx";
import { memo, useId } from "react";

export const FEATHER_COUNT = 16;

/** One feather, lying along the x axis with its root at the origin. */
const feather = (l: number, w: number) =>
  `M0 ${-w * 0.2}C${l * 0.26} ${-w * 0.6} ${l * 0.72} ${-w * 0.62} ${l} ${w * 0.04}` +
  `C${l * 0.9} ${w * 0.4} ${l * 0.72} ${w * 0.5} ${l * 0.5} ${w * 0.48}C${l * 0.3} ${w * 0.46} ${l * 0.12} ${w * 0.36} 0 ${w * 0.2}Z`;

const fan = (n: number, long: number, short: number, wide: number) =>
  Array.from({ length: n }, (_, i) => {
    const s = i / (n - 1);
    return {
      at: `translate(${(96 - 40 * s - 16 * Math.sin(s * Math.PI)).toFixed(1)} ${(96 + 138 * s).toFixed(1)}) rotate(${(-23 + 84 * s ** 1.15).toFixed(1)})`,
      d: feather(long - (long - short) * s ** 0.85, wide * (1 - 0.24 * s)),
    };
  });

const FLIGHT = fan(FEATHER_COUNT, 322, 128, 37);
const COVERTS = fan(11, 128, 62, 33);
const SHOULDER = fan(8, 62, 34, 32);
/** The part of each flight feather that lies under the short ones; blue starts just before its end. */
const UNDER = FLIGHT.map((_, i) => {
  const s = (i / (FEATHER_COUNT - 1)) ** 0.85;
  return (0.9 * (128 - 66 * s)) / (322 - 194 * s);
});

/**
 * The falcon's wing as a progress picture: each of its sixteen flight feathers
 * is an equal slice of the file and fills with blue as that slice arrives.
 */
export const Wing = memo(function Wing({ fill, label, className }: { fill: number[] | null; label: string; className?: string }) {
  const id = useId();
  return (
    <svg viewBox="26 -46 380 398" role={label ? "img" : "presentation"} aria-label={label || undefined} className={clsx("overflow-visible", className)} stroke="var(--feather-line)" strokeWidth={1} strokeLinejoin="round">
      <defs>
        <linearGradient id={`${id}sky`}><stop stopColor="var(--chart)" stopOpacity={0.55} /><stop offset="1" stopColor="var(--chart)" /></linearGradient>
        <linearGradient id={`${id}down`}><stop stopColor="var(--down-1)" /><stop offset="1" stopColor="var(--down-2)" /></linearGradient>
      </defs>
      {FLIGHT.map((f, i) => {
        const part = fill?.[i] ? UNDER[i] + (1 - UNDER[i]) * fill[i] : 0;
        return (
          <g key={i} transform={f.at}>
            <path d={f.d} fill="var(--feather)" />
            <path d={f.d} fill={`url(#${id}sky)`} style={{ clipPath: `inset(-20% ${((1 - part) * 100).toFixed(1)}% -20% -5%)`, transition: "clip-path .5s linear" }} />
          </g>
        );
      })}
      {[...COVERTS, ...SHOULDER].map((f, i) => <path key={i} transform={f.at} d={f.d} fill={`url(#${id}down)`} />)}
    </svg>
  );
});
