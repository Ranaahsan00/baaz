"use client";

import { RotateCcw } from "lucide-react";
import { useInView, useMotionValue, useMotionValueEvent, useReducedMotionConfig, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useId, useRef, useState } from "react";
import { plain } from "@/lib/looks";
import { engine, snap } from "./motion";

const FILE_MB = 2000;
const PER_CONNECTION = 8; // Mbit/s that the pretend server allows each one
const LINES = [10, 25, 50, 100, 300];

const seconds = (mbit: number) => (FILE_MB * 8) / mbit;
const say = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")} s` : `${Math.round(s)} s`);

/** An ordinary download beside Baaz, on the visitor's own line. Shows what more connections do, and do not do. */
export function Race() {
  const [parts, setParts] = useState(8);
  const [line, setLine] = useState(100);
  const [round, setRound] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const here = useInView(box, { amount: 0.55 });
  const calm = useReducedMotionConfig();
  const id = useId();

  const one = Math.min(line, PER_CONNECTION), many = Math.min(line, PER_CONNECTION * parts);
  const full = many === line, ratio = one / many;
  const quick = useMotionValue(1), slow = useMotionValue(PER_CONNECTION / 64);
  const time = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (calm) { quick.set(1); slow.set(ratio); return; }
    if (!here) return;
    let gone = false;
    const running: { stop: () => void }[] = [];
    quick.set(0); slow.set(0);
    void engine().then(({ animate }) => {
      if (gone) return;
      running.push(animate(slow, ratio, { duration: 2.8, delay: 0.3, ease: "linear" }), animate(quick, 1, { duration: 2.8, delay: 0.3, ease: "linear" }));
    });
    return () => { gone = true; running.forEach((a) => a.stop()); };
  }, [here, calm, ratio, parts, line, round, quick, slow]);

  useMotionValueEvent(quick, "change", (v) => { if (time.current) time.current.textContent = say(seconds(many) * v); });

  return (
    <div ref={box} className="glass rounded-3xl p-6 sm:p-8 lg:p-12">
      <div className="grid gap-8">
        <Lane name={`Baaz, ${parts} connection${parts > 1 ? "s" : ""}`} time={<span ref={time}>{say(seconds(many))}</span>} part={quick} strong />
        <Lane name="Browser, 1 connection" time={say(seconds(one))} part={slow} />
      </div>
      <div className="mt-12 grid gap-x-16 gap-y-8 border-t border-line pt-8 lg:grid-cols-2">
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <label htmlFor={id} className="font-semibold">Connections</label>
            <output htmlFor={id} className="text-[24px] leading-8 font-semibold">{parts}</output>
          </div>
          <input id={id} type="range" min={1} max={16} value={parts} onChange={(e) => setParts(+e.target.value)} className="slider mt-2 w-full" style={{ "--at": `${((parts - 1) / 15) * 100}%` } as React.CSSProperties} />
        </div>
        <fieldset>
          <legend className="font-semibold">Your internet line</legend>
          <div className="mt-4 flex w-fit flex-wrap rounded-2xl bg-control p-1">
            {LINES.map((l) => (
              <label key={l} className={`nums relative flex h-10 cursor-pointer items-center rounded-xl px-4 text-[15px] font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue max-sm:px-3 ${line === l ? "text-night" : "text-ink-2 hover:text-ink"}`}>
                <input type="radio" name="line" value={l} checked={line === l} onChange={() => setLine(l)} className="sr-only" />
                {line === l && <m.span layoutId="line" transition={snap} className="absolute inset-0 rounded-xl bg-ink" />}
                <span className="relative">{l}<span className="max-sm:sr-only"> Mbps</span></span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="mt-8 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <p className="min-h-12 max-w-[64ch] flex-1 basis-72 text-[15px] leading-6 text-ink-3" aria-live="polite">
          {full && parts > 1 ? "Your line is full. No download manager can go past it, whatever it promises." : "A 2 GB file from a server that gives each connection 8 Mbps. Move the slider, or choose your line."}
        </p>
        <button type="button" onClick={() => setRound(round + 1)} className={`${plain} h-12 rounded-xl px-4 text-[15px] motion-reduce:hidden`}><RotateCcw size={16} /> Run it again</button>
      </div>
    </div>
  );
}

function Lane({ name, time, part, strong }: { name: string; time: React.ReactNode; part: MotionValue<number>; strong?: boolean }) {
  return (
    <div>
      <p className="flex items-end justify-between gap-4">
        <span className={strong ? "font-semibold" : "text-ink-2"}>{name}</span>
        <span className={`whitespace-nowrap ${strong ? "text-[clamp(2rem,4.4vw,3.5rem)] leading-none font-semibold tracking-[-.04em]" : "nums text-ink-2"}`}>{time}</span>
      </p>
      <div aria-hidden="true" className={`mt-4 overflow-hidden rounded-full bg-track ${strong ? "h-4" : "h-2"}`}><m.div className={`h-full w-full origin-left ${strong ? "bg-blue" : "bg-ink-3"}`} style={{ scaleX: part }} /></div>
    </div>
  );
}
