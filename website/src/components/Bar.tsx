"use client";

import { Menu } from "lucide-react";
import { useMotionValueEvent, useScroll } from "motion/react";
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
 * The bar at the top. On the way down it lets go of the edge
 * and floats as a sheet of glass.
 */
export function Bar({ logo, nav, main }: { logo: React.ReactNode; nav: NavLink[]; main: Record<Os, Offer> }) {
  const path = usePathname();
  const { scrollY } = useScroll();
  const [floats, setFloats] = useState(false);
  const [near, setNear] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useMotionValueEvent(scrollY, "change", (v) => setFloats(v > 28));
  useEffect(() => { setFloats(scrollY.get() > 28); }, [scrollY]);
  const lit = near ?? nav.find((n) => n.href === path)?.href;

  return (
    <header className="pointer-events-none sticky top-0 z-40 h-0">
      <a href="#content" className="pointer-events-auto absolute top-2 left-2 z-50 -translate-y-20 rounded-xl bg-ink px-4 py-2 font-semibold text-night focus:translate-y-0">Skip to the content</a>
      <m.div initial={false} animate={{ paddingInline: floats ? 8 : 0, y: floats ? 8 : 0 }} transition={land}>
        <m.div
          initial={false} transition={land}
          animate={{ maxWidth: floats ? 1120 : 1264, borderRadius: floats ? 20 : 0 }}
          className={`pointer-events-auto relative mx-auto flex h-16 items-center gap-4 transition-[background-color,box-shadow] duration-300 ${floats ? "bg-[rgb(14_19_27/72%)] px-4 shadow-[inset_0_1px_0_rgb(240_246_255/12%),0_0_0_1px_rgb(226_236_250/12%),0_16px_40px_-16px_rgb(0_0_0/70%)] backdrop-blur-2xl backdrop-saturate-150" : "px-[clamp(16px,4vw,32px)]"}`}
        >
          {logo}
          <nav aria-label="Main" className="ml-auto flex items-center max-lg:hidden" onPointerLeave={() => setNear(null)}>
            {nav.map((n) => (
              <Link
                key={n.href} href={n.href} aria-current={n.href === path ? "page" : undefined} onPointerEnter={() => setNear(n.href)} onFocus={() => setNear(n.href)} onBlur={() => setNear(null)}
                className={`relative flex h-10 items-center rounded-xl px-4 text-[15px] font-medium transition-colors ${lit === n.href ? "text-ink" : "text-ink-2"}`}
              >
                {lit === n.href && <m.span layoutId="near" transition={snap} className="absolute inset-0 rounded-xl bg-control" />}
                <span className="relative">{n.name}</span>
              </Link>
            ))}
          </nav>
          <div className="max-lg:ml-auto max-sm:hidden"><DownloadButton small main={main} /></div>
          <button type="button" popoverTarget="menu" aria-label="Menu" className="control grid size-10 place-items-center rounded-xl max-sm:ml-auto lg:hidden"><Menu size={20} /></button>
        </m.div>
      </m.div>
      <m.nav
        id="menu" popover="auto" aria-label="Menu" onToggle={(e) => setOpen(e.newState === "open")} initial={false} animate={open ? "here" : "away"}
        variants={{ here: { transition: { staggerChildren: 0.045 } }, away: {} }}
        className="menu float pointer-events-auto fixed inset-auto top-20 right-2 m-0 w-[min(320px,calc(100vw-16px))] rounded-3xl p-2 text-ink"
      >
        {[...nav, { href: "/download", name: "Download" }].map((n) => (
          <m.div key={n.href} variants={{ away: { opacity: 0, x: 16, transition: { duration: 0 } }, here: { opacity: 1, x: 0, transition: land } }}>
            <Link href={n.href} onClick={(e) => e.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()} className="flex h-12 items-center rounded-2xl px-4 text-[17px] font-medium hover:bg-control">{n.name}</Link>
          </m.div>
        ))}
      </m.nav>
    </header>
  );
}
