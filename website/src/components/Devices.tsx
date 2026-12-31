import { ArrowDownToLine } from "lucide-react";
import Link from "next/link";
import { plain, primary } from "@/lib/looks";
import { offers, OS_NAMES, PACKAGES, type Os, type Published } from "@/lib/site";
import { Arrive } from "./motion";

const LINES: Record<Os, string> = {
  windows: "The full app with browser connection, tray icon and the small floating window.",
  mac: "One download for Apple and Intel chips, with the same screens as on Windows.",
  linux: "Runs as an AppImage anywhere, or as a package for your distribution.",
  android: "Share a link from any app to Baaz. It keeps downloading with the screen off.",
};

/** One row per system: what to fetch, for whom, how large. */
export function Devices({ release, as: Head = "h3" }: { release: Published; as?: "h2" | "h3" }) {
  return (
    <Arrive amount={0.05} className="glass rounded-3xl">
      <ul>
        {(Object.keys(PACKAGES) as Os[]).map((os) => (
          <li key={os} className="grid gap-x-8 gap-y-4 border-line p-6 not-first:border-t sm:p-8 md:grid-cols-[128px_1fr] lg:grid-cols-[128px_1fr_minmax(0,auto)] lg:items-center">
            <Head className="sub"><Link href={`/download/${os}`} className="-my-2 inline-block py-2 underline-offset-4 hover:underline">{OS_NAMES[os]}</Link></Head>
            <p className="max-w-[44ch] text-[16px] leading-6 text-ink-2">{LINES[os]}</p>
            <div className="flex flex-wrap gap-2 md:col-start-2 lg:col-start-auto lg:max-w-[480px] lg:justify-end">
              {offers(PACKAGES[os], release).map((o, i) => (
                <a key={o.file} href={o.href} title={o.note} className={`${i === 0 ? primary : plain} h-12 rounded-xl px-4 text-[15px]`}>
                  {i === 0 && <ArrowDownToLine size={16} />} {o.label}
                  {o.size && <span className="nums text-[13px] font-medium opacity-70">{o.size}</span>}
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </Arrive>
  );
}
