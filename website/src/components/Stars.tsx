"use client";

import { useMotionValueEvent, useReducedMotionConfig, useScroll, useSpring, useTransform, useVelocity } from "motion/react";
import { useEffect, useRef } from "react";

// Spread evenly without looking like a pattern: steps of two unrelated fractions.
const STARS = Array.from({ length: 52 }, (_, i) => ({ x: ((50 + i * 75.48777) % 100).toFixed(2), y: (50 + i * 56.98403) % 100, size: 1.6 + ((i * 7) % 5) * 0.5, dim: +(0.22 + ((i * 11) % 7) * 0.09).toFixed(2), i }));
/** One line for all stars of a size; most stand still, two small groups twinkle in turns. */
const GROUPS = [(i: number) => i % 5, (i: number) => i % 10 === 0, (i: number) => i % 10 === 5].map((mine) =>
  Object.values(Object.groupBy(STARS.filter((s) => mine(s.i)), (s) => s.size)).map((list) => ({ size: list![0]!.size, dim: list!.reduce((a, s) => a + s.dim, 0) / list!.length, list: list! })));
const line = (list: typeof STARS, long: number) => list.map((s) => `M${s.x} ${(s.y - long / 2).toFixed(2)}v${long.toFixed(2)}`).join("");
const still = 0.01;

/** The sky behind the falcon. The faster the page moves, the longer its stars are drawn. */
export function Stars({ className = "" }: { className?: string }) {
  const sky = useRef<HTMLDivElement>(null), seen = useRef(true);
  const calm = useReducedMotionConfig();
  const { scrollY } = useScroll();
  const long = useSpring(useTransform(useVelocity(scrollY), (v) => (calm || !seen.current ? still : Math.max(still, Math.min(8, Math.abs(v) / 420)))), { stiffness: 140, damping: 24 });
  useMotionValueEvent(long, "change", (v) => {
    if (seen.current) sky.current?.querySelectorAll("path").forEach((path, i) => path.setAttribute("d", line(GROUPS.flat()[i]!.list, Math.max(still, v))));
  });
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => { seen.current = e!.isIntersecting; });
    watch.observe(sky.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={sky} aria-hidden="true" className={`pointer-events-none absolute inset-0 ${className}`}>
      {GROUPS.map((group, g) => (
        <svg key={g} viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" stroke="#f3efe6" strokeLinecap="round" className={`absolute inset-0 size-full ${g ? "twinkle" : ""}`} style={g > 1 ? { animationDelay: "-3.6s" } : undefined}>
          {group.map((s) => <path key={s.size} d={line(s.list, still)} strokeWidth={s.size} opacity={s.dim.toFixed(2)} vectorEffect="non-scaling-stroke" />)}
        </svg>
      ))}
    </div>
  );
}
