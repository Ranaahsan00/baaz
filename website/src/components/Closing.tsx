"use client";

import { useMotionValueEvent, useReducedMotionConfig, useSpring } from "motion/react";
import { useRef } from "react";
import { filled, PACE, PARTS } from "./feathers";
import { Arrive, Art, Part, Title, usePass } from "./motion";
import { WingArt } from "./Wing";

/** The end of the page: the wing is full by the time the button is reached. `children` is that button. */
export const Closing = ({ children }: { children: React.ReactNode }) => (
  <Part aria-labelledby="ready" className="overflow-x-clip pb-32 [--tall:640px] lg:pb-40"><Last>{children}</Last></Part>
);

function Last({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const calm = useReducedMotionConfig();
  const p = useSpring(usePass(box, "start 0.9", "end 1"), { stiffness: 160, damping: 34 });
  useMotionValueEvent(p, "change", (v) => {
    if (calm) return;
    box.current?.querySelectorAll<SVGElement>("[data-part]").forEach((x, i) => { x.style.clipPath = filled(Math.min(1, v * PACE[i]!), i); });
  });
  return (
    <div ref={box} className="wrap grid items-center gap-x-16 gap-y-12 md:grid-cols-[1fr_1.1fr]">
      <div className="md:order-2">
        <Title id="ready" text="Your next download can finish sooner." className="big max-w-[12ch] text-[clamp(2.5rem,5.2vw,4.5rem)]" />
        <Arrive className="mt-8 grid justify-items-start gap-6">
          {children}
          <p className="text-[15px] leading-6 text-ink-3">Free and open source. No ads, no trial, no account.</p>
        </Arrive>
      </div>
      <div aria-hidden="true" className="aspect-[380/398] w-full max-w-[480px] max-md:max-w-[320px]"><Art><WingArt still fill={Array<number>(PARTS).fill(1)} className="size-full" /></Art></div>
    </div>
  );
}
