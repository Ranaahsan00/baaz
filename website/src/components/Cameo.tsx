"use client";

import { useMotionValue, useReducedMotionConfig, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef } from "react";
import type { Os } from "@/lib/site";
import { Falcon, INK, useLook } from "./Falcon";
import { engine } from "./motion";

/** What a pose can play with: where he looks, a wave of the wing in degrees, and 0 to 1 for a pointer that is near. */
interface Acting {
  look: { x: MotionValue<number>; y: MotionValue<number> };
  wave: MotionValue<number>;
  near: MotionValue<number>;
}

const AMBER = "#ffb020", LIGHT = "#ffc861", CREAM = "#fbefd6", RED = "#e4572e", SLATE = "#465778", NIGHT = "#1c2334", LINE = "#ddd5c4";
const Text = (p: React.SVGProps<SVGTextElement>) => <text textAnchor="middle" fontWeight={800} stroke="none" className="font-display" {...p} />;
const pinned = { originX: 0, originY: 0, transformBox: "view-box" } as const;
/** Falcon at a place, k times his size. */
const At = ({ x = 0, y = 8, k = 1, children }: { x?: number; y?: number; k?: number; children: React.ReactNode }) => <svg x={x} y={y} width={400 * k} height={480 * k} overflow="visible">{children}</svg>;

