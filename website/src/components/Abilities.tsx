"use client";

import { FileArchive, FileText, Music, Power, Video, type LucideIcon } from "lucide-react";
import { backOut, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { ABILITIES } from "@/content/facts";
import { Falcon, INK } from "./Falcon";
import { Arrive, Art, between, Live, useShow } from "./motion";

interface Moving { t: MotionValue<number> }

/** Four small scenes of what the text below them says. They play once, and again under the pointer. */
const CARDS = [
  { wide: true, Scene: Outage, seconds: 6.5, look: "bg-sheet lg:col-span-7", list: "text-ink-2 lg:grid-cols-2" },
  { wide: false, Scene: Night, seconds: 6.5, look: "bg-night text-moon lg:col-span-5", list: "text-moon-2" },
  { wide: false, Scene: Numbers, seconds: 3.6, look: "bg-amber lg:col-span-5", list: "text-ink" },
  { wide: true, Scene: Folders, seconds: 5.5, look: "bg-sheet lg:col-span-7", list: "text-ink-2 lg:grid-cols-2" },
];

export function Abilities() {
  return (
    <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-12">
      {ABILITIES.map((a, i) => <Card key={a.title} {...a} {...CARDS[i]!} />)}
    </div>
  );
}

function Card({ title, points, Scene, seconds, look, list, wide }: (typeof ABILITIES)[number] & (typeof CARDS)[number]) {
  const { ref, t, play } = useShow(seconds);
  return (
    <Arrive amount={0.1} className={`flex flex-col overflow-hidden rounded-[30px] ${look}`}>
      <div ref={ref} aria-hidden="true" onPointerEnter={play} className={`@container relative aspect-[280/270] max-h-[270px] w-full overflow-hidden ${wide ? "lg:max-h-[345px]" : ""}`}><Art><Scene t={t} /></Art></div>
      <div className="p-6 sm:p-9">
        <h3 className="text-[clamp(1.6rem,2.6vw,2.1rem)] leading-tight font-bold tracking-tight">{title}</h3>
        <ul className={`mt-4 grid gap-x-8 gap-y-2.5 ${list}`}>{points.map((p) => <li key={p}>{p}</li>)}</ul>
      </div>
    </Arrive>
  );
}

// ------------------------------------------------------- the power goes, the file stays

const CUT = 0.28, BACK = 0.6, HELD = 0.61;
/** Where the card is narrow, the clock hangs over the screen instead of beside it. */
const aside = "@max-[640px]:[transform:translate(-128px,-108px)]";

function Outage({ t }: Moving) {
  const dark = useTransform(t, [CUT, CUT + 0.008, BACK, BACK + 0.012, BACK + 0.03, BACK + 0.05], [0, 1, 1, 0.25, 0.8, 0]);
  const night = useTransform(dark, (v) => v * 0.8), light = useTransform(dark, (v) => 0.5 - v * 0.5);
  const part = useTransform(t, (v) => (v < BACK ? 0.3 + (HELD - 0.3) * between(v, 0, CUT) : HELD + (1 - HELD) * between(v, BACK + 0.05, 0.96)));
  const before = useTransform(part, (v) => Math.min(v, HELD) * 204), after = useTransform(part, (v) => Math.max(0, v - HELD) * 204);
  const percent = useTransform(part, (v) => `${Math.floor(v * 100)}%`);
  const says = useTransform(t, (v): string => (v < BACK ? "Downloading" : v < 0.96 ? "Went on from 61%" : "Finished"));
  const minutes = useTransform(t, [0, CUT, BACK, 1], [575, 581, 607, 618]);
  const long = useTransform(minutes, (v) => (v % 60) * 6), short = useTransform(minutes, (v) => v / 2);
  const time = useTransform(minutes, (v) => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, "0")} PM`);
  const wink = useTransform(t, (v) => (Math.abs(v - 0.41) < 0.012 || Math.abs(v - 0.49) < 0.012 || Math.abs(v - 0.52) < 0.01 ? 0.1 : 1));

  return (
    <svg viewBox="0 -75 680 345" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full font-sans" stroke={INK} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
      <rect y={-75} width={680} height={345} fill="#f4e6c6" stroke="none" />
      <m.path d="M348 62h64l150 170H198z" fill="#ffc861" stroke="none" style={{ opacity: light }} />
      <path d="M0 232h680v38H0z" fill="#c79a5b" stroke="none" /><path d="M0 232h680" />
      {/* A window with the night in it, and the clock that keeps going. */}
      <g className="@max-[560px]:hidden"><rect x={42} y={52} width={96} height={118} rx={8} fill="#2b3449" /><path d="M96 78a17 17 0 1 0 17 23 14 14 0 0 1-17-23z" fill="#ffe2ab" stroke="none" /><path d="M90 52v118M42 111h96" strokeWidth={5} stroke="#8a5f2a" /><rect x={42} y={52} width={96} height={118} rx={8} fill="none" strokeWidth={6} stroke="#8a5f2a" /></g>
      <g className={aside}>
        <circle cx={600} cy={104} r={44} fill="#fff" strokeWidth={5} />
        <path d="M600 68v6M600 134v6M564 104h6M630 104h6" />
        <g transform="translate(600 104)"><m.path d="M0 0V-20" strokeWidth={6} style={{ rotate: short, originX: 0, originY: 0, transformBox: "view-box" }} /><m.path d="M0 0V-32" strokeWidth={4} style={{ rotate: long, originX: 0, originY: 0, transformBox: "view-box" }} /></g>
        <circle cx={600} cy={104} r={4.5} fill={INK} />
      </g>
      <path d="M380 -75v107" strokeWidth={4} /><path d="M364 32h32l22 32h-76z" fill="#e4572e" /><path d="M368 64a12 12 0 0 0 24 0z" fill="#fff4d6" />
      <svg x={146} y={84} width={130} height={156} overflow="visible"><Falcon /></svg>
      <g>
        <path d="M362 214h36l5 18h-46z" fill="#33415e" /><rect x={262} y={82} width={236} height={136} rx={13} fill="#1c2334" />
        <rect x={271} y={91} width={218} height={118} rx={6} fill="#f5f2ea" stroke="none" />
      </g>
      <g stroke="none" fill={INK}>
        <text x={284} y={120} fontSize={15} fontWeight={700}>linux-course.zip</text>
        <text x={476} y={121} fontSize={18} fontWeight={700} textAnchor="end" className="nums"><Live as="tspan" value={percent} /></text>
        <rect x={278} y={136} width={204} height={18} rx={5} fill="#ddd5c4" />
        <m.rect x={278} y={136} height={18} rx={5} fill="#d98200" width={before} /><m.rect x={278 + HELD * 204} y={136} height={18} rx={3} fill="#ffb020" width={after} />
        <text x={284} y={186} fontSize={15} fontWeight={600} fill="#535a69"><Live as="tspan" value={says} /></text>
      </g>
      <m.rect x={271} y={91} width={218} height={118} rx={6} fill="#0c1019" stroke="none" style={{ opacity: dark }} />
      <m.rect y={-75} width={680} height={345} fill="#0c1019" stroke="none" style={{ opacity: night }} />
      {/* In the dark only his eyes are left. */}
      <m.g style={{ opacity: dark, scaleY: wink }} stroke="none">
        {[196, 226].map((x) => <g key={x}><circle cx={x} cy={123} r={10.5} fill="#ffb020" /><circle cx={x} cy={123} r={7} fill="#0c1019" /><circle cx={x + 3} cy={120} r={2.4} fill="#fff" /></g>)}
      </m.g>
      <g className={aside}><m.text x={600} y={176} fontSize={17} fontWeight={700} textAnchor="middle" stroke="none" className="nums" style={{ fill: useTransform(dark, [0, 1], [INK, "#ffc861"]) }}><Live as="tspan" value={time} /></m.text></g>
    </svg>
  );
}

// ------------------------------------------------------- a night of downloads

function Night({ t }: Moving) {
  const night = useTransform(t, (v) => between(v, 0, 0.82));
  const x = useTransform(night, (v) => 112 + 246 * v), y = useTransform(night, (v) => 118 - 76 * Math.sin(Math.PI * (0.1 + 0.78 * v)));
  const dawn = useTransform(night, [0.6, 1], [0, 0.55]);
  const time = useTransform(night, (v) => { const h = 23 + v * 6.34, five = Math.floor((h % 1) * 12) * 5; return `${Math.floor(h) % 12 || 12}:${String(five).padStart(2, "0")} ${h < 24 ? "PM" : "AM"}`; });
  const one = useTransform(night, (v) => between(v, 0, 0.55) * 116), two = useTransform(night, (v) => between(v, 0.55, 1) * 94);
  const off = useTransform(t, (v) => backOut(between(v, 0.84, 0.93)));
  const breath = useTransform(t, (v) => 1 + 0.014 * Math.sin(v * Math.PI * 8));
  return (
    <svg viewBox="0 0 480 270" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full font-sans">
      <defs><radialGradient id="dawn" cy="100%" r="80%"><stop stopColor="#ffb020" /><stop offset="1" stopColor="#ffb020" stopOpacity="0" /></radialGradient></defs>
      <rect width={480} height={270} fill="#1c2334" />
      {[[40, 40], [118, 24], [150, 86], [212, 20], [330, 96], [366, 30], [438, 66], [300, 34], [72, 104], [420, 130]].map(([a, b], i) => <circle key={i} cx={a} cy={b} r={1 + (i % 3) * 0.5} fill="#f3efe6" opacity={0.35 + (i % 4) * 0.15} />)}
      <m.rect width={480} height={214} fill="url(#dawn)" style={{ opacity: dawn }} />
      <m.g style={{ x, y }}><circle r={34} fill="#ffe2ab" opacity={0.12} /><circle r={21} fill="#ffe2ab" /><circle cx={-6} cy={-5} r={4.5} fill="#eac987" /><circle cx={7} cy={6} r={3} fill="#eac987" /></m.g>
      <path d="M0 204q120 -16 240 -6t240 -8v80H0z" fill="#121723" />
      <g transform="translate(240 204)"><m.g style={{ scaleY: breath, originX: 0, originY: 0, transformBox: "view-box" }}><svg x={-68} y={-156} width={136} height={163} overflow="visible"><Falcon asleep brow={0} /></svg></m.g></g>
      {[0, 1, 2].map((k) => <Snore key={k} t={t} k={k} />)}
      <text x={110} y={166} fontSize={20} fontWeight={700} fill="#ffb020" className="nums font-display"><Live as="tspan" value={time} /></text>
      <rect x={104} y={222} width={272} height={26} rx={8} fill="#2b3449" />
      <clipPath id="one"><m.rect x={106} y={224} height={22} width={one} rx={6} /></clipPath><clipPath id="two"><m.rect x={224} y={224} height={22} width={two} rx={6} /></clipPath>
      <g fontSize={13} fontWeight={700} fill={INK}>
        <g clipPath="url(#one)"><path d="M106 224h116v22H106z" fill="#ffb020" /><text x={116} y={240}>Season 2</text></g>
        <g clipPath="url(#two)"><path d="M224 224h94v22h-94z" fill="#ffc861" /><text x={234} y={240}>Ubuntu</text></g>
      </g>
      <g transform="translate(347 235)"><m.g style={{ scale: off, originX: 0, originY: 0, transformBox: "view-box" }}><circle r={17} fill="#e4572e" /><Power x={-9} y={-9} size={18} color="#fff" strokeWidth={2.8} /></m.g></g>
    </svg>
  );
}

function Snore({ t, k }: Moving & { k: number }) {
  const at = useTransform(t, (v) => (v * 4 + k / 3) % 1);
  const x = useTransform(at, (v) => 292 + v * 30 + Math.sin(v * 7) * 5), y = useTransform(at, (v) => 92 - v * 54);
  return <m.text fontSize={15 + k * 4} fontWeight={800} fill="#aeb5c6" className="font-display" style={{ x, y, opacity: useTransform(at, (v) => Math.sin(Math.PI * v)) }}>z</m.text>;
}

// ------------------------------------------------------- one link, two hundred photos

const SKIES = ["#8ecae6", "#ffb4a2", "#cdb4db", "#90dbb4", "#f6bd60", "#9fb8f0", "#ffd6a5"];

function Numbers({ t }: Moving) {
  return (
    <>
      <p className="absolute inset-x-0 top-9 flex justify-center">
        <span className="nums rounded-xl bg-ink px-4 py-3 text-[15.5px] leading-none font-semibold whitespace-nowrap text-moon shadow-window max-[350px]:text-[13.5px] max-[299px]:px-2.5 max-[299px]:text-[11.5px]">album.example/photo<b className="mx-0.5 rounded-md bg-amber px-1.5 py-0.5 text-ink">[1-200]</b>.jpg</span>
      </p>
      <div className="absolute inset-0 origin-bottom max-sm:scale-[.84] max-[299px]:scale-[.7]">{SKIES.map((sky, i) => <Photo key={sky} t={t} i={i} sky={sky} />)}</div>
    </>
  );
}

function Photo({ t, i, sky }: Moving & { i: number; sky: string }) {
  const last = i === SKIES.length - 1, off = i - 3;
  const k = useTransform(t, (v) => backOut(between(v, 0.08 + i * 0.075, 0.34 + i * 0.075)));
  const number = useTransform(t, (v) => (last ? Math.round(7 + 193 * between(v, 0.6, 0.98) ** 2) : i + 1));
  return (
    <m.div
      className="absolute bottom-12 left-1/2 -ml-[47px] w-[94px] rounded-[10px] bg-sheet p-1.5 text-center shadow-[0_10px_24px_-10px_rgb(23_27_38/55%)]"
      style={{ x: useTransform(k, (v) => off * 43 * v), y: useTransform(k, (v) => -104 * (1 - v) + off * off * 4.4 * v), rotate: useTransform(k, (v) => off * 6.5 * v), scale: useTransform(k, (v) => 0.35 + 0.65 * v), opacity: useTransform(t, [0.08 + i * 0.075, 0.13 + i * 0.075], [0, 1]) }}
    >
      <svg viewBox="0 0 82 66" className="block w-full rounded-md"><rect width={82} height={66} fill={sky} /><circle cx={20 + i * 7} cy={20} r={8} fill="#fff6dd" /><path d={`M0 ${50 - (i % 3) * 5}L22 30l16 15 15-${10 + (i % 2) * 6} 29 25v12H0z`} fill={INK} opacity={0.72} /></svg>
      <span className="nums mt-1 block text-[13px] leading-tight font-bold text-ink">photo<Live value={number} /></span>
    </m.div>
  );
}

// ------------------------------------------------------- every file to its folder

interface Shelf { icon: LucideIcon; name: string; short?: string; n: number; kind: string; tone: string; at: [number, number] }
const SHELVES: Shelf[] = [
  { icon: Video, name: "Video", n: 128, kind: "MP4", tone: "#e4572e", at: [0.02, 0.5] },
  { icon: Music, name: "Music", n: 342, kind: "MP3", tone: "#4a6fb5", at: [0.26, 0.62] },
  { icon: FileText, name: "Documents", short: "Docs", n: 87, kind: "PDF", tone: "#18794e", at: [0.14, 0.74] },
  { icon: FileArchive, name: "Compressed", short: "Zip", n: 41, kind: "ZIP", tone: "#7a5aa8", at: [0.38, 0.84] },
];
const FALL = 0.13;

function Folders({ t }: Moving) {
  return (
    <div className="absolute inset-0 bg-sand">
      <div className="absolute inset-x-0 bottom-0 h-[62px] border-t-3 border-ink bg-[#d9c7a3]" />
      <div className="absolute inset-x-[3%] inset-y-0 grid grid-cols-4">{SHELVES.map((s) => <Drawer key={s.name} t={t} {...s} />)}</div>
    </div>
  );
}

function Drawer({ t, icon: Icon, name, short = name, n, kind, tone, at }: Moving & Shelf) {
  const count = useTransform(t, (v) => n - at.filter((a) => v < a + FALL).length);
  // The front of the folder gives way when something lands in it, and springs back.
  const give = useTransform(t, (v) => at.reduce((s, a) => { const d = v - a - FALL; return d > 0 && d < 0.15 ? s - 0.2 * Math.exp(-d * 34) * Math.cos(d * 95) : s; }, 1));
  return (
    <div className="relative">
      <div className="absolute bottom-[50px] left-1/2 h-[74px] w-[96px] -translate-x-1/2 max-lg:origin-bottom max-lg:scale-[.8]">
        <svg viewBox="0 0 96 74" className="absolute inset-0 overflow-visible"><path d="M3 12a6 6 0 0 1 6-6h24l9 11h45a6 6 0 0 1 6 6v45H3z" fill="#d98200" stroke={INK} strokeWidth={3} strokeLinejoin="round" /></svg>
        {at.map((a) => <Sheet key={a} t={t} at={a} kind={kind} tone={tone} />)}
        <m.svg viewBox="0 0 96 74" className="absolute inset-0 overflow-visible" style={{ scaleY: give, originY: 1 }}>
          <path d="M3 27h90a3 3 0 0 1 3 3.4l-5 38a4 4 0 0 1-4 3.6H9a4 4 0 0 1-4-3.6l-5-38A3 3 0 0 1 3 27z" fill="#ffb934" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
          <Icon x={36} y={38} size={24} color={INK} strokeWidth={2.4} />
        </m.svg>
      </div>
      <p className="nums absolute inset-x-0 bottom-3.5 text-center text-[14px] font-semibold text-ink max-lg:text-[12px]"><span className="max-[359px]:hidden">{name}</span><span className="min-[360px]:hidden">{short}</span> <Live value={count} className="max-lg:block" /></p>
    </div>
  );
}

function Sheet({ t, at, kind, tone }: Moving & { at: number; kind: string; tone: string }) {
  const k = useTransform(t, (v) => between(v, at, at + FALL));
  return (
    <m.svg viewBox="0 0 52 62" className="absolute bottom-[8px] left-1/2 -ml-[24px] w-[48px] overflow-visible" style={{ y: useTransform(k, (v) => -290 * (1 - v * v)), rotate: useTransform(k, (v) => (at * 60 - 22) * (1 - v)), opacity: useTransform(k, [0, 0.04, 1], [0, 1, 1]) }}>
      <path d="M4 2h30l14 14v44H4z" fill="#fff" stroke={INK} strokeWidth={3} strokeLinejoin="round" /><path d="M4 26h44v18H4z" fill={tone} stroke={INK} strokeWidth={3} />
      <text x={26} y={39.5} textAnchor="middle" fontSize={13} fontWeight={800} fill="#fff">{kind}</text>
    </m.svg>
  );
}
