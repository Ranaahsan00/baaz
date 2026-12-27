import { ArrowDownToLine } from "lucide-react";
import Link from "next/link";
import { offers, OS_NAMES, PACKAGES, type Os, type Published } from "@/lib/site";
import { Flock, Item } from "./motion";

const LINES: Record<Os, string> = {
  windows: "The full app with browser connection, tray icon and the small floating window.",
  mac: "One download for Apple and Intel chips, with the same screens as on Windows.",
  linux: "Runs as an AppImage anywhere, or as a package for your distribution.",
  android: "Share a link from any app to Baaz. It keeps downloading with the screen off.",
};

/** One row per system: what to fetch, for whom, how large. Under the pointer a row fills up like a download. */
export function Devices({ release, as: Head = "h3" }: { release: Published; as?: "h2" | "h3" }) {
  return (
    <Flock as="ul" gap={0.08} className="border-b border-line">
      {(Object.keys(PACKAGES) as Os[]).map((os) => (
        <Item as="li" key={os} className="group relative isolate grid gap-x-10 gap-y-4 border-t border-line py-8 md:grid-cols-[180px_1fr] lg:grid-cols-[210px_1fr_minmax(300px,1.1fr)] lg:items-center">
          <span aria-hidden="true" className="absolute inset-y-0 -inset-x-5 -z-10 origin-left scale-x-0 rounded-[22px] bg-amber transition-transform duration-500 ease-wing group-hover:scale-x-100 sm:-inset-x-7" />
          <Head className="text-[2rem] leading-none font-bold tracking-tight transition-transform duration-500 ease-wing group-hover:translate-x-1">
            <Link href={`/download/${os}`} className="-my-1.5 inline-block py-1.5 underline-offset-6 hover:underline focus-visible:outline-ember">{OS_NAMES[os]}</Link>
          </Head>
          <p className="max-w-[44ch] text-ink-2 transition-colors duration-300 group-hover:text-ink">{LINES[os]}</p>
          <div className="flex flex-wrap gap-2.5 md:col-start-2 lg:col-start-auto">
            {offers(PACKAGES[os], release).map((o, i) => (
              <a
                key={o.file} href={o.href} title={o.note}
                className={`inline-flex h-12 items-center gap-2 rounded-xl px-4.5 text-[15.5px] font-semibold transition-colors focus-visible:outline-ember ${i === 0 ? "bg-ink text-moon hover:bg-night-3" : "border border-line hover:border-ink! hover:bg-sheet group-hover:border-ink/35"}`}
              >
                {i === 0 && <ArrowDownToLine size={18} />} {o.label}
                {o.size && <span className="nums text-[13.5px] font-medium opacity-70">{o.size}</span>}
              </a>
            ))}
          </div>
        </Item>
      ))}
    </Flock>
  );
}
