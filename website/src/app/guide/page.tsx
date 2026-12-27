import Link from "next/link";
import { Chapters } from "@/components/Chapters";
import { HowTo } from "@/components/HowTo";
import { Arrive, InParts, Part } from "@/components/motion";
import { PageHead } from "@/components/Page";
import { GUIDE } from "@/content/guide";
import { FILM } from "@/lib/film";
import { page } from "@/lib/seo";
import { SITE } from "@/lib/site";

const description = "Step by step: download files and videos with Baaz, choose the quality, connect the browser, schedule downloads for the night, set speed and data limits, and solve common problems.";
export const metadata = page({ title: "How to use Baaz: a guide with pictures and a video", description, path: "/guide", card: true, other: { en: "/guide", "ur-Latn": "/ur" } });

/** A chapter is only drawn inside its own box: this gives the shadows of the pictures room on every side. */
const ROOM = "-mt-16 pb-36 first:mt-0 max-lg:-mx-[clamp(20px,4vw,40px)] max-lg:px-[clamp(20px,4vw,40px)] lg:-mx-16 lg:px-16";

export default function Guide() {
  return (
    <>
      <PageHead
        pose="book"
        title="How to use Baaz."
        trail={[{ name: "How to use Baaz", path: "/guide" }]}
        extra={GUIDE.slice(0, 6).map((s) => ({
          "@type": "HowTo", name: s.title, url: `${SITE}/guide#${s.id}`, step: s.steps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
        }))}
      >
        <p>Eight short chapters. Read the first one, and come back for the others when you need them. <Link href="/ur" className="font-semibold text-amber underline underline-offset-4">Roman Urdu mein parhein</Link></p>
      </PageHead>
      <div className="wrap grid gap-x-16 pt-16 lg:grid-cols-[230px_1fr] lg:pt-24">
        <nav aria-label="Chapters" className="mb-12 lg:mb-36">
          <Chapters list={GUIDE.map(({ id, title }) => ({ id, title }))} />
        </nav>
        <div className="grid">
          {GUIDE.map((s) => (
            <Part key={s.id} id={s.id} aria-labelledby={`${s.id}-title`} className={`${ROOM} ${s.shot ? "[--tall:720px] lg:[--tall:850px]" : "[--tall:505px] lg:[--tall:325px]"}`}>
              <h2 id={`${s.id}-title`} className="text-[clamp(1.8rem,3vw,2.5rem)] leading-tight font-bold tracking-tight">{s.title}</h2>
              <ol className="mt-6 grid max-w-[68ch] list-decimal gap-3.5 pl-6 marker:font-bold marker:text-ember">{s.steps.map((x) => <li key={x} className="pl-2">{x}</li>)}</ol>
              {s.tip && <Arrive from="left" className="mt-6 max-w-[66ch] rounded-2xl bg-sand px-5 py-4"><p>{s.tip}</p></Arrive>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.shot && <InParts className="mt-8"><img src={s.shot.src} alt={s.shot.alt} width={2480} height={1440} loading="lazy" className="block h-auto w-full rounded-[16px] shadow-window ring-1 ring-line" /></InParts>}
            </Part>
          ))}
          <Part aria-labelledby="watch" className={`${ROOM} [--tall:745px] lg:[--tall:560px]`}>
            <h2 id="watch" className="mb-6 text-[clamp(1.8rem,3vw,2.5rem)] leading-tight font-bold tracking-tight">The same as a video</h2>
            <HowTo film={FILM} label="How to use Baaz" />
          </Part>
        </div>
      </div>
    </>
  );
}