/** Everything is drawn on 620 by 520 units, x from -70 and y from -60. The ground is at 460. */
const POSES = {
  parcels: ({ look, wave }: Acting) => (
    <>
      <At x={-40}><Falcon {...look} wings={[{ raise: 16, spread: 0.05 }, { raise: 74, spread: 0.4, flap: wave }]} /></At>
      {([["EXE", 306, 378, AMBER], ["DMG", 424, 378, CREAM], ["DEB", 318, 296, "#9fb0cf"], ["APK", 434, 296, LIGHT]] as const).map(([name, x, y, fill], i) => (
        <g key={name} className="drop" style={{ "--i": i } as React.CSSProperties}><path d={`M${x} ${y}h110v82h-110z`} fill={fill} /><path d={`M${x + 44} ${y}h22v22l-11 -8 -11 8z`} fill={RED} /><Text x={x + 55} y={y + 59} fontSize={29} fill={INK}>{name}</Text></g>
      ))}
    </>
  ),
  browser: ({ look, wave }: Acting) => (
    <>
      <At x={40} y={-22}><Falcon {...look} wings={{ raise: 112, spread: 0.8, flap: wave }} /></At>
      <path d="M-10 470V262a18 18 0 0 1 18 -18h464a18 18 0 0 1 18 18v208z" fill="#f5f2ea" /><path d="M-10 288V262a18 18 0 0 1 18 -18h464a18 18 0 0 1 18 18v26z" fill={SLATE} />
      <path d="M92 288v-22a10 10 0 0 1 10 -10h130a10 10 0 0 1 10 10v22" fill="#f5f2ea" /><path d="M94 288h146" stroke="#f5f2ea" strokeWidth={6} />
      {[14, 34, 54].map((x, i) => <circle key={x} cx={x + 4} cy={267} r={6.5} fill={[RED, AMBER, "#7dbb8a"][i]} />)}
      <rect x={14} y={304} width={352} height={38} rx={19} fill="#fff" /><path d="M40 323h140" stroke={LINE} strokeWidth={9} />
      <g><rect x={380} y={304} width={92} height={38} rx={12} fill={AMBER} /><path d="M426 312v16m-9 -8 9 9 9 -9M414 334h24" fill="none" strokeWidth={4.5} /></g>
      <rect x={14} y={360} width={458} height={120} rx={12} fill={NIGHT} /><path d="M222 388l52 32 -52 32z" fill={AMBER} />
    </>
  ),
  wonder: ({ look, wave, near }: Acting) => (
    <>
      <At x={20}><Falcon {...look} tilt={useTransform(near, [0, 1], [11, -11])} brow={-0.6} wings={[{ raise: 12, spread: 0 }, { raise: 30, spread: 0.1, flap: wave }]} /></At>
      {([[392, 120, 128, 14, AMBER], [470, 232, 76, 24, CREAM], [2, 128, 84, -16, "#9fb0cf"]] as const).map(([x, y, size, turn, fill], i) => (
        <m.g key={x} style={{ y: useTransform(near, [0, 1], [0, i % 2 ? 22 : -26]) }}><g className="drop" style={{ "--i": i } as React.CSSProperties}><Text x={x} y={y} fontSize={size} fill={fill} transform={`rotate(${turn} ${x} ${y})`}>?</Text></g></m.g>
      ))}
    </>
  ),
  book: ({ look, wave }: Acting) => (
    <>
      <At x={40}><Falcon {...look} brow={0} front wings={{ raise: 26, spread: 0.1, flap: useTransform(wave, (v) => v * 0.25) }} /></At>
      <path d="M240 342q-70 -34 -160 -14v116q92 -18 160 16 68 -34 160 -16V328q-90 -20 -160 14z" fill={RED} /><path d="M240 336q-66 -32 -148 -14v106q84 -16 148 16 64 -32 148 -16V322q-82 -18 -148 14z" fill="#fff" /><path d="M240 336v108" />
      <path d="M112 346q54 -8 106 12M112 370q54 -8 106 12M112 394q54 -8 72 0M262 358q52 -20 106 -12M262 382q52 -20 106 -12M262 406q40 -16 70 -14" stroke={LINE} strokeWidth={8} fill="none" />
      <path d="M330 318l0 40 14 -10 14 12 0 -40" fill={AMBER} />
    </>
  ),
  tag: ({ look, wave }: Acting) => {
    const swing = useSpring(useTransform(() => look.x.get() * -9 + wave.get() * 0.5), { stiffness: 70, damping: 6 });
    return (
      <>
        <At x={-20}><Falcon {...look} wings={[{ raise: 20, spread: 0.1 }, { raise: 108, spread: 0.25, flap: useTransform(wave, (v) => v * 0.3) }]} /></At>
        <g transform="translate(430 196)"><m.g style={{ rotate: swing, ...pinned }}>
          <path d="M0 0Q14 40 0 74" fill="none" strokeWidth={5} /><path d="M-66 118 -26 66h52l40 52v116a10 10 0 0 1 -10 10h-112a10 10 0 0 1 -10 -10z" fill={AMBER} /><circle cy={88} r={9} fill={NIGHT} />
          <Text y={196} fontSize={86} fill={INK}>$0</Text><Text y={226} fontSize={20} fill={INK}>for ever</Text>
        </m.g></g>
      </>
    );
  },
  salam: ({ look, wave }: Acting) => (
    <>
      <At x={-30}><Falcon {...look} wings={[{ raise: 14, spread: 0 }, { raise: 138, spread: 0.75, flap: wave }]} /></At>
      <g className="drop" style={{ "--i": 1 } as React.CSSProperties}><path d="M340 -44h176a24 24 0 0 1 24 24v62a24 24 0 0 1 -24 24H392l-40 34 6 -34h-18a24 24 0 0 1 -24 -24v-62a24 24 0 0 1 24 -24z" fill="#fff" /><Text x={428} y={27} fontSize={48} fill={INK}>Salam!</Text></g>
    </>
  ),
  clapper: ({ look, wave, near }: Acting) => (
    <>
      <At x={-30}><Falcon {...look} wings={[{ raise: 14, spread: 0 }, { raise: 62, spread: 0.3, flap: wave }]} /></At>
      <path d="M310 300h206v150a10 10 0 0 1 -10 10H320a10 10 0 0 1 -10 -10z" fill={NIGHT} stroke={SLATE} /><path d="M384 344l56 34 -56 34z" fill={AMBER} />
      <g transform="translate(314 296)"><m.g style={{ rotate: useTransform(near, [0, 1], [-20, 0]), ...pinned }}><path d="M-4 -34h206v34H-4z" fill="#fff" />{[8, 60, 112, 164].map((x) => <path key={x} d={`M${x} 0l20 -34h24l-20 34z`} fill={INK} stroke="none" />)}<path d="M-4 -34h206v34H-4z" fill="none" /></m.g></g>
    </>
  ),
  hatch: ({ look, near }: Acting) => (
    <>
      <At x={40} y={30}><Falcon {...look} wings={{ raise: 10, spread: 0 }} /></At>
      <path d="M112 268l32 26 32 -28 32 28 32 -28 32 28 32 -28 32 28 32 -26c22 120 -34 194 -128 194S90 388 112 268z" fill={CREAM} />
      {[[160, 350, 13], [214, 400, 10], [286, 344, 12], [324, 396, 9], [246, 336, 7], [150, 408, 8]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={LIGHT} stroke="none" />)}
      <m.g style={{ y: useTransform(near, [0, 1], [0, -46]), rotate: useTransform(near, [0, 1], [-7, 9]) }}><path d="M150 92C160 10 200 -34 240 -34s80 44 90 126l-30 -22 -30 24 -30 -24 -30 24 -30 -24z" fill={CREAM} /><circle cx={214} cy={18} r={10} fill={LIGHT} stroke="none" /><circle cx={272} cy={38} r={8} fill={LIGHT} stroke="none" /></m.g>
      <path d="M36 452q60 -26 204 -26t204 26l-14 22H50z" fill="#8a5f2a" /><path d="M58 446l76 22M126 434l92 30M214 430l84 34M300 432l74 30M420 442l-86 26M352 432l-100 34" stroke="#6b4a1d" strokeWidth={6} />
    </>
  ),
  shy: ({ look, wave, near }: Acting) => {
    // He looks after all when somebody comes close.
    const raise = useTransform(() => 197 - near.get() * 58 + wave.get() * 0.12);
    return <At x={40}><Falcon {...look} front brow={-0.5} wings={[{ raise: 197, spread: 0.12 }, { raise, spread: 0.12 }]} /></At>;
  },
  paper: ({ look, wave }: Acting) => (
    <>
      <At x={-20}><Falcon {...look} wings={[{ raise: 14, spread: 0 }, { raise: 58, spread: 0.2, flap: useTransform(wave, (v) => v * 0.5) }]} /></At>
      <path d="M318 178h150l44 44v238H318z" fill="#fff" /><path d="M468 178v44h44z" fill={LINE} />
      <Text x={378} y={262} fontSize={62} fill={INK}>§</Text><path d="M346 296h136M346 324h136M346 352h136M346 380h70" stroke={LINE} strokeWidth={9} />
      <path d="M452 418l-10 40 22 -12 22 12 -10 -40z" fill={RED} /><circle cx={464} cy={404} r={26} fill={AMBER} /><path d="M453 404l8 8 15 -17" fill="none" strokeWidth={5.5} />
    </>
  ),
  lost: ({ look, wave }: Acting) => {
    const swing = useSpring(useTransform(() => look.x.get() * -8 + wave.get() * 0.3), { stiffness: 60, damping: 6 });
    return (
      <>
        <g transform="translate(240 344)"><m.g style={{ rotate: swing, ...pinned }}><path d="M-92 0H64l34 34v110H-92z" fill="#fff" /><path d="M64 0v34h34z" fill={LINE} /><Text x={2} y={106} fontSize={84} fill={INK}>404</Text></m.g></g>
        <At x={40} y={-90}><Falcon {...look} brow={0.6} wings={{ raise: 112, spread: 1, flap: wave }} /></At>
      </>
    );
  },
};

