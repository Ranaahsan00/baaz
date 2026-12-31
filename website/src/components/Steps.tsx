"use client";

import { useSpring, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { useRef } from "react";
import { usePass } from "./motion";

/** Numbered steps on a line that fills up as they are read. */
export function Steps({ list }: { list: { name: string; text: string }[] }) {
  const box = useRef<HTMLOListElement>(null);
  const at = useSpring(usePass(box, "start 0.72", "end 0.5"), { stiffness: 180, damping: 32 });
  return (
    <ol ref={box} className="relative grid gap-8">
      <span aria-hidden="true" className="absolute top-4 bottom-8 left-[19px] w-0.5 overflow-hidden rounded-full bg-track"><m.span className="block size-full origin-top bg-blue" style={{ scaleY: at }} /></span>
      {list.map((s, i) => <Step key={s.name} {...s} n={i + 1} from={i / list.length} at={at} />)}
    </ol>
  );
}

function Step({ name, text, n, from, at }: { name: string; text: string; n: number; from: number; at: MotionValue<number> }) {
  const lit = useTransform(at, [from, from + 0.06], [0, 1]);
  const backgroundColor = useTransform(lit, [0, 1], ["#19202b", "#5aa7ff"]), color = useTransform(lit, [0, 1], ["#f4f7fb", "#0b111a"]);
  return (
    <li className="relative grid grid-cols-[auto_1fr] gap-x-6">
      <m.span aria-hidden="true" style={{ backgroundColor, color }} className="nums grid size-10 place-items-center rounded-full text-[16px] font-semibold">{n}</m.span>
      <div className="pt-1">
        <h3 className="sub">{name}</h3>
        <p className="mt-2 max-w-[56ch] text-ink-2">{text}</p>
      </div>
    </li>
  );
}
