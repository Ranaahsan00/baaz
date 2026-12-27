// Draws the how-to video picture by picture, adds the sound, and puts both on
// the website. Needs Edge or Chrome, and ffmpeg (on the PATH, or FFMPEG=path):
//
//   npm install
//   npm run build                          the whole film
//   npm run build -- --sheet --scene 3     one scene as a sheet of small pictures
//   npm run build -- --still 6.9 --scene 2 one picture in full size
//   npm run build -- --scene 1 --join      one scene again, the others as they were
//
// After changing the app's screens, run "npm run demo" in ../website first: the
// film shows those screens.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";
import { BEAT, soundtrack } from "./sound.mjs";

const here = import.meta.dirname;
const site = path.join(here, "../website");
const work = path.join(here, "out");
const option = (name, usual) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? usual : process.argv[i + 1]; };
const sheet = process.argv.includes("--sheet");
const only = option("scene") && Number(option("scene")) - 1;
const still = option("still") && Number(option("still"));
const FPS = Number(option("fps", sheet ? 2 : still ? 10 : 30));
const ffmpeg = process.env.FFMPEG ?? "ffmpeg";
const run = (...args) => execFileSync(ffmpeg, ["-hide_banner", "-v", "error", "-y", ...args], { stdio: ["ignore", "inherit", "inherit"] });
fs.mkdirSync(work, { recursive: true });

// The film's own files, the website's pictures and demo, and its fonts.
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json", ".webp": "image/webp" };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const places = [path.join(here, "film", name === "/" ? "index.html" : name), path.join(site, "public", name), path.join(site, "src", name)];
  const file = places.find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  res.writeHead(file ? 200 : 404, { "content-type": types[path.extname(file ?? "")] ?? "application/octet-stream" });
  if (file) fs.createReadStream(file).pipe(res); else res.end();
}).listen(0, "127.0.0.1");
await once(server, "listening");

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? (process.platform === "win32" ? "msedge" : "chrome") });
async function open() {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on("pageerror", (e) => { console.error(String(e)); process.exitCode = 1; });
  // The app's screens in the film live on the film's time, not on ours.
  await page.clock.install({ time: new Date("2026-12-26T21:15:00") });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.film);
  await page.evaluate((b) => window.film.keepTime(b), BEAT);
  return page;
}

