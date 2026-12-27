"use client";

import { useMotionValueEvent, useReducedMotionConfig, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { Falcon } from "./Falcon";
import { Art, between, Part, useNear, usePass } from "./motion";
import { Stars } from "./Stars";

const soft = (v: number, a: number, b: number) => { const k = between(v, a, b); return k * k * (3 - 2 * k); };

/**
 * The end of the page. The scrollbar lets the falcon fall: head first, wings
 * folded, up to 320 km/h. Then he opens them and lands on the download button.
 * `children` is that button.
 */
export function Closing({ children }: { children: React.ReactNode }) {
  return <Part aria-labelledby="ready" className="bg-night text-center text-moon [--tall:250svh] motion-reduce:[--tall:760px]"><Dive>{children}</Dive></Part>;
}

function Dive({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const calm = useReducedMotionConfig(), near = useNear();
  // The server draws the end of the story; it only starts from the top once it can be played.
  const [live, setLive] = useState(false);
  useEffect(() => setLive(near && !calm), [near, calm]);
  const p = useSpring(usePass(box, "start start", "end end"), { stiffness: 190, damping: 34, restDelta: 0.0005 });

  const fall = useTransform(p, (v) => {
    // The view falls with him; only at the end does the ground come closer.
    const high = 36 - 9 * soft(v, 0.12, 0.5) - 27 * between(v, 0.5, 0.72) ** 1.6;
    return `${(-high - 3.2 * Math.sin(Math.PI * between(v, 0.72, 0.82))).toFixed(2)}svh`;
  });
  const roll = useTransform(p, (v) => 168 * soft(v, 0.08, 0.17) - 168 * soft(v, 0.56, 0.69));
  const size = useTransform(p, (v) => 0.72 + 0.28 * soft(v, 0.5, 0.75));
  const raise = useTransform(p, (v) => 10 + 122 * soft(v, 0.58, 0.68) - 108 * soft(v, 0.82, 0.92));
  const spread = useTransform(p, (v) => soft(v, 0.57, 0.67) - 0.9 * soft(v, 0.82, 0.92));
  const flap = useTransform(p, (v) => Math.sin(v * 130) * 26 * soft(v, 0.62, 0.66) * (1 - soft(v, 0.76, 0.82)));
  const goggles = useTransform(p, (v) => soft(v, 0.02, 0.09) - soft(v, 0.86, 0.94));
  const speed = (v: number) => 320 * soft(v, 0.09, 0.54);
  const rush = useTransform(p, (v) => soft(v, 0.14, 0.34) * (1 - soft(v, 0.56, 0.7)));
  const gauge = useTransform(p, (v) => soft(v, 0.08, 0.14) * (1 - soft(v, 0.62, 0.7)));
  const name = useTransform(p, (v) => soft(v, 0.72, 0.84)), nameSize = useTransform(name, (v) => 0.8 + 0.2 * v);
  const words = useTransform(p, (v) => soft(v, 0.7, 0.8)), wordsY = useTransform(words, (v) => -44 * (1 - v));
  const press = useTransform(p, (v) => 1 - 0.16 * Math.sin(Math.PI * between(v, 0.715, 0.78)));
  const give = useTransform(press, (v) => (1 - v) * 40);

  const write = (v: number) => { if (number.current) number.current.textContent = String(Math.round(speed(v))).padStart(3, "0"); };
  useMotionValueEvent(p, "change", (v) => { if (live) write(v); });
  useEffect(() => { if (live) write(p.get()); }, [live, p]);

  return (
    <div ref={box} className="motion-safe:h-[250svh] noscript:h-auto!">
      <div className="relative isolate flex flex-col items-center justify-end overflow-clip pt-28 pb-[9svh] motion-safe:sticky motion-safe:top-0 motion-safe:h-svh motion-safe:min-h-[620px]">
        <Art><Stars className="-z-20" /></Art>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[radial-gradient(44%_42%_at_50%_82%,rgb(255_176_32/20%),transparent)]" />
        {live && Array.from({ length: 9 }, (_, i) => <Wind key={i} i={i} p={p} rush={rush} />)}
        <m.p aria-hidden="true" className="nums absolute top-[24%] -z-10 max-sm:top-[49%] short:max-sm:top-[41%] font-display leading-none font-bold text-night-3" style={live ? { opacity: gauge } : { opacity: 0 }}>
          <span ref={number} className="text-[clamp(8rem,34vw,27rem)] tracking-[-.05em]">320</span><span className="absolute top-[86%] right-[.3em] text-[clamp(1.6rem,4vw,3.2rem)] text-moon-2">km/h</span>
        </m.p>
        <m.p lang="ur" dir="rtl" className="absolute inset-x-0 bottom-[30%] -z-10 font-urdu text-[clamp(15rem,46vw,34rem)] leading-none text-night-2" style={live ? { opacity: name, scale: nameSize } : undefined}>باز</m.p>

        <m.h2 id="ready" className="head absolute inset-x-5 top-[14%] mx-auto max-w-[18ch] motion-reduce:static motion-reduce:mb-24" style={live ? { opacity: words, y: wordsY } : undefined}>A falcon in a dive passes 320 km/h. Yours is ready.</m.h2>
        <m.div aria-hidden="true" className="relative z-10 -mb-3 aspect-[400/480] w-[clamp(168px,31svh,290px)]" style={live ? { y: fall, rotate: roll, scale: size, originY: 0.55 } : undefined}>
          <Art>{live ? <Falcon windy goggles={goggles} wings={{ raise, spread, flap }} brow={0.6} className="w-full" /> : <Falcon wings={{ raise: 24, spread: 0.1 }} className="w-full" />}</Art>
        </m.div>
        <m.div style={live ? { scaleY: press, y: give, originY: 1 } : undefined} className="max-sm:w-full max-sm:px-5">{children}</m.div>
        <p className="mt-6 px-5 text-[15.5px] text-moon-2">Free and open source. No ads, no trial, no account.</p>
      </div>
    </div>
  );
}

/** Air that rushes past while he falls. */
function Wind({ i, p, rush }: { i: number; p: ReturnType<typeof useSpring>; rush: ReturnType<typeof useSpring> }) {
  const y = useTransform(p, (v) => `${(((i * 47 + 2000 - v * (900 + (i % 3) * 260)) % 150) - 35).toFixed(1)}svh`);
  const opacity = useTransform(rush, (v) => v * (0.18 + (i % 3) * 0.12));
  return <m.i aria-hidden="true" className="absolute top-0 -z-10 h-[24svh] w-[3px] rounded-full bg-moon" style={{ y, opacity, left: `${7 + ((i * 38.2) % 88)}%` }} />;
}
