"use client";

import * as m from "motion/react-m";
import { useEffect, useState } from "react";
import { snap } from "./motion";

/** The list of chapters beside a long page. A pill marks the one on the screen. */
export function Chapters({ list }: { list: { id: string; title: string }[] }) {
  const [now, setNow] = useState("");
  useEffect(() => {
    // The chapter whose title went past the upper third last.
    const look = () => setNow(list.findLast((c) => (document.getElementById(c.id)?.getBoundingClientRect().top ?? Infinity) < innerHeight * 0.34)?.id ?? "");
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, [list]);
  return (
    <ol className="grid gap-1 lg:sticky lg:top-24">
      {list.map((c) => (
        <li key={c.id}>
          <a href={`#${c.id}`} aria-current={now === c.id ? "true" : undefined} className={`relative flex min-h-10 items-center rounded-xl px-4 py-2 text-[16px] leading-6 font-medium transition-colors ${now === c.id ? "lg:text-ink" : "text-ink-2 hover:text-ink"}`}>
            {now === c.id && <m.span layoutId="chapter-now" transition={snap} className="absolute inset-0 rounded-xl border border-line bg-control max-lg:hidden" />}
            <span className="relative">{c.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}
