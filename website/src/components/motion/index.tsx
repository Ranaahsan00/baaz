"use client";

import { inView, LazyMotion, MotionConfig, scroll, useMotionValue, useTransform, type FeatureBundle, type MotionValue, type Variants } from "motion/react";
import * as m from "motion/react-m";
import { createContext, Fragment, startTransition, useContext, useEffect, useRef, useState, type RefObject } from "react";

export const engine = () => import("./engine");

/** Gives the whole site its motion, and none to visitors who asked their system for less. */
export function MotionRoot({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion strict features={() => engine().then((e) => e.domLayout)}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
      <Life />
      <Whole />
    </LazyMotion>
  );
}

const Near = createContext(true);
/** Whether the part of the page that a component belongs to has come near. */
export const useNear = () => useContext(Near);

/**
 * A part of a page further down. The browser works it out (.later) and Framer
 * Motion takes hold of it a little before it is needed, and not all of the
 * page at once: on a phone that would be half a second in which nothing answers.
 * --tall says about how high it will be.
 */
export function Part({ className = "", children, ...rest }: React.ComponentProps<"section">) {
  const ref = useRef<HTMLElement>(null);
  const [features, setFeatures] = useState<FeatureBundle | null>(null);
  useEffect(() => inView(ref.current!, () => { void engine().then((e) => startTransition(() => setFeatures(e.domLayout))); }, { margin: "700px 0px" }), []);
  return (
    <section ref={ref} className={`later ${className}`} {...rest}>
      <LazyMotion strict features={features ?? never}>
        <Near value={!!features}>{children}</Near>
      </LazyMotion>
    </section>
  );
}
const never = () => new Promise<FeatureBundle>(() => {});

/** A drawing that gets made only when its part of the page comes near. Until then just visitors without JavaScript have it. */
export const Art = ({ children }: { children: React.ReactNode }) => (useNear() ? children : <noscript>{children}</noscript>);

/** Lets every falcon of the page blink, and the wind into his scarf now and then. The rest is in globals.css. */
function Life() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const page = document.documentElement.dataset;
    let timer: ReturnType<typeof setTimeout>;
    const wait = (ms: number) => new Promise((ok) => { timer = setTimeout(ok, ms); });
    void (async () => {
      for (let n = 0; ; n++) {
        await wait(2400 + Math.random() * 3200);
        for (const [how, ms] of [["half", 45], ["shut", 90], ["half", 45]] as const) { page.blink = how; await wait(ms); }
        delete page.blink;
        if (n % 3 === 1) { page.gust = ""; await wait(3800); delete page.gust; }
      }
    })();
    return () => { clearTimeout(timer); delete page.blink; delete page.gust; };
  }, []);
  return null;
}

/** Links to a place on a page, and the way back, end where they should: from then on every part has its true height. */
function Whole() {
  useEffect(() => {
    const page = document.documentElement.dataset;
    let timer: ReturnType<typeof setTimeout>;
    const stay = () => { clearTimeout(timer); delete page.glide; };
    const back = () => { stay(); page.whole = ""; };
    const link = (e: MouseEvent) => {
      const a = (e.target as Element).closest("a");
      if (!a?.hash) return stay();
      page.whole = "";
      if (a.origin + a.pathname !== location.origin + location.pathname) return stay();
      page.glide = "";
      clearTimeout(timer);
      timer = setTimeout(stay, 900);
    };
    addEventListener("click", link, true);
    addEventListener("popstate", back);
    return () => { removeEventListener("click", link, true); removeEventListener("popstate", back); stay(); };
  }, []);
  return null;
}

/** How something light comes to rest: a word, a card, a feather. */
export const land = { type: "spring", stiffness: 170, damping: 21 } as const;
/** How something under the finger answers. */
export const snap = { type: "spring", stiffness: 460, damping: 34 } as const;

/** Whether something still lies below the screen. Ask only once it is near. */
export const below = (el: Element, edge = 0.95) => el.getBoundingClientRect().top > innerHeight * edge;

