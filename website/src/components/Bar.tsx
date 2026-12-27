"use client";

import { Menu } from "lucide-react";
import { useMotionValueEvent, useScroll, useSpring } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Offer, Os } from "@/lib/site";
import { DownloadButton } from "./DownloadButton";
import { land, snap } from "./motion";

export interface NavLink {
  href: string;
  name: string;
}

/**
 * The bar at the top. On the way down it lets go of the edge and floats, and
 * its lower rim shows how much of the page has arrived, in sixteen parts.
 */
export function Bar({ logo, nav, main }: { logo: React.ReactNode; nav: NavLink[]; main: Record<Os, Offer> }) {
  const path = usePathname();
  const { scrollY, scrollYProgress } = useScroll();
  const arrived = useSpring(scrollYProgress, { stiffness: 220, damping: 34, restDelta: 0.001 });
  const [floats, setFloats] = useState(false);
  const [near, setNear] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setFloats(v > 28));
  useEffect(() => { setFloats(scrollY.get() > 28); }, [scrollY]);
  const lit = near ?? nav.find((n) => n.href === path)?.href;

  return (
    <header className="pointer-events-none sticky top-0 z-40 h-0 text-moon">
      <a href="#content" className="pointer-events-auto absolute top-2 left-2 z-50 -translate-y-20 rounded-lg bg-amber px-4 py-2 font-semibold text-ink focus:translate-y-0">Skip to the content</a>
      <m.div initial={false} animate={{ paddingInline: floats ? 10 : 0, y: floats ? 10 : 0 }} transition={land}>
        <m.div
          initial={false} transition={land}
          animate={floats
            ? { maxWidth: 1120, backgroundColor: "rgba(28, 35, 52, 1)", borderRadius: 20, boxShadow: "0px 18px 44px -14px rgba(10, 13, 22, 0.6), 0px 0px 0px 1px rgba(52, 62, 86, 1)" }
            : { maxWidth: 1240, backgroundColor: "rgba(28, 35, 52, 0)", borderRadius: 0, boxShadow: "0px 0px 0px 0px rgba(10, 13, 22, 0), 0px 0px 0px 0px rgba(52, 62, 86, 0)" }}
          className="pointer-events-auto relative mx-auto flex h-[72px] items-center gap-5 px-[clamp(16px,4vw,40px)]"
        >
          {logo}
          <nav aria-label="Main" className="ml-auto flex items-center max-lg:hidden" onPointerLeave={() => setNear(null)}>
            {nav.map((n) => (
              <Link
                key={n.href} href={n.href} aria-current={n.href === path ? "page" : undefined} onPointerEnter={() => setNear(n.href)} onFocus={() => setNear(n.href)} onBlur={() => setNear(null)}
                className={`relative rounded-xl px-3.5 py-2.5 text-[15.5px] font-medium transition-colors ${lit === n.href ? "text-moon" : "text-moon-2"}`}
              >
                {lit === n.href && <m.span layoutId="near" transition={snap} className="absolute inset-0 rounded-xl bg-night-3" />}
                <span className="relative">{n.name}</span>
              </Link>
            ))}
          </nav>
          <div className="max-lg:ml-auto max-sm:hidden"><DownloadButton small main={main} /></div>
          <button type="button" popoverTarget="menu" aria-label="Menu" className="grid size-11 place-items-center rounded-xl bg-night-3 max-sm:ml-auto lg:hidden"><Menu size={21} /></button>
          <span aria-hidden="true" className="absolute inset-x-5 bottom-0 h-[3px] overflow-hidden rounded-full [mask-image:repeating-linear-gradient(90deg,#000_0_calc(6.25%-4px),transparent_calc(6.25%-4px)_6.25%)]">
            <m.span className="block size-full origin-left bg-amber" style={{ scaleX: arrived }} />
          </span>
        </m.div>
      </m.div>
      <m.nav
        id="menu" popover="auto" aria-label="Menu" onToggle={(e) => setOpen(e.newState === "open")} initial={false} animate={open ? "here" : "away"}
        variants={{ here: { transition: { staggerChildren: 0.045 } }, away: {} }}
        className="menu pointer-events-auto fixed inset-auto top-[90px] right-3 m-0 w-[min(320px,calc(100vw-24px))] rounded-[22px] border border-night-3 bg-night-2 p-2 text-moon shadow-window"
      >
        {[...nav, { href: "/download", name: "Download" }].map((n) => (
          <m.div key={n.href} variants={{ away: { opacity: 0, x: 44, transition: { duration: 0 } }, here: { opacity: 1, x: 0, transition: land } }}>
            <Link href={n.href} onClick={(e) => e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()} className="flex h-13 items-center rounded-2xl px-4 text-[17px] font-medium hover:bg-night-3">{n.name}</Link>
          </m.div>
        ))}
      </m.nav>
    </header>
  );
}
