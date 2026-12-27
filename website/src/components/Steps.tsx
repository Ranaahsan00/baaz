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
    <ol ref={box} className="relative grid gap-9">
      <span aria-hidden="true" className="absolute top-3 bottom-8 left-[20px] w-1 overflow-hidden rounded-full bg-line"><m.span className="block size-full origin-top bg-amber" style={{ scaleY: at }} /></span>
      {list.map((s, i) => <Step key={s.name} {...s} n={i + 1} from={i / list.length} at={at} />)}
    </ol>
  );
}

function Step({ name, text, n, from, at }: { name: string; text: string; n: number; from: number; at: MotionValue<number> }) {
  const lit = useTransform(at, [from, from + 0.06], [0, 1]);
  const backgroundColor = useTransform(lit, [0, 1], ["#171b26", "#ffb020"]), color = useTransform(lit, [0, 1], ["#ffb020", "#171b26"]), scale = useTransform(lit, [0, 0.5, 1], [1, 1.22, 1]);
  return (
    <li className="relative grid grid-cols-[auto_1fr] gap-x-5">
      <m.span aria-hidden="true" style={{ backgroundColor, color, scale }} className="nums grid size-11 place-items-center rounded-full font-display text-lg font-bold">{n}</m.span>
      <div className="pt-1.5">
        <h3 className="text-[1.35rem] leading-tight font-bold tracking-tight">{name}</h3>
        <p className="mt-1.5 max-w-[60ch] text-ink-2">{text}</p>
      </div>
    </li>
  );
}
