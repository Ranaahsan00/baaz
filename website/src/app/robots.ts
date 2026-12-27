import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  // /demo/ stays readable: search engines need it to draw the home page, and
  // its header already says that it should not be listed by itself.
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${SITE}/sitemap.xml`, host: SITE };
}
