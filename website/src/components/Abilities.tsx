"use client";

import { FileArchive, FileText, Music, Power, Video, type LucideIcon } from "lucide-react";
import { useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { ABILITIES } from "@/content/facts";
import { Arrive, between, Live, useShow } from "./motion";

interface Moving { t: MotionValue<number> }

/** What the app shows while it does what the text below says. Each plays once, and again under the pointer. */
const CARDS = [{ Scene: Outage, seconds: 5.5 }, { Scene: Night, seconds: 5 }, { Scene: Numbers, seconds: 2.4 }, { Scene: Folders, seconds: 3.2 }];

export function Abilities() {
  return <div className="grid gap-4 md:grid-cols-2 lg:gap-6">{ABILITIES.map((a, i) => <Card key={a.title} {...a} {...CARDS[i]!} />)}</div>;
}

function Card({ title, points, Scene, seconds }: (typeof ABILITIES)[number] & (typeof CARDS)[number]) {
  const { ref, t, play } = useShow(seconds);
  return (
    <Arrive amount={0.1} className="glass flex flex-col rounded-3xl p-6 sm:p-8">
      <div ref={ref} aria-hidden="true" onPointerEnter={play} className="flex h-40 flex-col justify-center"><Scene t={t} /></div>
      <h3 className="sub mt-8">{title}</h3>
      <ul className="mt-4 grid gap-2 text-[16px] leading-6 text-ink-2">{points.map((p) => <li key={p}>{p}</li>)}</ul>
    </Arrive>
  );
}

const Line = ({ children }: { children: React.ReactNode }) => <p className="nums flex items-baseline justify-between gap-4 text-[15px] leading-6">{children}</p>;

// ------------------------------------------------------- the power goes, the file stays

const CUT = 0.3, BACK = 0.56, HELD = 0.61;

function Outage({ t }: Moving) {
  const part = useTransform(t, (v) => (v < BACK ? 0.2 + (HELD - 0.2) * between(v, 0, CUT) : HELD + (1 - HELD) * between(v, BACK, 0.94)));
  const before = useTransform(part, (v) => Math.min(1, v / HELD)), after = useTransform(part, (v) => Math.max(0, (v - HELD) / (1 - HELD)));
  const percent = useTransform(part, (v) => `${Math.floor(v * 100)}%`);
  const says = useTransform(t, (v): string => (v < CUT ? "Downloading" : v < BACK ? "No power" : v < 0.94 ? "Went on from 61%" : "Finished, not a byte twice"));
  const dim = useTransform(t, [CUT, CUT + 0.01, BACK, BACK + 0.02], [1, 0.35, 0.35, 1]);
  return (
    <m.div style={{ opacity: dim }} className="grid gap-4">
      <Line><b className="font-semibold">linux-course.zip</b><Live value={percent} className="font-semibold" /></Line>
      <div className="flex h-2 gap-0.5">
        <span className="h-full overflow-hidden rounded-l-full bg-track" style={{ width: `${HELD * 100}%` }}><m.i className="block size-full origin-left bg-blue" style={{ scaleX: before }} /></span>
        <span className="h-full flex-1 overflow-hidden rounded-r-full bg-track"><m.i className="block size-full origin-left bg-blue-ink" style={{ scaleX: after }} /></span>
      </div>
      <p className="text-[15px] leading-6 text-ink-3"><Live value={says} /></p>
    </m.div>
  );
}

// ------------------------------------------------------- a night of downloads

const HOURS = ["23:00", "01:00", "03:00", "05:00"];

function Night({ t }: Moving) {
  const night = useTransform(t, (v) => between(v, 0, 0.84));
  const one = useTransform(night, (v) => between(v, 0, 0.56)), two = useTransform(night, (v) => between(v, 0.56, 1));
  const left = useTransform(night, (v) => `${v * 100}%`), off = useTransform(t, (v) => 0.3 + 0.7 * between(v, 0.85, 0.92));
  return (
    <div className="grid gap-4">
      <Line><b className="font-semibold">Night queue</b><m.span style={{ opacity: off }} className="flex items-center gap-2 text-ink-2"><Power size={16} className="self-center text-blue" />Computer off</m.span></Line>
      <div className="relative flex h-10 gap-1 text-[14px] font-medium">
        {([["Season 2", "56%", one], ["Ubuntu", "44%", two]] as const).map(([name, width, k]) => (
          <span key={name} className="relative overflow-hidden rounded-xl bg-track" style={{ width }}>
            <m.i className="absolute inset-0 origin-left bg-blue/40" style={{ scaleX: k }} /><span className="relative flex h-full items-center px-4">{name}</span>
          </span>
        ))}
        <m.i className="absolute -inset-y-2 w-0.5 rounded-full bg-ink" style={{ left }} />
      </div>
      <p className="nums flex justify-between text-[13px] leading-4 text-ink-3">{HOURS.map((h) => <span key={h}>{h}</span>)}</p>
    </div>
  );
}

// ------------------------------------------------------- one link, two hundred photos

function Numbers({ t }: Moving) {
  const found = useTransform(t, (v) => `${Math.round(1 + 199 * between(v, 0.1, 0.95) ** 2)} files`);
  return (
    <div className="grid gap-4">
      <p className="nums control flex h-12 items-center rounded-xl px-4 text-[15px] font-medium whitespace-nowrap max-[360px]:text-[13px]">album.example/photo<b className="font-semibold text-blue-ink">[1-200]</b>.jpg</p>
      <div className="flex h-16 gap-1">
        {Array.from({ length: 25 }, (_, i) => <Tile key={i} t={t} i={i} />)}
      </div>
      <Line><span className="text-ink-3">photo1.jpg to photo200.jpg</span><Live value={found} className="font-semibold" /></Line>
    </div>
  );
}

function Tile({ t, i }: Moving & { i: number }) {
  const at = 0.06 + (i / 25) * 0.8;
  return <m.i className="flex-1 rounded-sm bg-blue max-sm:nth-[n+17]:hidden" style={{ opacity: useTransform(t, [at, at + 0.12], [0.1, 0.35 + ((i * 7) % 5) * 0.14]) }} />;
}

// ------------------------------------------------------- every file to its folder

const SHELVES: { icon: LucideIcon; name: string; n: number; at: number }[] = [
  { icon: Video, name: "Video", n: 128, at: 0.15 }, { icon: Music, name: "Music", n: 342, at: 0.35 },
  { icon: FileText, name: "Documents", n: 87, at: 0.55 }, { icon: FileArchive, name: "Compressed", n: 41, at: 0.75 },
];

function Folders({ t }: Moving) {
  return <div className="grid grid-cols-2 gap-2">{SHELVES.map((s) => <Shelf key={s.name} t={t} {...s} />)}</div>;
}

function Shelf({ t, icon: Icon, name, n, at }: Moving & (typeof SHELVES)[number]) {
  const count = useTransform(t, (v) => (v < at ? n - 1 : n));
  const lit = useTransform(t, [at - 0.01, at, at + 0.2], [0, 1, 0]);
  return (
    <div className="relative flex h-18 items-center gap-3 overflow-hidden rounded-2xl border border-line bg-control px-4 max-sm:gap-2 max-sm:px-3">
      <m.i className="absolute inset-0 bg-blue/30" style={{ opacity: lit }} />
      <Icon size={20} className="relative shrink-0 text-ink-2" />
      <span className="relative min-w-0 flex-1 truncate text-[15px] font-medium max-sm:text-[13px]">{name}</span>
      <Live value={count} className="nums relative text-[15px] text-ink-3 max-sm:text-[13px]" />
    </div>
  );
}
