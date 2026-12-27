"use client";

import { FileText } from "lucide-react";
import { useReducedMotionConfig, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { COMPARISON, type Mark } from "@/content/facts";
import { Falcon, INK } from "./Falcon";
import { Art, Flock, Item, useNear, usePass } from "./motion";

const DRAW = { away: { pathLength: 0, transition: { duration: 0 } }, here: { pathLength: 1, transition: { duration: 0.45, delay: 0.2, ease: "easeOut" } } } as const;
const SIGNS = ["M6 12h12", "M4 13l5.5 5.5L20 6.5"];

function Cell({ value, strong }: { value: Mark; strong?: boolean }) {
  const near = useNear();
  if (typeof value === "string") return <span className={strong ? "font-semibold" : ""}>{value}</span>;
  return (
    <>
      <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={value ? (strong ? "text-good" : "text-ink-2") : "text-ink-2/60"}>
        {near ? <m.path d={SIGNS[+value]} variants={DRAW} /> : <path d={SIGNS[+value]} />}
      </svg>
      <span className="sr-only">{value ? "Yes" : "No"}</span>
    </>
  );
}

export function Compare({ short }: { short?: boolean }) {
  return (
    <table className="w-full border-collapse text-left text-[clamp(15px,1.4vw,17px)]">
      <caption className="sr-only">Baaz and Internet Download Manager compared</caption>
      <thead>
        <tr className="font-display text-lg sm:text-2xl">
          <th scope="col" className="w-[44%] pb-4 font-normal"><span className="sr-only">Feature</span></th>
          <th scope="col" className="rounded-t-2xl bg-sheet px-3 pt-5 pb-4 font-bold sm:px-6">Baaz</th>
          <th scope="col" className="px-3 pt-5 pb-4 font-bold text-ink-2 sm:px-6">IDM</th>
        </tr>
      </thead>
      <Flock as="tbody" gap={0.055} amount={0.08}>
        {COMPARISON.filter((r) => !short || r.short).map((r, i, all) => (
          <Item as="tr" from="right" key={r.name} className="border-t border-line">
            <th scope="row" className="py-3.5 pr-3 font-medium">{r.name}</th>
            <td className={`bg-sheet px-3 py-3.5 sm:px-6 ${i === all.length - 1 ? "rounded-b-2xl" : ""}`}><Cell value={r.baaz} strong /></td>
            <td className="px-3 py-3.5 text-ink-2 sm:px-6"><Cell value={r.idm} /></td>
          </Item>
        ))}
      </Flock>
    </table>
  );
}

/** Baaz brings the list of downloads over from IDM as the page moves on. */
export function Moving({ className = "" }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionConfig();
  const p = useSpring(usePass(box, "start 1", "start 0.5"), { stiffness: 150, damping: 30 });
  const way = useTransform(p, (v) => { const k = calm ? 1 : Math.min(1, Math.max(0, (v - 0.12) / 0.6)); return k * k * (3 - 2 * k); });
  const x = useTransform(way, (v) => 92 + 256 * v), y = useTransform(way, (v) => 156 - 74 * Math.sin(Math.PI * v) - 6 * (1 - Math.abs(2 * v - 1)));
  const flap = useTransform(p, (v) => (calm ? 0 : Math.sin(v * 95) * 34 * Math.sin(Math.PI * way.get())));
  const raise = useTransform(way, (v) => 22 + 88 * Math.sin(Math.PI * v)), spread = useTransform(way, (v) => Math.sin(Math.PI * v));
  const drop = useTransform(p, (v) => (calm ? 1 : Math.min(1, Math.max(0, (v - 0.74) / 0.1))));
  const paperY = useTransform(drop, (v) => 4 + 92 * v * v), paper = useTransform(drop, [0.7, 1], [1, 0]);
  return (
    <div ref={box} className={className}>
      <div role="img" aria-label="Baaz carries a list of downloads from an IDM window over to his own" className="aspect-[440/300]"><Art><svg viewBox="0 0 440 300" className="block w-full overflow-visible" stroke={INK} strokeWidth={3} strokeLinejoin="round">
        <Window x={14} name="IDM" bar="#9aa1b1" rows={["#c3c8d3", "#c3c8d3", "#c3c8d3", "#c3c8d3"]} />
        <Window x={270} name="Baaz" bar="#1c2334" rows={[]} />
        {[0, 1, 2, 3].map((i) => <Arrived key={i} i={i} p={p} calm={!!calm} />)}
        <m.g style={{ x, y, originX: 0, originY: 0, transformBox: "view-box" }}>
          <m.g style={{ y: paperY, opacity: paper }}>
            <path d="M-23 0h32l14 14v40h-46z" fill="#fff" /><path d="M-23 22h46v17h-46z" fill="#4a6fb5" /><text x={0} y={35} textAnchor="middle" fontSize={13} fontWeight={800} fill="#fff" stroke="none">.ef2</text>
          </m.g>
          <svg x={-55} y={-124} width={110} height={132} overflow="visible"><Falcon wings={{ raise, spread, flap }} /></svg>
        </m.g>
      </svg></Art></div>
      <p className="mt-5 flex items-start gap-3 text-[15.5px] text-ink-2"><FileText size={20} className="mt-0.5 shrink-0 text-ember" />Your list comes along: export it in IDM as an .ef2 file and open it in Baaz.</p>
    </div>
  );
}

function Window({ x, name, bar, rows }: { x: number; name: string; bar: string; rows: string[] }) {
  return (
    <g transform={`translate(${x} 160)`}>
      <rect width={156} height={132} rx={11} fill="#fff" /><path d="M0 28V11A11 11 0 0 1 11 0h134a11 11 0 0 1 11 11v17z" fill={bar} />
      <text x={14} y={20} fontSize={14} fontWeight={700} fill="#fff" stroke="none">{name}</text>
      {rows.map((fill, i) => <path key={i} d={`M14 ${46 + i * 20}h${[118, 92, 128, 74][i]}`} stroke={fill} strokeWidth={8} strokeLinecap="round" />)}
    </g>
  );
}

function Arrived({ i, p, calm }: { i: number; p: ReturnType<typeof useSpring>; calm: boolean }) {
  const pathLength = useTransform(p, (v) => (calm ? 1 : Math.min(1, Math.max(0.001, (v - 0.82 - i * 0.03) / 0.07))));
  const opacity = useTransform(pathLength, [0.001, 0.05], [0, 1]);
  return <m.path d={`M284 ${206 + i * 20}h${[118, 92, 128, 74][i]}`} stroke="#ffb020" strokeWidth={8} strokeLinecap="round" fill="none" style={{ pathLength, opacity }} />;
}
