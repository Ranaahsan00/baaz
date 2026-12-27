import { AMBERS, COVERTS, FEATHERS, filled } from "./feathers";

/** The falcon's wing: sixteen flight feathers, each one slice of a file. */
export function WingArt({ fill, className, still }: { fill: number[]; className?: string; still?: boolean }) {
  const open = still ? undefined : "feather";
  const swing = (f: { turn: number }, i: number) => (still ? undefined : ({ "--fold": `${(64 - f.turn).toFixed(1)}deg`, "--i": i } as React.CSSProperties));
  return (
    <svg viewBox="26 -46 380 398" aria-hidden="true" className={className} stroke="#121723" strokeWidth={2.2} strokeLinejoin="round" style={{ overflow: "visible" }}>
      {FEATHERS.flight.map((f, i) => (
        <g key={i} transform={f.at}>
          <g className={open} style={swing(f, i)}>
            <path d={f.d} fill="#2b3449" />
            <path data-part d={f.d} fill={AMBERS[i % 2]} style={{ clipPath: filled(fill[i] ?? 0, i) }} />
          </g>
        </g>
      ))}
      {FEATHERS.coverts.map((f, i) => <g key={i} transform={f.at}><path className={open} style={swing(f, i)} d={f.d} fill={COVERTS[i % 2]} /></g>)}
      {FEATHERS.shoulder.map((f, i) => <g key={i} transform={f.at}><path className={open} style={swing(f, i)} d={f.d} fill="#ffe2ab" /></g>)}
    </svg>
  );
}