/** Draws one scene and returns the file with its pictures. */
async function shoot(i, { name, length }) {
  const page = await open();
  await page.evaluate((n) => window.film.enter(n), i);
  await page.waitForFunction(() => [...document.querySelectorAll("iframe")].every((f) => f.contentDocument.querySelector("main")));
  await page.clock.pauseAt(new Date("2026-12-26T21:16:00"));
  const camera = await page.context().newCDPSession(page);
  const frames = still ? Math.round(still * FPS) + 1 : Math.round(length * FPS);
  const file = path.join(work, sheet ? `sheet-${i + 1}.jpg` : still ? `still-${i + 1}-${still}.png` : `scene-${i + 1}.mp4`);
  const film = spawn(ffmpeg, [
    "-hide_banner", "-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    ...(still ? ["-update", "1"] : sheet ? ["-vf", `scale=480:-1,tile=4x${Math.ceil(frames / 4)}`, "-frames:v", "1", "-q:v", "3"] : ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "8", "-pix_fmt", "yuv420p", "-r", String(FPS)]),
    file,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const began = Date.now();
  let passed = 0;
  for (let n = 0; n < frames; n++) {
    const now = Math.round((n * 1000) / FPS);
    if (now > passed) await page.clock.runFor(now - passed);
    passed = now;
    await page.evaluate((t) => { window.film.frame(t); window.film.settle(t); }, n / FPS);
    if (still && n < frames - 1) continue;
    const { data } = await camera.send("Page.captureScreenshot", { format: "jpeg", quality: sheet ? 80 : 95, optimizeForSpeed: true });
    if (!film.stdin.write(Buffer.from(data, "base64"))) await once(film.stdin, "drain");
  }
  film.stdin.end();
  const [code] = await once(film, "close");
  if (code) throw new Error(`ffmpeg stopped at scene ${i + 1}`);
  await page.close();
  console.log(`${i + 1}. ${name}: ${frames} pictures in ${Math.round((Date.now() - began) / 1000)} s`);
  return file;
}

const first = await open();
const { scenes, length } = await first.evaluate(() => ({ scenes: window.film.scenes, length: window.film.length }));
await first.close();

const wanted = scenes.map((_, i) => i).filter((i) => only === undefined || i === only);
const files = [];
const line = [...wanted].sort((a, b) => scenes[b].length - scenes[a].length);
const join = process.argv.includes("--join");
if (join) scenes.forEach((_, i) => { files[i] = path.join(work, `scene-${i + 1}.mp4`); });
await Promise.all(Array.from({ length: Number(option("workers", Math.max(1, os.cpus().length >> 1))) }, async () => {
  while (line.length) { const i = line.shift(); files[i] = await shoot(i, scenes[i]); }
}));
if (!sheet && !still && (join || only === undefined)) finish();
await browser.close();
server.close();

function finish() {
  const to = path.join(site, "public/video");
  fs.mkdirSync(to, { recursive: true });
  const sound = path.join(work, "sound.wav"), list = path.join(work, "scenes.txt");
  fs.writeFileSync(sound, soundtrack(scenes, length));
  fs.writeFileSync(list, files.map((f) => `file '${path.basename(f)}'`).join("\n"));

  // As loud as other videos on the web. Measured first, so it is only turned up
  // or down as a whole and the quiet moments stay quiet.
  const goal = "loudnorm=I=-16:TP=-1.5:LRA=14";
  const { stderr } = spawnSync(ffmpeg, ["-hide_banner", "-i", sound, "-af", `${goal}:print_format=json`, "-f", "null", "-"], { encoding: "utf8" });
  const m = JSON.parse(stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1));
  const loud = `${goal}:linear=true:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`;
  const make = (name, size, quality) => run(
    "-f", "concat", "-safe", "0", "-i", list, "-i", sound, "-t", String(length), "-vf", `scale=${size}:flags=lanczos,format=yuv420p`,
    "-c:v", "libx264", "-preset", "slow", "-tune", "animation", "-crf", quality, "-profile:v", "high", "-g", String(FPS * 5), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-af", `${loud},aresample=48000`, "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", path.join(to, name),
  );
  make("baaz-how-to.mp4", "1920:1080", "23");
  make("baaz-how-to-720.mp4", "1280:720", "25");
  run("-ss", String(scenes[1].start + 6.9), "-i", path.join(to, "baaz-how-to.mp4"), "-frames:v", "1", "-vf", "scale=1280:-1", "-c:v", "libwebp", "-quality", "84", path.join(to, "poster.webp"));

  const clock = (s) => new Date(s * 1000).toISOString().slice(11, 23);
  const cues = (rows) => `WEBVTT\n\n${rows.map(([from, until, text]) => `${clock(from)} --> ${clock(until)}${text.line ? " line:4%" : ""}\n${text.words ?? text}`).join("\n\n")}\n`;
  const said = scenes.flatMap((s) => s.captions.map(([from, until, ur, en]) => ({ from: s.start + from, until: s.start + until, ur: ur.replace(/<[^>]+>/g, ""), en })));
  fs.writeFileSync(path.join(to, "chapters.vtt"), cues(scenes.map((s) => [s.start, s.start + s.length, s.name])));
  // The film has its Roman Urdu words at the bottom, so English goes to the top.
  fs.writeFileSync(path.join(to, "english.vtt"), cues(said.map((c) => [c.from, c.until, { words: c.en, line: true }])));
  fs.writeFileSync(path.join(site, "src/content/video.ts"), `// Written by video/build.mjs together with the film itself.
export const VIDEO = ${JSON.stringify({
    seconds: Math.round(length), published: new Date().toISOString().slice(0, 10),
    chapters: scenes.map((s) => ({ at: s.start, title: s.name })), transcript: said.map((c) => ({ at: Math.round(c.from * 10) / 10, ur: c.ur, en: c.en })),
  }, null, 2)};
`);
  for (const f of fs.readdirSync(to)) console.log(f, `${(fs.statSync(path.join(to, f)).size / 1e6).toFixed(2)} MB`);
}
