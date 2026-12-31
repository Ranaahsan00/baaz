"use client";

import * as m from "motion/react-m";

/** The download sign. Its arrow falls through whenever the button around it says "drop". */
export function DropIcon({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <m.path d="M12 15V3M7 10l5 5 5-5" variants={{ drop: { y: [0, 9, -13, 0], opacity: [1, 0, 0, 1], transition: { duration: 0.55, times: [0, 0.4, 0.41, 1], ease: ["easeIn", "linear", "easeOut"] } } }} />
    </svg>
  );
}