type Offset = NonNullable<Parameters<typeof scroll>[1]>["offset"];
/** How far something is on its way across the screen, 0 to 1. Nobody measures it while it is far away. */
export function usePass(ref: RefObject<Element | null>, from: string, to: string) {
  const passed = useMotionValue(0);
  useEffect(() => {
    const target = ref.current!;
    let stop: (() => void) | undefined;
    const near = new IntersectionObserver(([e]) => {
      if (e!.isIntersecting) return void (stop ??= scroll((_: number, { y }) => passed.set(y.progress), { target, offset: [from, to] as Offset }));
      stop?.();
      stop = undefined;
    }, { rootMargin: "60% 0px" });
    near.observe(target);
    return () => { near.disconnect(); stop?.(); };
  }, [ref, from, to, passed]);
  return passed;
}

/**
 * Tells whether something has come onto the screen. The server always says
 * "here", so every page is complete without JavaScript and for every search
 * engine. Only what still lies below the screen once its part of the page is
 * awake is folded away and waits for the visitor.
 */
export function useArrival<T extends Element>(amount: number | "some" = 0.25) {
  const ref = useRef<T>(null), near = useNear();
  const [state, setState] = useState<"here" | "away">("here");
  useEffect(() => {
    const el = ref.current!;
    if (!near || !below(el)) return;
    setState("away");
    return inView(el, () => setState("here"), { amount, margin: "0px 0px -7% 0px" });
  }, [amount, near]);
  return { ref, state };
}

const at = { duration: 0 };
const ENTRANCES = {
  rise: { away: { opacity: 0, y: 54, transition: at }, here: { opacity: 1, y: 0, transition: land } },
  left: { away: { opacity: 0, x: -70, transition: at }, here: { opacity: 1, x: 0, transition: land } },
  right: { away: { opacity: 0, x: 70, transition: at }, here: { opacity: 1, x: 0, transition: land } },
  grow: { away: { opacity: 0, scale: 0.82, transition: at }, here: { opacity: 1, scale: 1, transition: land } },
  drop: { away: { opacity: 0, y: -40, rotate: -3, transition: at }, here: { opacity: 1, y: 0, rotate: 0, transition: land } },
} satisfies Record<string, Variants>;
export type Entrance = keyof typeof ENTRANCES;

const GROUPS = { div: m.div, ul: m.ul, ol: m.ol, dl: m.dl, tbody: m.tbody };
const ITEMS = { div: m.div, li: m.li, article: m.article, tr: m.tr, p: m.p };
type Rest = { className?: string; id?: string; children: React.ReactNode; style?: React.CSSProperties; lang?: string };

/** Lets its <Item>s arrive one after the other. */
export function Flock({ as = "div", gap = 0.09, amount = 0.15, ...rest }: Rest & { as?: keyof typeof GROUPS; gap?: number; amount?: number | "some" }) {
  const { ref, state } = useArrival<HTMLDivElement>(amount);
  const Group = GROUPS[as] as typeof m.div;
  return <Group ref={ref} initial={false} animate={state} variants={{ away: {}, here: { transition: { staggerChildren: gap } } }} {...rest} />;
}

export function Item({ as = "div", from = "rise", ...rest }: Rest & { as?: keyof typeof ITEMS; from?: Entrance }) {
  const One = ITEMS[as] as typeof m.div;
  return <One variants={ENTRANCES[from]} {...rest} />;
}

/** One thing that arrives by itself. */
export function Arrive({ from = "rise", amount = 0.25, ...rest }: Rest & { from?: Entrance; amount?: number | "some" }) {
  const { ref, state } = useArrival<HTMLDivElement>(amount);
  return <m.div ref={ref} initial={false} animate={state} variants={ENTRANCES[from]} {...rest} />;
}

const WORD: Variants = {
  away: { opacity: 0, y: "62%", rotate: 6, transition: at },
  here: { opacity: 1, y: "0%", rotate: 0, transition: land },
};

