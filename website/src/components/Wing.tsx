import { useId } from "react";
import { FEATHERS, filled, PACE } from "./feathers";

/** The falcon's wing: sixteen flight feathers, each one slice of a file, filling with blue under silver down. */
export function WingArt({ fill, className, still }: { fill: number[]; className?: string; still?: boolean }) {
  const id = useId();
  const open = still ? undefined : "feather";
  const swing = (f: { turn: number }, i: number) => (still ? undefined : ({ "--fold": `${((64 - f.turn) * 0.5).toFixed(1)}deg`, "--i": i } as React.CSSProperties));
  return (
    <svg viewBox="26 -46 380 398" aria-hidden="true" className={className} stroke="#3d4c61" strokeWidth={1} strokeLinejoin="round" style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`${id}sky`}><stop offset=".25" stopColor="#1d4f96" /><stop offset=".7" stopColor="#4a97f2" /><stop offset="1" stopColor="#8cc6ff" /></linearGradient>
        <linearGradient id={`${id}down`}><stop stopColor="#f4f7fb" /><stop offset="1" stopColor="#7f93ad" /></linearGradient>
      </defs>
      {FEATHERS.flight.map((f, i) => (
        <g key={i} transform={f.at}>
          <g className={open} style={swing(f, i)}>
            <path d={f.d} fill="#141c28" />
            <path data-part d={f.d} fill={`url(#${id}sky)`} className={still ? undefined : "arrives"} style={{ clipPath: filled(fill[i] ?? 0, i), "--pace": PACE[i] } as React.CSSProperties} />
          </g>
        </g>
      ))}
      {[...FEATHERS.coverts, ...FEATHERS.shoulder].map((f, i) => <g key={i} transform={f.at}><path className={open} style={swing(f, i % 11)} d={f.d} fill={`url(#${id}down)`} /></g>)}
    </svg>
  );
}

/** A download in the middle of its work. */
export const FLYING = [1, 1, 0.92, 1, 0.8, 1, 0.7, 0.95, 0.55, 0.86, 0.6, 1, 0.45, 0.7, 0.38, 0.5];
