import Link from "next/link";
import { FLYING, WingArt } from "@/components/Wing";
import { primary } from "@/lib/looks";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="wrap grid min-h-[86svh] items-center gap-12 pt-32 pb-24 lg:grid-cols-2">
      <div>
        <h1 className="big">This page is not here.</h1>
        <p className="lead mt-6 max-w-[42ch] text-ink-2">The address may be old or have a typing mistake.</p>
        <Link href="/" className={`${primary} mt-8 h-14 rounded-2xl px-6 text-[17px]`}>To the start page</Link>
      </div>
      <WingArt fill={FLYING.map((x) => x * 0.4)} className="w-full max-w-[480px] max-lg:hidden" />
    </section>
  );
}
