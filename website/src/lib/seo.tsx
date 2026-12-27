import type { Metadata } from "next";
import { NAME, SITE } from "./site";

export interface Crumb {
  name: string;
  path: string;
}

/**
 * Title, description, canonical address and share texts of one page. A page
 * with its own opengraph-image.tsx says so with `card`.
 */
export function page({ title, description, path, lang = "en", other, card }: {
  title: string; description: string; path: string; lang?: "en" | "ur-Latn"; other?: Record<string, string>; card?: boolean;
}): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path, ...(other && { languages: other }) },
    openGraph: { type: "website", siteName: NAME, title, description, url: path, locale: lang === "en" ? "en_US" : "ur_PK", images: [{ url: `${card ? path : ""}/opengraph-image`, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description },
  };
}

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c") }}
    />
  );
}

export const crumbs = (list: Crumb[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [{ name: NAME, path: "/" }, ...list].map((c, i) => ({
    "@type": "ListItem", position: i + 1, name: c.name, item: SITE + c.path,
  })),
});

export const faq = (list: { q: string; a: string }[]) => ({
  "@type": "FAQPage",
  mainEntity: list.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});
