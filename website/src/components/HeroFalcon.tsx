"use client";

import { Check, Pause, Play } from "lucide-react";
import { AnimatePresence, useInView, useMotionValue, useReducedMotionConfig, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { Head, INK, PEN, Scarf, ScarfEnd, Tail, Torso, useLook } from "./Falcon";
import { AMBERS, COVERTS, FEATHERS, filled, PACE } from "./feathers";
import { engine, land } from "./motion";

/** Everything is drawn in the falcon's own units: x 200 is his middle, y 26 the top of his head. */
const VIEW = { x: -128, y: -108, w: 656, h: 688 };
const viewBox = `${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`;
/** Where a wing is attached, how far it is raised, and how large it is. */
const SHOULDER = { x: 270, y: 224, lift: 35, scale: 1.17 };
/** A point of the drawing as the point that a layer turns around. */
const around = (x: number, y: number) => ({ originX: (x - VIEW.x) / VIEW.w, originY: (y - VIEW.y) / VIEW.h });
const css = ({ originX, originY }: ReturnType<typeof around>) => `${(originX * 100).toFixed(2)}% ${(originY * 100).toFixed(2)}%`;
const shoulder = (side: 1 | -1) => around(200 + side * (SHOULDER.x - 200), SHOULDER.y);
const NECK = around(200, 200), KNOT = css(around(268, 214));

const FILES = [
  { name: "big-buck-bunny-4k.mp4", mb: 680, speed: 38 },
  { name: "ubuntu-desktop.iso", mb: 5900, speed: 46 },
  { name: "wedding-photos.zip", mb: 2240, speed: 41 },
];
const SECONDS = 10;
const START = 0.46;
/** Sixteen parts to each wing, thirty-two in all: as many as Baaz opens. */
const QUICK = [...PACE, ...PACE.map((_, i) => PACE[(i * 5 + 3) % 16]!)];
const parts = (t: number) => QUICK.map((q) => Math.min(1, t * q));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const size = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`);
const clock = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")} s` : `${Math.max(1, Math.round(s))} s`);

function say(file: number, t: number, wobble: number) {
  const f = FILES[file]!;
  const now = mean(parts(t));
  const going = parts(t).filter((p) => p < 1).length;
  return {
    name: f.name,
    percent: `${Math.floor(now * 100)}%`,
    left: now >= 1 ? size(f.mb) : `${size(f.mb * now)} of ${size(f.mb)}`,
    right: now >= 1 ? "Joined and checked" : `${clock((f.mb * (1 - now)) / f.speed)} left`,
    going: now >= 1 ? "All 32 parts are here" : `${going} part${going > 1 ? "s" : ""} arriving, ${(f.speed * (0.94 + 0.12 * wobble)).toFixed(1)} MB/s`,
    bar: now,
  };
}

const LINES = ["Give me a link.", "32 parts? Easy.", "Power cut? I remember where we were.", "Never race a tortoise. It is embarrassing.", "4K or MP3? You choose."];

function Wing({ side, turn }: { side: 1 | -1; turn: MotionValue<number> }) {
  const start = parts(START);
  const first = side > 0 ? 16 : 0;
  return (
    <m.div className="absolute inset-0" style={{ rotate: turn, ...shoulder(side) }}>
      <svg viewBox={viewBox} className="flap absolute inset-0 size-full overflow-visible" style={{ "--way": side, transformOrigin: css(shoulder(side)) } as React.CSSProperties}>
        <g transform={`translate(${200 + side * (SHOULDER.x - 200)} ${SHOULDER.y}) scale(${side * SHOULDER.scale} ${SHOULDER.scale}) rotate(${-SHOULDER.lift}) translate(-96 -96)`} stroke={INK} strokeWidth={3} strokeLinejoin="round">
          {FEATHERS.flight.map((f, i) => (
            <g key={i} data-feather={first + i} transform={f.at}>
              <g className="feather" style={{ "--fold": `${(64 - f.turn).toFixed(1)}deg`, "--i": i } as React.CSSProperties}>
                <path d={f.d} fill="#2b3449" />
                <path data-part={first + i} d={f.d} fill={AMBERS[i % 2]} style={{ clipPath: filled(start[first + i]!, i) }} />
              </g>
            </g>
          ))}
          {FEATHERS.coverts.map((f, i) => <g key={i} transform={f.at}><path className="feather" style={{ "--fold": `${(64 - f.turn).toFixed(1)}deg`, "--i": i } as React.CSSProperties} d={f.d} fill={COVERTS[i % 2]} /></g>)}
          {FEATHERS.shoulder.map((f, i) => <g key={i} transform={f.at}><path className="feather" style={{ "--fold": `${(64 - f.turn).toFixed(1)}deg`, "--i": i } as React.CSSProperties} d={f.d} fill="#ffe2ab" /></g>)}
        </g>
      </svg>
    </m.div>
  );
}

