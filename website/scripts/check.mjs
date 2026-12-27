// node scripts/check.mjs [address]: visits every page of the running website
// and complains about anything a search engine or a visitor would trip over.
const base = (process.argv[2] ?? "http://localhost:3100").replace(/\/$/, "");
const problems = [];
const say = (page, text) => problems.push(`${page}: ${text}`);
const get = async (path) => {
  const r = await fetch(base + path, { redirect: "manual" });
  return { status: r.status, type: r.headers.get("content-type") ?? "", text: r.headers.get("content-type")?.match(/text|xml|json/) ? await r.text() : "", headers: r.headers };
};
const text = (html) => html.replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replaceAll("&quot;", '"');

const map = await get("/sitemap.xml");
const site = new URL(map.text.match(/<loc>([^<]+)<\/loc>/)[1]).origin;
const pages = [...map.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].slice(site.length) || "/");
const titles = new Map();
const links = new Map();
const ids = new Map();

for (const path of pages) {
  const { status, text: html } = await get(path);
  if (status !== 200) { say(path, `answers ${status}`); continue; }
  const one = (re, what) => { const m = html.match(re); if (!m) say(path, `no ${what}`); return text(m?.[1] ?? ""); };
  const title = one(/<title>([^<]*)<\/title>/, "title");
  const about = one(/<meta name="description" content="([^"]*)"/, "description");
  if (title.length < 20 || title.length > 70) say(path, `title has ${title.length} letters: ${title}`);
  if (about.length < 70 || about.length > 205) say(path, `description has ${about.length} letters`);
  if (titles.has(title)) say(path, `same title as ${titles.get(title)}`);
  titles.set(title, path);
  const canonical = one(/<link rel="canonical" href="([^"]*)"/, "canonical address");
  if (canonical.replace(/\/$/, "") !== (site + path).replace(/\/$/, "")) say(path, `canonical is ${canonical}`);
  const image = one(/<meta property="og:image" content="([^"]*)"/, "share picture");
  links.set(image.replace(site, "").split("?")[0], path);
  const own = `${path === "/" ? "" : path}/opengraph-image`;
  if (image !== site + own && (await get(own)).status === 200) say(path, `has its own share picture but names ${image}`);
  const h1 = html.match(/<h1[ >]/g)?.length ?? 0;
  if (h1 !== 1) say(path, `${h1} h1 headings`);
  let level = 1;
  for (const [, n] of html.matchAll(/<h([1-6])[ >]/g)) { if (+n > level + 1) say(path, `jumps from h${level} to h${n}`); level = +n; }
  for (const [tag] of html.matchAll(/<img [^>]*>/g)) if (!/ alt="/.test(tag)) say(path, `picture without alt: ${tag.slice(0, 90)}`);
  const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
  if (!data.length) say(path, "no structured data");
  for (const [, json] of data) try { JSON.parse(json); } catch { say(path, "structured data is not JSON"); }
  ids.set(path, new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])));
  for (const [, to] of html.matchAll(/(?:href|src|poster)="(\/[^"]*)"/g)) links.set(text(to), path);
  for (const [, set] of html.matchAll(/[sS]rcSet="([^"]*)"/g)) for (const one of set.split(/,\s*/)) links.set(text(one.split(" ")[0]), path);
}

for (const [to, from] of links) {
  const [path, anchor] = to.split("#");
  if (path.startsWith("/_next/image")) say(from, "uses the paid image service");
  if (anchor && ids.has(path || "/") && !ids.get(path || "/").has(anchor) && anchor !== "soon") say(from, `link to a missing place: ${to}`);
  if (!pages.includes(path)) {
    const r = await get(path);
    if (r.status !== 200) say(from, `${to} answers ${r.status}`);
  }
}
const robots = await get("/robots.txt");
if (!robots.text.includes("sitemap.xml")) say("/robots.txt", "does not name the sitemap");
const lost = await get("/no-such-page");
if (lost.status !== 404) say("/no-such-page", `answers ${lost.status} instead of 404`);

console.log(`${pages.length} pages, ${links.size} links and pictures checked`);
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }
console.log("no problems");
