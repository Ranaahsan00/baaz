import Link from "next/link";
import { offers, PACKAGES, SOURCE, type Offer, type Os, type Published } from "@/lib/site";
import { Bar, type NavLink } from "./Bar";
import { Straggler } from "./Straggler";

const NAV: NavLink[] = [
  { href: "/#video-quality", name: "Video quality" },
  { href: "/extension", name: "Extension" },
  { href: "/guide", name: "How to use" },
  { href: "/idm-alternative", name: "Baaz or IDM" },
  { href: "/faq", name: "Questions" },
];

/** The first package of every system: what the big button fetches. */
export function mainOffers(p: Published): Record<Os, Offer> {
  const first = (os: Os) => offers(PACKAGES[os], p)[0] ?? { ...PACKAGES[os][0]!, href: "/download#soon" };
  return { windows: first("windows"), mac: first("mac"), linux: first("linux"), android: first("android") };
}

export function Logo() {
  return (
    <Link href="/" className="flex min-h-11 w-fit items-center gap-2.5 font-display text-[26px] leading-none font-bold tracking-tight text-moon">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/mark.svg" alt="" width={34} height={34} /> Baaz
    </Link>
  );
}

export const Header = ({ release }: { release: Published }) => <Bar logo={<Logo />} nav={NAV} main={mainOffers(release)} />;

const COLUMNS: { title: string; links: { href: string; name: string }[] }[] = [
  {
    title: "Download",
    links: [
      { href: "/download/windows", name: "Windows" }, { href: "/download/mac", name: "Mac" }, { href: "/download/linux", name: "Linux" },
      { href: "/download/android", name: "Android" }, { href: "/extension", name: "Browser extension" },
    ],
  },
  {
    title: "Learn",
    links: [
      { href: "/guide", name: "How to use Baaz" }, { href: "/video", name: "The video" }, { href: "/ur", name: "Roman Urdu guide" }, { href: "/idm-alternative", name: "Baaz or IDM" },
      { href: "/faq", name: "Questions and answers" }, { href: "/changelog", name: "What is new" },
    ],
  },
  {
    title: "Project",
    links: [
      ...(SOURCE ? [{ href: SOURCE, name: "Source code" }, { href: `${SOURCE}/issues`, name: "Report a problem" }] : []),
      { href: "/privacy", name: "Privacy" }, { href: "/terms", name: "Terms and licence" },
    ],
  },
];

export function Footer() {
  return (
    <footer className="relative bg-night pt-16 pb-10 text-moon-2">
      <Straggler />
      <div className="later [--tall:760px] sm:[--tall:550px] lg:[--tall:370px]">
        <div className="wrap grid gap-12 lg:grid-cols-[1.2fr_2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-[34ch]">Baaz is the Urdu word for falcon. It is free software, made to be kept.</p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((c) => (
              <nav key={c.title} aria-label={c.title}>
                <h2 className="font-sans text-[15px] font-semibold text-moon">{c.title}</h2>
                <ul className="mt-2">
                  {c.links.map((l) => <li key={l.href}><Link href={l.href} className="inline-flex min-h-11 items-center transition-colors hover:text-amber">{l.name}</Link></li>)}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <p className="wrap mt-12 text-[14px] leading-relaxed">
          Baaz is not connected to Internet Download Manager or Tonec Inc.; IDM and Internet Download Manager are their names. Only download what you are allowed to keep.
        </p>
      </div>
    </footer>
  );
}