/**
 * Baaz over the first screen: he flies, fetches one file after the other, and
 * looks at you. Flying is CSS on layers of their own (.bob, .flap, .sway and
 * .flutter), so it costs the processor nothing; only the file is counted here.
 */
export function HeroFalcon({ className = "" }: { className?: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionConfig();
  const visible = useInView(stage, { margin: "60px", initial: true });
  const [awake, setAwake] = useState(false);
  const [paused, setPaused] = useState(false);
  const [done, setDone] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const look = useLook(stage, visible && !paused);

  // He drops behind the app's window as the page moves on, wings thrown up by the wind.
  const { scrollYProgress } = useScroll({ target: stage, offset: ["center center", "end start"] });
  const fall = useTransform(scrollYProgress, [0, 1], [0, calm ? 0 : 300]);
  const shrink = useTransform(scrollYProgress, [0, 1], [1, calm ? 1 : 0.8]);
  const thrown = useTransform(scrollYProgress, [0, 0.7], [0, calm ? 0 : 34]);

  const hop = useMotionValue(0);
  const left = useTransform(thrown, (v) => v), right = useTransform(thrown, (v) => -v);
  const lean = useTransform(look.x, (v) => v * 3);
  const swing = useSpring(useTransform(look.x, (v) => v * -4), { stiffness: 60, damping: 7 });
  const goggles = useSpring(0, { stiffness: 320, damping: 20 });
  const lid = useSpring(0, { stiffness: 200, damping: 26 });
  const mouth = useMotionValue(0);
  const card = { x: useMotionValue(0), y: useMotionValue(0), turn: useMotionValue(0), opacity: useMotionValue(1) };
  const cardTurn = useTransform(() => swing.get() + card.turn.get());

  const now = useRef({ file: 0, t: START, time: 0, busy: false, shown: [] as number[], pointer: null as null | [number, number], bend: new Float32Array(32), speed: new Float32Array(32), frame: 0, last: 0 });
  const first = say(0, START, 0.5);

  // Let the wings open before anything on them moves.
  useEffect(() => { const t = setTimeout(() => setAwake(true), 1250); return () => clearTimeout(t); }, []);
  useEffect(() => { lid.set(paused ? 0.62 : 0); }, [paused, lid]);

  // A hand on the big button: goggles down, ready to dive.
  useEffect(() => {
    const section = stage.current!.closest("section")!;
    const near = (on: number) => (e: Event) => { if ((e.target as Element).closest?.("[data-dive]")) goggles.set(on); };
    const list = [["pointerover", near(1)], ["focusin", near(1)], ["pointerout", near(0)], ["focusout", near(0)]] as const;
    list.forEach(([type, f]) => section.addEventListener(type, f));
    return () => list.forEach(([type, f]) => section.removeEventListener(type, f));
  }, [goggles]);

  useEffect(() => {
    if (!line) return;
    const talk = setInterval(() => mouth.set(0.15 + Math.random() * 0.75), 110);
    const quiet = setTimeout(() => { clearInterval(talk); mouth.set(0); }, 1300);
    const gone = setTimeout(() => setLine(null), 3200);
    return () => { clearInterval(talk); clearTimeout(quiet); clearTimeout(gone); mouth.set(0); };
  }, [line, mouth]);

  const tell = (box: HTMLElement) => {
    const s = say(now.current.file, Math.min(1, now.current.t), 0.5 + 0.5 * Math.sin(now.current.time * 1.4));
    for (const key of ["name", "percent", "left", "right", "going"] as const) {
      const at = box.querySelector(`[data-f=${key}]`)!;
      if (at.textContent !== s[key]) at.textContent = s[key];
    }
    box.querySelector<HTMLElement>("[data-f=bar]")!.style.transform = `scaleX(${s.bar})`;
  };
  /** Shows how far every part has come; with a side given, only the feathers of that wing. */
  const fill = (box: HTMLElement, side?: number) => {
    const n = now.current, at = parts(Math.min(1, n.t));
    box.querySelectorAll<SVGPathElement>("[data-part]").forEach((p) => {
      const i = +p.dataset.part!;
      if ((side !== undefined && i >> 4 !== side) || n.shown[i] === at[i]) return;
      n.shown[i] = at[i]!;
      p.style.clipPath = filled(at[i]!, i % 16);
    });
  };

  /** The finished file falls into the app below, and he catches the next one. */
  const deliver = async (box: HTMLElement) => {
    const n = now.current;
    n.busy = true;
    setDone(true);
    const { animate } = await engine();
    await new Promise((ok) => setTimeout(ok, 1500));
    animate(hop, [0, -38, 0], { duration: 1.25, times: [0, 0.35, 1], ease: ["easeOut", "easeInOut"] });
    animate(card.turn, 9, { duration: 0.55, ease: "easeIn" });
    animate(card.opacity, 0, { duration: 0.18, delay: 0.36 });
    await animate(card.y, 300, { duration: 0.55, ease: [0.5, 0, 0.95, 0.5] });
    n.file = (n.file + 1) % FILES.length;
    n.t = 0;
    setDone(false);
    fill(box); tell(box);
    card.y.set(-70); card.x.set(150); card.turn.set(-14);
    animate(card.opacity, 1, { duration: 0.2 });
    animate(card.turn, 0, land); animate(card.x, 0, land);
    await animate(card.y, 0, land);
    n.busy = false;
  };

  // The file comes in: smoothly on a computer, in larger pieces and one wing at a time on a phone.
  useEffect(() => {
    if (!awake || !visible || calm || paused) return;
    const phone = !matchMedia("(hover: hover)").matches;
    let last = performance.now(), turn = 0;
    const clock = setInterval(() => {
      const n = now.current, box = stage.current, t = performance.now(), d = Math.min(0.4, (t - last) / 1000);
      last = t;
      if (!box || n.busy) return;
      n.t += d / SECONDS;
      n.time += d;
      turn++;
      fill(box, phone && n.t < 1 ? turn % 2 : undefined);
      if (phone ? turn % 2 : turn % 4 === 0 || n.t >= 1) tell(box);
      if (n.t >= 1) { tell(box); void deliver(box); }
    }, phone ? 160 : 60);
    return () => clearInterval(clock);
  }, [awake, visible, calm, paused]);

  /** Feathers give way to the pointer and spring back. Runs only until they are at rest. */
  const stir = () => {
    const n = now.current, box = stage.current, t = performance.now(), d = Math.min(0.064, (t - n.last) / 1000);
    n.last = t;
    n.frame = 0;
    if (!box) return;
    const lift = (SHOULDER.lift * Math.PI) / 180, cos = Math.cos(lift), sin = Math.sin(lift);
    let moving = false;
    for (let i = 0; i < 32; i++) {
      let want = 0;
      const f = FEATHERS.flight[i % 16]!;
      if (n.pointer) {
        const dx = ((i > 15 ? n.pointer[0] : 400 - n.pointer[0]) - SHOULDER.x) / SHOULDER.scale, dy = (n.pointer[1] - SHOULDER.y) / SHOULDER.scale;
        const px = 96 + dx * cos - dy * sin - f.x, py = 96 + dx * sin + dy * cos - f.y;
        const far = Math.hypot(px, py) / f.l;
        const off = ((Math.atan2(py, px) * 180) / Math.PI - f.turn) / 12;
        if (far > 0.15 && far < 1.1) want = -off * Math.exp(-off * off) * 19;
      }
      n.speed[i] = (n.speed[i]! + (want - n.bend[i]!) * 260 * d) * Math.exp(-7 * d);
      n.bend[i]! += n.speed[i]! * d;
      if (Math.abs(n.speed[i]!) + Math.abs(want - n.bend[i]!) > 0.03) moving = true;
    }
    box.querySelectorAll<SVGGElement>("[data-feather]").forEach((g) => { const i = +g.dataset.feather!; g.setAttribute("transform", `${FEATHERS.flight[i % 16]!.at} rotate(${n.bend[i]!.toFixed(2)})`); });
    if (moving) n.frame = requestAnimationFrame(stir);
  };
  const wake = () => {
    const n = now.current;
    if (n.frame || calm) return;
    n.last = performance.now() - 16;
    n.frame = requestAnimationFrame(stir);
  };
  useEffect(() => { const n = now.current; return () => cancelAnimationFrame(n.frame); }, []);
  const point = (e: React.PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    now.current.pointer = [VIEW.x + ((e.clientX - r.left) / r.width) * VIEW.w, VIEW.y + ((e.clientY - r.top) / r.height) * VIEW.h];
    wake();
  };
  const speak = () => setLine(LINES[(LINES.indexOf(line ?? "") + 1 + Math.floor(Math.random() * 3)) % LINES.length]!);
  const layer = { viewBox, "aria-hidden": true, className: "pointer-events-none absolute inset-0 size-full overflow-visible" };

  return (
    <div ref={stage} className={`relative ${className}`} style={{ aspectRatio: `${VIEW.w}/${VIEW.h}` }} onPointerMove={point} onPointerLeave={() => { now.current.pointer = null; wake(); }}>
      <m.div className="absolute inset-0" style={{ y: fall, scale: shrink }}>
        <m.div className="absolute inset-0" style={{ y: hop }}>
          <div className={`bob absolute inset-0 ${paused || !visible ? "still" : ""}`}>
            <div role="img" aria-label="Baaz, a falcon with flying goggles and a red scarf, carries a file. His wings have thirty-two feathers. Each feather is one part of the file and fills with amber as that part arrives.">
              <Wing side={-1} turn={left} /><Wing side={1} turn={right} />
              <svg {...layer}><Tail /></svg>
            </div>

            <div className="sway absolute top-[79.2%] left-1/2 ml-[calc(var(--w)/-2)] w-(--w) [--w:max(min(250px,100%),74%)] sm:[--w:max(250px,62%)]">
              <m.div style={{ x: card.x, y: card.y, rotate: cardTurn, opacity: card.opacity, originY: 0 }} className="rounded-2xl border border-night-3 bg-night-2 p-3.5 text-moon shadow-window sm:p-4">
                <div className="flex items-center gap-3">
                  <span data-f="name" aria-hidden="true" className="min-w-0 flex-1 truncate text-[14.5px] font-semibold sm:text-[15.5px]">{first.name}</span>
                  <AnimatePresence initial={false} mode="popLayout">
                    {done && <m.span key="done" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={land} className="grid size-7 place-items-center rounded-full bg-amber text-ink"><Check size={17} strokeWidth={3.4} /></m.span>}
                  </AnimatePresence>
                  <span data-f="percent" aria-hidden="true" className="nums font-display text-xl font-bold text-amber sm:text-[22px]">{first.percent}</span>
                  <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Let the falcon go on" : "Pause the falcon"} className="-my-2 -mr-1.5 grid size-10 shrink-0 place-items-center rounded-xl text-moon-2 transition-colors hover:bg-night-3 hover:text-moon motion-reduce:hidden">
                    {paused ? <Play size={17} fill="currentColor" /> : <Pause size={17} fill="currentColor" />}
                  </button>
                </div>
                <div aria-hidden="true">
                  <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-night-3"><div data-f="bar" className="h-full origin-left rounded-full bg-amber" style={{ transform: `scaleX(${first.bar})` }} /></div>
                  <div className="nums mt-2.5 flex justify-between gap-3 text-[13px] text-moon-2"><span data-f="left">{first.left}</span><span data-f="right">{first.right}</span></div>
                  <div data-f="going" className="nums mt-0.5 text-[13px] text-amber-2">{first.going}</div>
                </div>
              </m.div>
            </div>

            <svg {...layer} {...PEN}><g className="pointer-events-auto cursor-pointer" onClick={speak}><Torso /></g></svg>
            <m.div className="pointer-events-none absolute inset-0 will-change-transform" style={{ rotate: lean, ...NECK }}>
              <svg {...layer} {...PEN}><Scarf /></svg>
              <svg {...layer} {...PEN} className={`flutter ${layer.className}`} style={{ transformOrigin: KNOT }}><ScarfEnd /></svg>
              <svg {...layer} {...PEN}><g className="pointer-events-auto cursor-pointer" onClick={speak}><Head x={look.x} y={look.y} goggles={goggles} lid={lid} mouth={mouth} /></g></svg>
            </m.div>
            <AnimatePresence>
              {line && (
                <m.p key={line} aria-hidden="true" initial={{ opacity: 0, scale: 0.5, x: "-50%", y: 16 }} animate={{ opacity: 1, scale: 1, x: "-50%", y: 0 }} exit={{ opacity: 0, scale: 0.7, x: "-50%", y: 8 }} transition={land} className="absolute bottom-[84%] left-1/2 w-max max-w-[280px] origin-bottom rounded-2xl bg-sheet px-4 py-2.5 text-center text-[15px] font-semibold text-ink shadow-window after:absolute after:top-full after:left-1/2 after:-mt-1.5 after:size-3 after:-translate-x-1/2 after:rotate-45 after:bg-sheet">
                  {line}
                </m.p>
              )}
            </AnimatePresence>
          </div>
        </m.div>
      </m.div>
    </div>
  );
}