const DEVICES: Record<Os, { top: number; art: React.ReactNode }> = {
  windows: { top: 246, art: <><path d="M196 420h88l12 40H184z" fill={SLATE} /><rect x={70} y={246} width={340} height={186} rx={16} fill={NIGHT} stroke={SLATE} strokeWidth={5} /></> },
  mac: { top: 262, art: <><rect x={92} y={262} width={296} height={180} rx={16} fill={NIGHT} stroke={SLATE} strokeWidth={5} /><path d="M44 440h392l-18 20H62z" fill="#c3c8d3" /></> },
  linux: { top: 246, art: <><path d="M196 420h88l12 40H184z" fill={SLATE} /><rect x={70} y={246} width={340} height={186} rx={16} fill={NIGHT} stroke={SLATE} strokeWidth={5} /></> },
  android: { top: 216, art: <><rect x={150} y={216} width={180} height={300} rx={26} fill={NIGHT} stroke={SLATE} strokeWidth={5} /><path d="M218 236h44" stroke={SLATE} strokeWidth={7} /></> },
};

/** Baaz sits on the device the page is about, and the bars on its screen fill up. */
function Seated({ os, look, wave }: Acting & { os: Os }) {
  const { top, art } = DEVICES[os];
  const narrow = os === "android", x = narrow ? 174 : 122, wide = narrow ? 132 : 236;
  return (
    <>
      {art}
      {[0, 1, 2].map((i) => {
        const y = top + 54 + i * 44;
        return <g key={i} stroke="none"><rect x={x} y={y} width={wide} height={18} rx={9} fill="#2b3449" /><rect x={x} y={y} width={wide * [1, 0.64, 0.38][i]!} height={18} rx={9} fill={i ? LIGHT : AMBER} className="fill-up" style={{ "--i": i } as React.CSSProperties} /></g>;
      })}
      <At x={240 - 200 * 0.68} y={top - 450 * 0.68} k={0.68}><Falcon {...look} wings={[{ raise: 16, spread: 0.05 }, { raise: 30, spread: 0.2, flap: wave }]} /></At>
    </>
  );
}

export type Pose = keyof typeof POSES | Os;

/** Baaz at the top of a page, in a pose that fits what it is about. */
export function Cameo({ pose, className = "" }: { pose: Pose; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionConfig();
  const look = useLook(ref);
  const wave = useMotionValue(0);
  const near = useSpring(0, { stiffness: 210, damping: 17 });
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 520], [0, calm ? 0 : 150]);
  const busy = useRef(false);

  const greet = async () => {
    if (busy.current || calm) return;
    busy.current = true;
    const { animate } = await engine();
    await animate(wave, [0, 24, -10, 22, -8, 14, 0], { duration: 1.5, ease: "easeInOut" });
    busy.current = false;
  };
  useEffect(() => { const t = setTimeout(() => void greet(), 1000); return () => clearTimeout(t); }, [calm]);

  const Act = pose in POSES ? POSES[pose as keyof typeof POSES] : null;
  return (
    <m.div ref={ref} aria-hidden="true" style={{ y }} className={className} onPointerEnter={() => { near.set(1); void greet(); }} onPointerLeave={() => near.set(0)}>
      <svg viewBox="-70 -60 620 520" className="perch block w-full overflow-visible" stroke={INK} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round">
        {Act ? <Act look={look} wave={wave} near={near} /> : <Seated os={pose as Os} look={look} wave={wave} near={near} />}
      </svg>
    </m.div>
  );
}
