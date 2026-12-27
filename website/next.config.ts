import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";

// The name of the GitHub repository and the address of this website. On Vercel
// both are known by themselves; brand/product.json or the environment win.
const here = import.meta.dirname;
const file = path.join(here, "../brand/product.json");
const product = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const env = process.env;
const repo =
  env.BAAZ_REPO || product.repo || (env.VERCEL_GIT_REPO_SLUG ? `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}` : "");
const site =
  env.BAAZ_SITE || product.site || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3100");

const everywhere = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];
const forever = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const config: NextConfig = {
  env: { BAAZ_REPO: repo, BAAZ_SITE: site.replace(/\/+$/, "") },
  turbopack: { root: here },
  poweredByHeader: false,
  // Pictures are made in the right sizes beforehand (e2e/pictures.mjs), so
  // nothing here uses up Vercel's free image allowance.
  images: { unoptimized: true },
  async headers() {
    return [
      { source: "/:path*", headers: everywhere },
      { source: "/demo/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/demo/assets/:path*", headers: forever },
      { source: "/:kind(video|shots)/:file+", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};

export default config;
