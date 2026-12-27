"use client";

import { useReducedMotionConfig, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { Tortoise } from "./Falcon";
import { usePass } from "./motion";

/** The tortoise gets to the end of every page too, just as its reader does. */
export function Straggler() {
  const box = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionConfig();
  const passed = usePass(box, "start end", "start 0.35");
  const x = useTransform(passed, (v) => `calc((100vw - 190px) * ${(calm ? 0.82 : -0.2 + 1.02 * v).toFixed(4)})`);
  const walk = useTransform(passed, (v) => v * 42);
  return (
    <div ref={box} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full h-[70px] overflow-x-clip">
      <m.div style={{ x }} className="absolute -bottom-[3px] w-[118px] sm:w-[132px]"><Tortoise walk={walk} className="block w-full" /></m.div>
    </div>
  );
}
