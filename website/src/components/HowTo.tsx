"use client";

import { Play } from "lucide-react";
import { AnimatePresence, useMotionValue, useReducedMotionConfig, useSpring } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import type { VIDEO } from "@/content/video";
import { snap, useNear } from "./motion";

type Film = Omit<typeof VIDEO, "transcript"> & { transcript?: typeof VIDEO.transcript };

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/** Which of these moments has begun last. */
const latest = (list: { at: number }[], t: number) => list.findLastIndex((x) => t >= x.at);

/** The how-to video. Nothing of it is fetched before somebody presses play. Where it is still far away a
 *  picture stands in, with a link: a browser builds all of its own buttons for a film as soon as it sees one. */
export function HowTo({ film, label, urdu }: { film: Film; label: string; urdu?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState({ chapter: -1, line: -1 });
  const [stage, setStage] = useState<"new" | "playing" | "resting">("new");
  // Without JavaScript the browser's own controls are there from the start.
  const [awake, setAwake] = useState(false);
  useEffect(() => setAwake(true), []);
  const calm = useReducedMotionConfig(), near = useNear();
  const Cover = (near ? m.button : m.a) as typeof m.button;
  const words = film.transcript;
  const within = useMotionValue(0);
  const part = useSpring(within, { stiffness: 90, damping: 22 });

  // Search engines link straight to a chapter: /video?t=36
  useEffect(() => {
    const t = Number(new URLSearchParams(location.search).get("t"));
    if (video.current && t > 0 && t < film.seconds) video.current.currentTime = t;
  }, [film.seconds]);

  const jump = (at: number) => {
    const v = video.current!;
    v.currentTime = at + 0.05;
    void v.play();
    if (v.getBoundingClientRect().top < 0) v.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  };
  const follow = (t: number) => {
    const chapter = latest(film.chapters, t), line = words ? latest(words, t) : -1;
    const from = film.chapters[chapter]?.at ?? 0, to = film.chapters[chapter + 1]?.at ?? film.seconds;
    if (chapter !== now.chapter) part.jump((t - from) / (to - from));
    within.set((t - from) / (to - from));
    setNow((n) => (n.chapter === chapter && n.line === line ? n : { chapter, line }));
  };

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[1fr_304px] lg:gap-8">
        <div>
          <div className="relative overflow-hidden rounded-3xl bg-sheet shadow-window ring-1 ring-line-2">
            {near ? <video
              ref={video} controls={!awake || stage !== "new"} playsInline preload="none" poster="/video/poster.webp" aria-label={label} width={1280} height={720}
              onTimeUpdate={(e) => follow(e.currentTarget.currentTime)} onPlay={() => setStage("playing")} onPause={() => setStage("resting")}
              className="block aspect-video h-auto w-full scroll-mt-24"
            >
              <source src="/video/baaz-how-to-720.mp4" type="video/mp4" media="(max-width: 800px)" />
              <source src="/video/baaz-how-to.mp4" type="video/mp4" />
              <track kind="subtitles" src="/video/english.vtt" srcLang="en" label="English" default={!urdu} />
              <track kind="chapters" src="/video/chapters.vtt" srcLang="ur-Latn" default />
            </video> : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src="/video/poster.webp" alt="" width={1280} height={720} loading="lazy" className="block aspect-video h-auto w-full" />
            )}
            <AnimatePresence>
              {stage === "new" && (
                <Cover
                  {...(near ? { type: "button", onClick: () => void video.current!.play() } : { href: "/video" })} aria-label="Play the video" initial={false} whileHover="near" whileFocus="near" whileTap="press" exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
                  className={`absolute inset-0 focus-visible:-outline-offset-8 ${near ? "noscript:hidden" : ""}`}
                >
                  <m.span variants={{ near: { scale: 1.06 }, press: { scale: 0.96 } }} transition={snap} className="absolute top-1/2 left-1/2 -mt-10 -ml-10 grid size-20 place-items-center rounded-full bg-ink text-night shadow-window max-sm:-mt-8 max-sm:-ml-8 max-sm:size-16">
                    <Play className="size-[36%] translate-x-[8%]" fill="currentColor" />
                  </m.span>
                </Cover>
              )}
            </AnimatePresence>
          </div>
        </div>
        <ol className="grid content-start gap-1" lang="ur-Latn">
          {film.chapters.map((c, i) => {
            const on = now.chapter === i;
            return (
              <li key={c.at}>
                <button
                  type="button" onClick={() => jump(c.at)} aria-current={on || undefined}
                  className={`group relative flex min-h-12 w-full items-center gap-3 rounded-xl px-4 py-2 text-left text-[16px] leading-6 font-medium transition-colors ${on ? "" : "text-ink-2 hover:bg-glass hover:text-ink"}`}
                >
                  {on && (
                    <m.span layoutId="chapter" transition={snap} className="absolute inset-0 overflow-hidden rounded-xl bg-control">
                      <m.span className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-blue" style={{ scaleX: part }} />
                    </m.span>
                  )}
                  <Play size={12} fill="currentColor" className={`relative shrink-0 ${on ? "text-blue" : "text-ink-3"}`} />
                  <span className="relative min-w-0 flex-1">{c.title}</span>
                  <span className="nums relative text-[14px] text-ink-3">{clock(c.at)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
      {words && (
        <section aria-labelledby="words" className="mt-24">
          <h2 id="words" className="head">Every word of it.</h2>
          <p className="lead mt-4 max-w-[56ch] text-ink-2">Press a time and the video goes there.</p>
          <table className="mt-8 w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-[15px] text-ink-2">
                <th scope="col" className="w-20 py-3 font-semibold">Time</th><th scope="col" className="py-3 pr-6 font-semibold">Roman Urdu</th><th scope="col" className="py-3 font-semibold max-sm:hidden">English</th>
              </tr>
            </thead>
            <tbody>
              {words.map((w, i) => (
                <tr key={w.at} className={`border-b border-line align-top transition-colors duration-300 ${now.line === i ? "bg-control" : ""}`}>
                  <td className="py-1.5"><button type="button" onClick={() => jump(w.at)} aria-label={`Go to ${clock(w.at)}`} className="nums min-h-11 rounded-xl px-2 font-semibold text-blue-ink hover:bg-control">{clock(w.at)}</button></td>
                  <td lang="ur-Latn" className="py-4 pr-6 font-medium">{w.ur}<span lang="en" className="mt-1 block font-normal text-ink-2 sm:hidden">{w.en}</span></td>
                  <td className="py-4 text-ink-2 max-sm:hidden">{w.en}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}
