import type { MetadataRoute } from "next";
import { VIDEO } from "@/content/video";
import { PACKAGES, published, SITE } from "@/lib/site";

export const revalidate = 1800;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const newest = (await published()).list[0];
  const lastModified = newest ? new Date(newest.date) : undefined;
  const entry = (path: string, priority: number, more: Partial<MetadataRoute.Sitemap[number]> = {}) => ({ url: SITE + path, priority, lastModified, ...more });
  const both = { languages: { en: `${SITE}/guide`, "ur-Latn": `${SITE}/ur` } };
  return [
    entry("", 1, { images: [`${SITE}/shots/home.webp`] }),
    entry("/download", 0.9),
    ...Object.keys(PACKAGES).map((os) => entry(`/download/${os}`, 0.9)),
    entry("/extension", 0.8),
    entry("/idm-alternative", 0.8),
    entry("/guide", 0.7, { alternates: both }),
    entry("/ur", 0.7, { alternates: both }),
    entry("/video", 0.7, {
      videos: [{
        title: "How to use Baaz, the free download manager", description: "Paste a link, choose the video quality, connect the browser, share from the phone and let a queue run at night.",
        thumbnail_loc: `${SITE}/video/poster.webp`, content_loc: `${SITE}/video/baaz-how-to.mp4`, duration: VIDEO.seconds, publication_date: VIDEO.published,
      }],
    }),
    entry("/faq", 0.6),
    entry("/changelog", 0.5),
    entry("/privacy", 0.2),
    entry("/terms", 0.2),
  ];
}
