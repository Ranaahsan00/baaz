// node pictures.mjs: photographs the app's demo screens for the website, the
// README and the PDF. Needs `npm run demo` in /website first.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.join(import.meta.dirname, "..");
const demo = path.join(root, "website/public/demo");
const out = path.join(root, "website/public/shots");
fs.mkdirSync(out, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = http.createServer((q, r) => {
  const file = path.join(demo, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (!file.startsWith(demo) || !fs.existsSync(file)) return r.writeHead(404).end();
  r.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(fs.readFileSync(file));
}).listen(0, "127.0.0.1");
await new Promise((ok) => server.once("listening", ok));
const base = `http://127.0.0.1:${server.address().port}/index.html`;

const WIDE = { width: 1240, height: 720 };
const PHONE = { width: 380, height: 720 };
const SHOTS = [
  { name: "home", ...WIDE, half: true },
  { name: "home-light", ...WIDE, half: true, query: "&theme=light" },
  { name: "downloads", ...WIDE, query: "&view=downloads" },
  { name: "video", ...WIDE, query: "&view=video" },
  { name: "queues", ...WIDE, query: "&view=queues" },
  { name: "grabber", ...WIDE, query: "&view=grabber" },
  { name: "phone-home", ...PHONE, phone: true },
  { name: "phone-downloads", ...PHONE, phone: true, query: "&view=downloads" },
  { name: "phone-video", ...PHONE, phone: true, query: "&view=video" },
];

const browser = await chromium.launch({ channel: "msedge" });
await Promise.all(SHOTS.map(async ({ name, width, height, phone, half, query = "" }) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: !!phone, hasTouch: !!phone });
  await page.goto(`${base}?lang=en${query}${query.includes("theme=") ? "" : "&theme=dark"}`);
  await page.waitForTimeout(4500);
  const png = await page.screenshot();
  for (const [file, k] of [[name, 1], ...(half ? [[`${name}-1240`, 0.5]] : [])]) {
  const webp = await page.evaluate(async ([b64, k]) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(bmp.width * k, bmp.height * k), g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, c.width, c.height);
    const bytes = new Uint8Array(await (await c.convertToBlob({ type: "image/webp", quality: 0.84 })).arrayBuffer());
    return btoa(bytes.reduce((s, x) => s + String.fromCharCode(x), ""));
  }, [png.toString("base64"), k]);
  fs.writeFileSync(path.join(out, `${file}.webp`), Buffer.from(webp, "base64"));
  }
  await page.close();
  console.log(name);
}));
await browser.close();
server.close();
