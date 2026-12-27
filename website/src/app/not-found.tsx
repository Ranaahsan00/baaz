import Link from "next/link";
import { Cameo } from "@/components/Cameo";
import { Stars } from "@/components/Stars";
import { amber } from "@/lib/looks";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="relative isolate overflow-clip bg-night text-moon">
      <Stars className="-z-10" />
      <div className="wrap grid min-h-[86svh] items-center gap-10 pt-28 pb-24 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h1 className="big">This page has flown away.</h1>
          <p className="lead mt-6 max-w-[42ch] text-moon-2">The address may be old or have a typing mistake. The falcon knows the way back.</p>
          <Link href="/" className={`${amber} mt-9 h-14 px-7 text-lg`}>To the start page</Link>
        </div>
        <Cameo pose="lost" className="w-full max-w-[620px] max-lg:mx-auto" />
      </div>
    </section>
  );
}
