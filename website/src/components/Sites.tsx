"use client";

import { useReducedMotionConfig, useScroll, useSpring, useTransform, useVelocity, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { curve } from "./feathers";
import { usePass } from "./motion";

/** Every one of these was really tried with this version. */
const ROWS = [["YouTube", "Instagram", "Vimeo", "SoundCloud", "TED"], ["Facebook", "TikTok", "Dailymotion", "X", "Internet Archive"]];

/** The names go past with the page, one row each way, and lean into it. Nothing moves by itself. */
export function Sites() {
  const box = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionConfig();
  const passed = usePass(box, "start end", "end start");
  const { scrollY } = useScroll();
  const lean = useSpring(useTransform(useVelocity(scrollY), [-2400, 0, 2400], [9, 0, -9]), { stiffness: 220, damping: 26 });
  return (
    <div ref={box} role="group" aria-label="Sites whose videos were tried with Baaz" className="grid gap-2 overflow-clip py-3 sm:gap-4">
      {ROWS.map((names, i) => <Row key={i} names={names} way={i ? 1 : -1} at={passed} lean={lean} calm={!!calm} />)}
    </div>
  );
}

function Row({ names, way, at, lean, calm }: { names: string[]; way: 1 | -1; at: MotionValue<number>; lean: MotionValue<number>; calm: boolean }) {
  // From one end of the row to the other, however long it is on this screen.
  const x = useTransform(at, (v) => { const k = way < 0 ? v : 1 - v; return `calc(${(-100 * k).toFixed(3)}% + ${(100 * k).toFixed(3)}vw)`; });
  return (
    <m.ul style={calm ? undefined : { x, skewX: lean }} className={`flex w-max items-center font-display text-[clamp(3rem,8.4vw,7.6rem)] leading-[1.08] font-bold tracking-[-.04em] ${calm ? "max-w-full flex-wrap px-5" : "will-change-transform"}`}>
      {names.map((name) => (
        <li key={name} className="flex items-center whitespace-nowrap">
          <span className="transition-colors duration-300 hover:text-ember">{name}</span>
          <svg viewBox="0 -16 100 32" aria-hidden="true" className="mx-[.22em] w-[.95em] -rotate-24 text-amber"><path d={curve(98, 26, 2)} fill="currentColor" /></svg>
        </li>
      ))}
    </m.ul>
  );
}