/** A heading whose words settle like feathers. */
export function Title({ text, as = "h2", id, className = "head" }: { text: string; as?: "h2" | "h3"; id?: string; className?: string }) {
  const { ref, state } = useArrival<HTMLHeadingElement>(0.35), near = useNear();
  const Head = as === "h2" ? m.h2 : m.h3;
  return (
    <Head ref={ref} id={id} className={className} initial={false} animate={state} variants={{ away: {}, here: { transition: { staggerChildren: 0.05 } } }}>
      {!near ? text : text.split(" ").map((word, i) => <Fragment key={i}>{i > 0 && " "}<m.span className="inline-block origin-bottom-left" variants={WORD}>{word}</m.span></Fragment>)}
    </Head>
  );
}

/** Text that says what a motion value says. */
export function Live({ value, as: As = "span", className }: { value: MotionValue<string> | MotionValue<number>; as?: "span" | "tspan"; className?: string }) {
  const ref = useRef<HTMLSpanElement & SVGTSpanElement>(null);
  useEffect(() => {
    const say = (v: string | number) => { if (ref.current) ref.current.textContent = String(v); };
    say(value.get());
    return (value as MotionValue<string | number>).on("change", say);
  }, [value]);
  return <As ref={ref} className={className}>{value.get()}</As>;
}

/** 0 before a, 1 after b, and evenly in between. */
export const between = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

/** A short scene: `t` runs from 0 to 1 once the scene is on the screen, and again whenever `play`
 *  is called. The server, and visitors who want no motion, get the end of it. */
export function useShow(seconds: number) {
  const ref = useRef<HTMLDivElement>(null), near = useNear();
  const t = useMotionValue(1);
  const start = useRef(() => {});
  useEffect(() => {
    const el = ref.current!;
    if (!near || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (below(el, 0.9)) t.set(0);
    let gone = false, busy = false, run: { stop: () => void } | undefined;
    start.current = () => {
      if (busy) return;
      busy = true;
      void engine().then(({ animate }) => {
        if (gone) return;
        t.set(0);
        run = animate(t, 1, { duration: seconds, ease: "linear", onComplete: () => { busy = false; } });
      });
    };
    const stop = inView(el, () => start.current(), { amount: 0.6 });
    return () => { gone = true; stop(); run?.stop(); };
  }, [seconds, t, near]);
  return { ref, t, play: () => start.current() };
}

const BANDS = [1.5, 1.12, 1.84, 1, 1.38, 1.2, 1.66, 1.06];
/** The outline of a picture of which every band has come as far as its connection is quick. */
function bands(t: number) {
  if (t >= 1) return "none";
  const step = 124 / BANDS.length;
  const edge = BANDS.map((quick, i) => {
    const k = Math.min(1, t * quick);
    const x = (-12 + 126 * (1 - (1 - k) ** 2.4)).toFixed(1);
    return `${x}% ${(-12 + step * i).toFixed(1)}%,${x}% ${(-12 + step * (i + 1)).toFixed(1)}%`;
  });
  return `polygon(-12% -12%,${edge.join(",")},-12% 112%)`;
}

/** Pictures that are folded away do not load by themselves. This fetches them before they are needed. */
export const fetchSoon = (el: Element) => inView(el, () => el.querySelectorAll("img").forEach((i) => { i.loading = "eager"; }), { margin: "900px 0px" });

/** A picture that arrives the way Baaz fetches a file: in parts, all at once. */
export function InParts({ className, children, seconds = 1.15 }: { className?: string; children: React.ReactNode; seconds?: number }) {
  // The frame is what gets watched: a browser does not count something as visible while it is cut away.
  const frame = useRef<HTMLDivElement>(null), near = useNear();
  const part = useMotionValue(1);
  const clipPath = useTransform(part, bands);
  useEffect(() => {
    const el = frame.current!;
    if (!near || !below(el) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let gone = false, stop = () => {};
    const far = fetchSoon(el);
    void engine().then(({ animate }) => {
      if (gone || !below(el)) return;
      part.set(0);
      stop = inView(el, () => { animate(part, 1, { duration: seconds, ease: "linear" }); }, { amount: 0.2 });
    });
    return () => { gone = true; far(); stop(); part.set(1); };
  }, [part, seconds, near]);
  return <div ref={frame} className={className}><m.div style={{ clipPath }}>{children}</m.div></div>;
}
