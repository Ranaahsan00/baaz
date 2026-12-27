"use client";

import { MoveHorizontal } from "lucide-react";
import { useMotionTemplate, useMotionValue, useReducedMotionConfig, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef } from "react";
import { below, fetchSoon, useNear, usePass } from "./motion";

const REST = 46;
const SIZES = "(max-width: 1023px) 86vw, 630px";

/** The same screen by day and by night. The seam between the two follows the hand. */
export function LightDark({ className = "" }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionConfig(), near = useNear();
  const want = useMotionValue(REST);
  const at = useSpring(want, { stiffness: 260, damping: 28 });
  const clipPath = useMotionTemplate`inset(0 0 0 ${at}%)`, x = useMotionTemplate`${at}%`;
  const phoneY = useTransform(usePass(box, "start end", "end start"), [0, 1], calm ? [0, 0] : [90, -70]);

  // The night comes in from the right as the picture arrives.
  useEffect(() => {
    if (!near || calm || !below(box.current!, 1)) return;
    at.jump(100);
    const seen = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { want.set(100.01); want.set(REST); seen.disconnect(); } }, { threshold: 0.45 });
    seen.observe(box.current!);
    const far = fetchSoon(box.current!);
    return () => { far(); seen.disconnect(); };
  }, [near, calm, at, want]);

  return (
    <div ref={box} className={`relative pr-[9%] pb-[7%] ${className}`}>
      <div className="relative overflow-hidden rounded-[18px] bg-paper shadow-window ring-1 ring-night-3/30">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/shots/home-1240.webp" srcSet="/shots/home-1240.webp 1240w, /shots/home.webp 2480w" sizes={SIZES} alt="Baaz on a computer in its light look" width={2480} height={1440} loading="lazy" className="block h-auto w-full" />
        <m.img src="/shots/home-dark-1240.webp" srcSet="/shots/home-dark-1240.webp 1240w, /shots/home-dark.webp 2480w" sizes={SIZES} alt="The same screen in the dark look" width={2480} height={1440} loading="lazy" className="absolute inset-0 size-full" style={{ clipPath }} />
        <input
          type="range" min={0} max={100} defaultValue={REST} aria-label="More of the light look, or more of the dark one"
          onChange={(e) => want.set(+e.target.value)} className="peer absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
        />
        <m.span aria-hidden="true" style={{ x }} className="pointer-events-none absolute inset-0 before:absolute before:inset-y-0 before:-left-0.5 before:w-1 before:bg-amber peer-focus-visible:[&>span]:outline-3 peer-focus-visible:[&>span]:outline-offset-3 peer-focus-visible:[&>span]:outline-ember">
          <span className="absolute top-1/2 left-0 grid size-13 -translate-1/2 place-items-center rounded-full bg-amber text-ink shadow-window"><MoveHorizontal size={24} strokeWidth={2.4} /></span>
        </m.span>
      </div>
      <m.div style={{ y: phoneY }} className="pointer-events-none absolute right-0 bottom-0 w-[25%]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/shots/phone-downloads.webp" alt="The list of downloads on an Android phone" width={760} height={1440} loading="lazy" className="block h-auto w-full rounded-[clamp(12px,2vw,26px)] border-[5px] border-night shadow-window" />
      </m.div>
    </div>
  );
}
