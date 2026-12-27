"use client";

import { ArrowDown, MousePointerClick } from "lucide-react";
import { AnimatePresence, useReducedMotionConfig, useScroll, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { land } from "./motion";

const SET = "/shots/home-1240.webp 1240w, /shots/home.webp 2480w", SIZES = "min(100vw, 1240px)";

/** The real screens of the app, running on pretend downloads. They load only
 *  when a good part of the window has come up, or on a tap where the browser is
 *  told to save data; until then a picture of them stands in. The window lies
 *  back at first and stands up as it comes closer. Wheel and finger go on moving
 *  the page until somebody clicks: nobody should get stuck in here on the way down. */
export function DemoFrame({ title, lang = "en" }: { title: string; lang?: "en" | "ur" }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const [used, setUsed] = useState(false);
  const [inside, setInside] = useState(false);
  const calm = useReducedMotionConfig();
  const { scrollYProgress } = useScroll({ target: box, offset: ["start end", "start 0.16"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [calm ? 0 : 24, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [calm ? 1 : 0.9, 1]);

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      seen.disconnect();
      if (!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) setNear(true);
    }, { threshold: 0.35 });
    seen.observe(box.current!);
    // A click inside the frame reaches this page only as "the focus went there".
    const left = () => { if (document.activeElement === frame.current) setUsed(true); };
    addEventListener("blur", left);
    return () => { seen.disconnect(); removeEventListener("blur", left); };
  }, []);

  // Whoever scrolls the demo away, or touches the page beside it, is done with it. A mouse only has to leave.
  useEffect(() => {
    if (!inside) return;
    const gone = new IntersectionObserver(([e]) => { if (e!.intersectionRatio < 0.3) setInside(false); }, { threshold: 0.3 });
    gone.observe(box.current!);
    const beside = (e: PointerEvent) => { if (!box.current!.contains(e.target as Node)) setInside(false); };
    addEventListener("pointerdown", beside);
    return () => { gone.disconnect(); removeEventListener("pointerdown", beside); };
  }, [inside]);

  // The first click opens the demo and also presses what lies under it.
  const enter = (e: React.MouseEvent<HTMLElement>) => {
    const f = frame.current;
    if (!f || !ready) return;
    const k = f.offsetWidth / e.currentTarget.clientWidth;
    const under = f.contentDocument?.elementFromPoint(e.nativeEvent.offsetX * k, e.nativeEvent.offsetY * k);
    under?.closest<HTMLElement>("a, button, input, select, textarea, [tabindex]")?.focus({ preventScroll: true });
    under?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    setUsed(true);
    setInside(true);
  };

  // The picture stays until the app has really drawn its first screen, however slow the phone is.
  const loaded = () => {
    const drawn = frame.current?.contentDocument?.getElementById("root")?.childElementCount;
    setTimeout(drawn ? () => setReady(true) : loaded, drawn ? 350 : 120);
  };

  return (
    <div ref={box} className="relative" onClick={() => setNear(true)}>
      {/* On a computer this picture is the largest thing of the first screen. */}
      <link rel="preload" as="image" href="/shots/home-1240.webp" imageSrcSet={SET} imageSizes={SIZES} media="(min-width: 768px)" fetchPriority="high" />
      <m.div style={{ rotateX, scale, transformPerspective: 1500, originY: 0 }} className="overflow-hidden rounded-[22px] bg-night shadow-window ring-1 ring-night-3 max-md:mx-auto max-md:max-w-[400px] max-md:rounded-[34px] max-md:p-2.5">
        <div className="flex h-10 items-center gap-2.5 px-4 text-[13px] font-semibold text-moon-2 max-md:hidden" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/mark.svg" alt="" width={17} height={17} /> Baaz
          <span className="ml-auto flex gap-2"><i className="size-2.5 rounded-full bg-night-3" /><i className="size-2.5 rounded-full bg-night-3" /><i className="size-2.5 rounded-full bg-night-3" /></span>
        </div>
        <div className="relative overflow-hidden bg-paper max-md:aspect-[380/720] max-md:rounded-[26px] md:h-[720px]" onPointerLeave={(e) => e.pointerType !== "touch" && setInside(false)}>
          <picture>
            <source media="(max-width: 767px)" srcSet="/shots/phone-home.webp" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/shots/home-1240.webp" srcSet={SET} sizes={SIZES} alt="The Baaz dashboard: total speed, downloads in progress with a wing that fills up, and a chart of the last days" className="absolute inset-0 size-full object-cover object-top-left" />
          </picture>
          {near && (
            <iframe
              ref={frame} src={`/demo/index.html?lang=${lang}&theme=light`} title={title} onLoad={loaded}
              className={`absolute top-0 left-0 size-full origin-top-left border-0 transition-opacity duration-500 md:h-[116%] md:w-[116%] md:scale-[.8621] ${ready ? "opacity-100" : "opacity-0"}`}
            />
          )}
          {near && !inside && <div aria-hidden="true" onClick={enter} className="absolute inset-0 cursor-pointer" />}
        </div>
      </m.div>
      <AnimatePresence>
        {ready && !used && (
          <m.p
            key="try" aria-hidden="true" initial={{ opacity: 0, scale: 0.6, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ ...land, delay: 0.4 }}
            className="pointer-events-none absolute -bottom-5 left-1/2 max-md:-bottom-8 -ml-[112px] flex h-11 w-[224px] items-center justify-center gap-2.5 rounded-full bg-amber text-[15px] font-semibold text-ink shadow-window"
          >
            <MousePointerClick size={19} /> This is live. Try it.
          </m.p>
        )}
        {inside && (
          <m.a
            key="back" href="#demo" onClick={() => setInside(false)} initial={{ opacity: 0, scale: 0.6, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.6 }} transition={land}
            className="absolute -bottom-8 left-1/2 -ml-[112px] flex h-11 w-[224px] items-center justify-center gap-2.5 rounded-full bg-night text-[15px] font-semibold text-moon shadow-window ring-1 ring-night-3 pointer-fine:hidden"
          >
            Back to the page <ArrowDown size={19} className="text-amber" />
          </m.a>
        )}
      </AnimatePresence>
    </div>
  );
}
