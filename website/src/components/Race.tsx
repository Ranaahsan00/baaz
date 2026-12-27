"use client";

import { RotateCcw } from "lucide-react";
import { useAnimationFrame, useInView, useMotionValue, useMotionValueEvent, useReducedMotionConfig, useSpring, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useId, useRef, useState } from "react";
import { Falcon, Tortoise } from "./Falcon";
import { Art, engine, land, snap } from "./motion";
import { WingArt } from "./Wing";

const FILE_MB = 2000;
const PER_CONNECTION = 8; // Mbit/s that the pretend server allows each one
const LINES = [10, 25, 50, 100, 300];

const seconds = (mbit: number) => (FILE_MB * 8) / mbit;
const say = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")} s` : `${Math.round(s)} s`);

function Legs({ each }: { each: (d: number) => void }) {
  useAnimationFrame((_, d) => each(Math.min(d, 64) / 1000));
  return null;
}

/** An ordinary download against Baaz, on the visitor's own line. Shows what more connections do, and do not do. */
export function Race() {
  const [parts, setParts] = useState(8);
  const [line, setLine] = useState(100);
  const [round, setRound] = useState(0);
  const [touched, setTouched] = useState(false);
  const [stage, setStage] = useState<"ready" | "running" | "won">("won");
  const box = useRef<HTMLDivElement>(null);
  const here = useInView(box, { amount: 0.55 });
  const calm = useReducedMotionConfig();
  const id = useId();

  const one = Math.min(line, PER_CONNECTION), many = Math.min(line, PER_CONNECTION * parts);
  const full = many === line, ratio = one / many;
  const falcon = useMotionValue(1), tortoise = useMotionValue(PER_CONNECTION / 64);
  const flap = useMotionValue(0), walk = useMotionValue(0);
  const goggles = useSpring(0, { stiffness: 300, damping: 22 });
  const time = useRef<HTMLSpanElement>(null);
  const clock = useRef(0);

  useEffect(() => {
    if (calm) { falcon.set(1); tortoise.set(ratio); return; }
    if (!here) return;
    let gone = false;
    const running: { stop: () => void }[] = [];
    setStage("ready");
    falcon.set(0); tortoise.set(0); goggles.set(1);
    void engine().then(async ({ animate }) => {
      await new Promise((ok) => setTimeout(ok, 420));
      if (gone) return;
      setStage("running");
      const slow = animate(tortoise, ratio, { duration: 3.6, ease: "linear" });
      const fast = animate(falcon, 1, { duration: 3.6, ease: "linear" });
      running.push(slow, fast);
      await fast;
      if (gone) return;
      setStage("won");
      goggles.set(0);
      running.push(animate(tortoise, Math.min(1, ratio * 1.35), { duration: 2.6, ease: "linear" }));
    });
    return () => { gone = true; running.forEach((a) => a.stop()); };
  }, [here, calm, ratio, parts, line, round, falcon, tortoise, goggles]);

  useMotionValueEvent(falcon, "change", (v) => { if (time.current) time.current.textContent = say(seconds(many) * v); });

  const legs = (d: number) => {
    clock.current += d;
    flap.set(stage === "won" ? Math.sin(clock.current * 9) * 14 : Math.sin(clock.current * 24) * 42);
    if (tortoise.get() < 1) walk.set(clock.current * 7);
  };

  return (
    <div ref={box} className="rounded-[30px] border border-night-3 bg-night-2 p-5 sm:p-8 lg:px-12 lg:py-9">
      {here && !calm && stage !== "ready" && <Legs each={legs} />}
      <div className="grid items-center gap-x-14 gap-y-8 lg:grid-cols-[.72fr_1fr]">
        <div className="mx-auto aspect-[380/398] w-full max-w-[262px] max-sm:max-w-[220px]">
          <Art><WingArt still fill={Array.from({ length: 16 }, (_, i) => (i < parts ? 1 : 0))} className="size-full [&_[data-part]]:transition-[clip-path] [&_[data-part]]:duration-500" /></Art>
        </div>
        <div>
          <div className="flex items-end justify-between gap-4">
            <label htmlFor={id} className="text-lg font-semibold">Connections</label>
            <output htmlFor={id} className="nums font-display text-5xl leading-none font-bold text-amber">
              <m.span key={parts} initial={touched && { y: -14, opacity: 0.2 }} animate={{ y: 0, opacity: 1 }} transition={snap} className="inline-block">{parts}</m.span>
            </output>
          </div>
          <input id={id} type="range" min={1} max={16} value={parts} onChange={(e) => { setTouched(true); setParts(+e.target.value); }} className="slider mt-4 w-full" style={{ "--at": `${((parts - 1) / 15) * 100}%` } as React.CSSProperties} />
          <fieldset className="mt-5">
            <legend className="mb-2.5 text-lg font-semibold">Your internet line</legend>
            <div className="flex flex-wrap gap-2">
              {LINES.map((l) => (
                <label key={l} className={`nums relative cursor-pointer rounded-xl border border-night-3 px-3.5 py-2.5 text-[15px] font-medium transition-colors has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-amber ${line === l ? "text-ink" : "text-moon-2 hover:border-moon-2"}`}>
                  <input type="radio" name="line" value={l} checked={line === l} onChange={() => setLine(l)} className="sr-only" />
                  {line === l && <m.span layoutId="line" transition={snap} className="absolute -inset-px rounded-xl bg-amber" />}
                  <span className="relative">{l} Mbps</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="mt-5 min-h-12 text-[15px] leading-relaxed text-moon-2" aria-live="polite">
            {full && parts > 1 ? "Your line is full. No download manager can go past it, whatever it promises." : "A 2 GB file from a server that gives each connection 8 Mbps. Move the slider, or choose your line."}
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-5 border-t border-night-3 pt-6">
        <Lane name="Browser, 1 connection" time={say(seconds(one))} part={tortoise} size={92}>
          <Tortoise walk={walk} className="w-full" />
        </Lane>
        <Lane name={`Baaz, ${parts} connection${parts > 1 ? "s" : ""}`} time={<span ref={time}>{say(seconds(many))}</span>} part={falcon} size={80} strong>
          <m.div initial={false} animate={stage === "running" ? { rotate: 14, y: -9 } : { rotate: 0, y: 0 }} transition={land}>
            <Falcon windy={stage === "running"} goggles={goggles} brow={0.7} wings={stage === "won" ? { raise: 128, spread: 0.8, flap } : { raise: 95, spread: 1, flap }} className="w-full" />
          </m.div>
        </Lane>
      </div>
      <button type="button" onClick={() => setRound(round + 1)} className="mt-6 inline-flex h-12 items-center gap-2.5 rounded-xl border border-night-3 px-5 font-semibold transition-colors hover:border-moon-2 motion-reduce:hidden">
        <RotateCcw size={18} className="text-amber" /> Race again
      </button>
    </div>
  );
}

function Lane({ name, time, part, size, strong, children }: { name: string; time: React.ReactNode; part: MotionValue<number>; size: number; strong?: boolean; children: React.ReactNode }) {
  const x = useTransform(part, (v) => `calc((100cqw - ${size + 18}px) * ${v.toFixed(4)})`);
  const scaleX = useTransform(part, (v) => Math.max(0.03, v));
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 max-[299px]:text-[14px]">
        <span className={strong ? "font-semibold sm:text-lg" : "text-moon-2"}>{name}</span>
        <span className={`nums whitespace-nowrap ${strong ? "font-display text-[1.4rem] leading-none font-bold text-amber max-[299px]:text-[1.1rem] sm:text-[1.7rem]" : "text-moon-2"}`}>{time}</span>
      </p>
      <div aria-hidden="true" className="@container relative h-[104px]">
        <div className="absolute inset-x-0 bottom-0 h-2.5 overflow-hidden rounded-full bg-night-3"><m.div className={`h-full origin-left rounded-full ${strong ? "bg-amber" : "bg-moon-2"}`} style={{ scaleX }} /></div>
        <i className="absolute right-0 bottom-2.5 h-[78px] w-3 rounded-t-[3px] bg-[repeating-conic-gradient(var(--color-moon)_0_25%,var(--color-ink)_0_50%)] bg-size-[12px_12px]" />
        <m.div className="absolute bottom-2 left-0 will-change-transform" style={{ x, width: size }}><Art>{children}</Art></m.div>
      </div>
    </div>
  );
}
