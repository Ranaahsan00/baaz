"use client";

import { Check, Download, Pause, Play, X } from "lucide-react";
import { AnimatePresence, useAnimationFrame, useInView, useMotionValue, useReducedMotionConfig, useTransform, type MotionValue } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { Art, land, Live, snap } from "./motion";

/** blur: how much less there is to see at this quality, in pixels. */
const LIST = [
  { label: "4K", detail: "2160p, MP4", size: "1.48 GB", blur: 0 },
  { label: "1440p", detail: "MP4", size: "790 MB", blur: 0.5 },
  { label: "1080p", detail: "MP4", size: "412 MB", blur: 1 },
  { label: "720p", detail: "MP4", size: "238 MB", blur: 2.2 },
  { label: "480p", detail: "MP4", size: "121 MB", blur: 4 },
  { label: "MP3", detail: "Only sound, 320 kbps", size: "24 MB", blur: 0 },
];
const SOUND = 5;

function Projector({ each }: { each: (d: number) => void }) {
  useAnimationFrame((_, d) => each(Math.min(d, 64) / 1000));
  return null;
}

/** What the extension does on a page with a video, to try out. The picture is as sharp as the quality under the pointer. */
export function QualityDemo() {
  const [open, setOpen] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);
  const [part, setPart] = useState(0);
  const [near, setNear] = useState(0);
  const [plays, setPlays] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { amount: 0.4 });
  const once = useInView(box, { amount: 0.6, once: true });
  const calm = useReducedMotionConfig();
  const touched = useRef(false);
  const time = useMotionValue(0);
  const clock = useTransform(time, (t) => { const s = 188 + Math.floor(t); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} / 9:12`; });
  const played = useTransform(time, (t) => (188 + t) / 552);

  useEffect(() => {
    if (picked === null || part >= 1) return;
    const t = setTimeout(() => setPart((p) => Math.min(1, p + 0.07)), 110);
    return () => clearTimeout(t);
  }, [picked, part]);

  // The first time somebody comes by, the picture gets sharper row by row.
  useEffect(() => {
    if (!once || calm) return;
    const list = [4, 3, 2, 1, 0].map((i, k) => setTimeout(() => { if (!touched.current) setNear(i); }, 350 + k * 520));
    return () => list.forEach(clearTimeout);
  }, [once, calm]);

  const point = (i: number) => { touched.current = true; setNear(i); };
  const pick = (i: number) => { point(i); setPicked(i); setPart(0); };
  const item = picked === null ? null : LIST[picked]!;
  const sound = near === SOUND;

  return (
    <div ref={box} className="relative isolate h-[500px] overflow-hidden rounded-[26px] bg-night shadow-window sm:h-[470px]">
      {seen && plays && !calm && <Projector each={(d) => time.set((time.get() + d) % 360)} />}
      <m.div initial={false} animate={{ filter: `blur(${LIST[near]!.blur}px)` }} transition={{ duration: 0.35 }} className="absolute -inset-3">
        <Art><Scene time={time} /></Art>
      </m.div>
      <AnimatePresence>
        {sound && (
          <m.div key="sound" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="absolute inset-0 flex items-end gap-[1.2%] bg-night/90 px-[5%] pb-24">
            {Array.from({ length: 30 }, (_, i) => <i key={i} className="equal h-[64%] flex-1 origin-bottom rounded-full bg-amber" style={{ animationDelay: `${-((i * 0.37) % 1.3)}s`, animationDuration: `${0.55 + ((i * 7) % 5) * 0.11}s` }} />)}
          </m.div>
        )}
      </AnimatePresence>

      <m.span key={near} aria-hidden="true" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={snap} className="nums absolute top-4 left-4 rounded-lg bg-night/85 px-2.5 py-1 text-[14px] font-bold text-amber sm:top-5 sm:left-5">{sound ? "Sound only" : LIST[near]!.label}</m.span>

      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-night/80 to-transparent px-4 pt-10 pb-3 sm:px-5">
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-moon/25"><m.div className="h-full origin-left bg-amber" style={{ scaleX: played }} /></div>
        <div className="mt-1.5 flex items-center gap-1">
          <button type="button" onClick={() => setPlays(!plays)} aria-label={plays ? "Pause the picture" : "Play the picture"} className="-ml-2.5 grid size-10 place-items-center rounded-lg text-moon hover:bg-moon/15">{plays ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
          <span aria-hidden="true" className="nums text-[13px] font-medium text-moon/90"><Live value={clock} /></span>
        </div>
      </div>

      <div className="absolute top-3 right-3 w-[min(318px,calc(100%-24px))] max-sm:top-[62px] sm:top-4 sm:right-4">
        <AnimatePresence mode="popLayout" initial={false}>
          {!open ? (
            <m.button
              key="button" type="button" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={snap} whileTap={{ scale: 0.94 }}
              onClick={() => { setOpen(true); setPicked(null); }} className="ml-auto flex h-11 origin-top-right items-center gap-2 rounded-xl bg-amber px-4 text-[15px] font-semibold text-ink hover:bg-amber-2"
            >
              <Download size={18} strokeWidth={2.4} /> Download
            </m.button>
          ) : (
            <m.section
              key="list" aria-label="Video qualities" layout initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={land} style={{ borderRadius: 18 }}
              className="origin-top-right overflow-hidden bg-sheet text-ink shadow-window"
            >
              <m.header layout="position" className="flex items-center gap-2 py-2 pr-2 pl-4">
                <b className="min-w-0 flex-1 truncate text-[15px]">Falcons of the Karakoram</b>
                <button type="button" aria-label="Close the list" onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-lg text-ink-2 hover:bg-paper"><X size={18} /></button>
              </m.header>
              {item ? (
                <m.div key="going" layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-t border-line p-4" aria-live="polite">
                  <p className={`flex items-center gap-2 text-[15px] font-semibold ${part < 1 ? "" : "text-good"}`}>{part < 1 ? <Download size={18} strokeWidth={2.4} /> : <Check size={18} strokeWidth={2.8} />} {part < 1 ? `${item.label} is on its way to Baaz` : `${item.label} is on your disk`}</p>
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-sand"><m.div className="h-full origin-left rounded-full bg-amber" initial={{ scaleX: 0 }} animate={{ scaleX: part }} transition={{ duration: 0.14, ease: "linear" }} /></div>
                  <button type="button" onClick={() => setPicked(null)} className="mt-4 h-11 w-full rounded-xl border border-line text-[15px] font-semibold hover:bg-paper">Choose another quality</button>
                </m.div>
              ) : (
                <m.ul key="all" layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  {LIST.map((q, i) => (
                    <li key={q.label} className="border-t border-line">
                      <button type="button" onClick={() => pick(i)} onPointerEnter={() => point(i)} onFocus={() => point(i)} className="relative flex h-11 w-full items-center gap-3 px-4 text-left text-[15px] focus-visible:-outline-offset-3">
                        {near === i && <m.span layoutId="quality" transition={snap} className="absolute inset-0 bg-amber" />}
                        <b className="relative w-14">{q.label}</b>
                        <span className={`relative min-w-0 flex-1 truncate transition-colors duration-300 ${near === i ? "" : "text-ink-2"}`}>{q.detail}</span>
                        <span className="nums relative">{q.size}</span>
                      </button>
                    </li>
                  ))}
                </m.ul>
              )}
            </m.section>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

const FAR = "M0 470 90 392l62 44 104-122 78 92 70-54 118 132 96-88 92 66 110-140 140 148v240H0Z";
const SNOW = "m256 314 40 47-24 8-18-20-20 22-26-6Zm564 8 44 52-28 8-20-24-22 28-24-6Z";
const CLOSE = "M0 540 120 470l96 52 128-84 116 90 150-70 130 62 116-74 104 94v90H0Z";

/** The pretend video: falcons over the mountains at first light, with the camera moving along. */
function Scene({ time }: { time: MotionValue<number> }) {
  const slow = useTransform(time, (t) => `${-((t * 0.5) % 50)}%`), quick = useTransform(time, (t) => `${-((t * 1.3) % 50)}%`);
  const x = useTransform(time, (t) => `${24 + 7 * Math.sin(t * 0.32)}%`), y = useTransform(time, (t) => `${26 + 7 * Math.sin(t * 0.55 + 1)}%`), rotate = useTransform(time, (t) => 7 * Math.cos(t * 0.55 + 1));
  const layer = (d: string, fill: string, more?: React.ReactNode) => [0, 1].map((k) => <svg key={k} viewBox="0 0 960 620" preserveAspectRatio="none" className="-ml-px block h-full w-[calc(50%+1px)] shrink-0"><path d={d} fill={fill} />{more}</svg>);
  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-[linear-gradient(#1c2740,#7a5a55_55%,#f0a24a_80%)]">
      <i className="absolute top-[60%] left-[22%] aspect-square w-[13%] rounded-full bg-[#ffe2ab] shadow-[0_0_70px_30px_rgb(255_200_110/45%)]" />
      <m.div className="absolute inset-y-0 left-0 flex w-[200%] will-change-transform" style={{ x: slow }}>{layer(FAR, "#4a3a4a", <path d={SNOW} fill="#ffe9c7" opacity={0.85} />)}</m.div>
      <m.div className="absolute w-[21%] will-change-transform" style={{ left: x, top: y, rotate }}><Bird time={time} /></m.div>
      <div className="absolute top-[16%] left-[8%] w-[6%]"><Bird time={time} late={0.6} /></div>
      <div className="absolute top-[23%] left-[14.5%] w-[4.4%]"><Bird time={time} late={1.3} /></div>
      <m.div className="absolute inset-y-0 left-0 flex w-[200%] will-change-transform" style={{ x: quick }}>{layer(CLOSE, "#231d2c")}</m.div>
    </div>
  );
}

function Bird({ time, late = 0 }: { time: MotionValue<number>; late?: number }) {
  // Three beats of the wings, then a long glide.
  const d = useTransform(time, (t) => {
    const k = (t + late) % 4.2, f = k < 1.5 ? Math.sin(k * Math.PI * 4) : 0.25 + 0.1 * Math.sin(k * 2);
    return `M-44 ${(-4 - f * 20).toFixed(1)}Q-20 ${(-16 - f * 4).toFixed(1)} 0 -2Q20 ${(-16 - f * 4).toFixed(1)} 44 ${(-4 - f * 20).toFixed(1)}Q22 ${(1 - f * 3).toFixed(1)} 6 9L0 16L-6 9Q-22 ${(1 - f * 3).toFixed(1)} -44 ${(-4 - f * 20).toFixed(1)}Z`;
  });
  return <svg viewBox="-46 -30 92 60" className="block w-full overflow-visible"><m.path d={d} fill="#171b26" /></svg>;
}
