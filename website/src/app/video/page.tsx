import type { Metadata } from "next";
import { mainOffers } from "@/components/Chrome";
import { DownloadButton } from "@/components/DownloadButton";
import { HowTo } from "@/components/HowTo";
import { Arrive } from "@/components/motion";
import { PageEnd, PageHead } from "@/components/Page";
import { VIDEO } from "@/content/video";
import { page } from "@/lib/seo";
import { published, SITE } from "@/lib/site";

const title = "How to use Baaz: the video";
const description = "The whole of Baaz in under two minutes: paste a link, choose the video quality, connect the browser, share from the phone, and let a queue run at night. In Roman Urdu with English subtitles.";
const poster = { url: "/video/poster.webp", width: 1280, height: 720, alt: "The word Baaz beside a falcon's wing whose feathers fill with blue" };

const base = page({ title, description, path: "/video" });
export const metadata: Metadata = {
  ...base,
  openGraph: { ...base.openGraph, type: "video.other", images: [poster], videos: [{ url: "/video/baaz-how-to.mp4", width: 1920, height: 1080, type: "video/mp4" }] },
};

export default async function Video() {
  const release = await published();
  const ends = [...VIDEO.chapters.slice(1).map((c) => c.at), VIDEO.seconds];
  return (
    <>
      <PageHead
        title="Watch it once, and you know Baaz."
        trail={[{ name: "How to use Baaz", path: "/guide" }, { name: "The video", path: "/video" }]}
        extra={[{
          "@type": "VideoObject", name: "How to use Baaz, the free download manager", description, inLanguage: "ur-Latn",
          thumbnailUrl: [SITE + poster.url], uploadDate: `${VIDEO.published}T12:00:00+00:00`, duration: `PT${Math.floor(VIDEO.seconds / 60)}M${VIDEO.seconds % 60}S`,
          contentUrl: `${SITE}/video/baaz-how-to.mp4`, transcript: VIDEO.transcript.map((w) => w.ur).join(" "),
          hasPart: VIDEO.chapters.map((c, i) => ({ "@type": "Clip", name: c.title, startOffset: c.at, endOffset: ends[i], url: `${SITE}/video?t=${Math.round(c.at)}` })),
        }]}
      >
        <p>The whole app in under two minutes, on its real screens. The words are Roman Urdu; English subtitles are one press away.</p>
      </PageHead>
      <div className="wrap pt-12 lg:pt-16">
        <HowTo film={VIDEO} label="How to use Baaz" />
        <Arrive className="glass mt-24 flex flex-wrap items-center justify-between gap-8 rounded-3xl p-8 sm:p-12">
          <p className="head">Now try it with a link of your own.</p>
          <DownloadButton main={mainOffers(release)} />
        </Arrive>
      </div>
      <PageEnd />
    </>
  );
}
