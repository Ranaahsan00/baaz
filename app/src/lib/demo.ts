// The whole app running on pretend downloads: used by the website's live demo,
// by the how-to video, and for working on the screens without the engine.

import { extOf, isLink } from "./format";
import type { Api } from "./bridge";
import type {
  Category, Choice, Download, EngineEvent, Live, MediaInfo, NewDownload, Queue, Settings, Snapshot, ToolStatus,
} from "./types";

const MB = 1024 * 1024;
const GB = 1024 * MB;

const cat = (id: string, name: string, exts: string): Category => ({ id, name, exts: exts.split(" ").filter(Boolean), dir: "", hosts: [] });
const CATEGORIES = [
  cat("video", "Video", "mp4 mkv webm avi mov wmv flv m4v ts"),
  cat("music", "Music", "mp3 m4a aac flac wav ogg opus"),
  cat("documents", "Documents", "pdf doc docx xls xlsx ppt pptx txt csv epub"),
  cat("programs", "Programs", "exe msi apk dmg pkg deb rpm appimage iso img"),
  cat("compressed", "Compressed", "zip rar 7z gz tar xz bz2"),
  cat("images", "Images", "jpg jpeg png webp gif svg"),
  cat("general", "General", ""),
];

const SETTINGS: Settings = {
  downloadDir: "C:\\Users\\You\\Downloads\\Baaz",
  categoryDirs: true,
  categories: CATEGORIES,
  connections: 8,
  maxActive: 4,
  retries: 10,
  timeoutSecs: 30,
  speedLimitOn: false,
  speedLimit: 2 * MB,
  quotaOn: false,
  quotaMb: 1024,
  quotaHours: 5,
  onDuplicate: "rename",
  userAgent: "",
  proxy: { mode: "system", url: "", user: "", password: "", bypass: "" },
  logins: [],
  browser: { on: true, ask: true, exts: CATEGORIES.slice(0, 5).flatMap((c) => c.exts), minKb: 0, skipHosts: [] },
  videoHeight: 1080,
  videoContainer: "mp4",
  audioKbps: 192,
  language: "en",
  theme: "light",
  autostart: true,
  startHidden: true,
  closeToTray: true,
  notify: true,
  sound: false,
  watchClipboard: true,
  miniWindow: false,
  scanFiles: false,
  checkUpdates: true,
  welcomed: true,
};

const queue = (id: string, name: string, running: boolean, on: boolean): Queue => ({
  id, name, running, maxActive: 4, whenDone: "nothing",
  schedule: { on, start: "02:00", stop: "07:00", days: Array(7).fill(true), once: false },
});

interface Sim {
  d: Download;
  segs: { start: number; pos: number; end: number; busy: boolean; pace: number }[];
  speed: number;
  peak: number;
  wait: number;
}

const wave = (name: string, seed: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="hsl(${seed},62%,58%)"/><stop offset="1" stop-color="hsl(${seed + 40},70%,30%)"/></linearGradient></defs><rect width="320" height="180" fill="url(#a)"/><path d="M0 130Q60 ${90 - (seed % 30)} 120 126T320 108V180H0Z" fill="hsl(${seed + 60},45%,20%)" opacity=".55"/><path d="M0 152Q90 116 170 150T320 140V180H0Z" fill="hsl(${seed + 70},50%,12%)" opacity=".75"/><circle cx="246" cy="52" r="20" fill="#fff" opacity=".85"/></svg><!--${name}-->`,
  )}`;

export function createDemo(): Api {
  const q = new URLSearchParams(location.search);
  const settings: Settings = structuredClone(SETTINGS);
  if (q.get("lang") === "ur") settings.language = "ur";
  const theme = q.get("theme");
  if (theme === "dark" || theme === "light" || theme === "system") settings.theme = theme;
  let queues = [queue("main", "Main queue", true, false), queue("night", "Night queue", false, true)];
  // The how-to video (see /video) begins with nothing to do and one link copied,
  // and cannot wait as long as a real download takes.
  const film = q.has("film");
  if (film) settings.connections = 16;
  const copied = film ? "https://example.org/shaadi-ki-video.mp4" : "https://download.example.org/blender-6.2-windows-x64.msi";
  const listeners = new Set<(e: EngineEvent) => void>();
  const emit = (e: EngineEvent) => listeners.forEach((f) => f(e));
  const sims = new Map<string, Sim>();
  const list = new Map<string, Download>();
  let tools: ToolStatus[] = [
    { id: "ytdlp", version: "2026.12.12", progress: null },
    { id: "js", version: "2.9.10", progress: null },
    { id: "ffmpeg", version: "6.1.1", progress: null },
  ];
  let n = 0;
  // Repeatable "random" numbers, so recordings come out the same every time.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) % 10_000) / 10_000;

  const categoryOf = (name: string) => CATEGORIES.find((c) => c.exts.includes(extOf(name)))?.id ?? "general";
  const folder = (c: string) => `${settings.downloadDir}\\${CATEGORIES.find((x) => x.id === c)?.name ?? ""}`;

  function make(x: Partial<Download> & { name: string; total: number }): Download {
    const category = x.category ?? categoryOf(x.name);
    const dir = folder(category);
    return {
      id: `d${++n}`, url: `https://download.example.org/${encodeURIComponent(x.name)}`, page: null, dir, path: `${dir}\\${x.name}`,
      category, queue: "main", status: "completed", error: null, retryAt: null, downloaded: x.total, resumable: true, mime: null,
      hasAuth: false, connections: null, speedLimit: null, checksum: null, verified: null, media: null, note: "", syncHours: null,
      source: "manual", createdAt: Date.now(), completedAt: null, activeMs: 0, segments: [], ...x,
    };
  }

  function run(d: Download, done: number, peak: number, wait = 0): Download & { total: number } {
    const size = d.total!;
    const count = d.connections ?? settings.connections;
    const segs = Array.from({ length: count }, (_, i) => {
      const start = Math.floor((size / count) * i);
      const end = i === count - 1 ? size : Math.floor((size / count) * (i + 1));
      const fill = Math.min(0.97, done * (0.72 + 0.56 * rnd()));
      return { start, pos: start + Math.floor((end - start) * fill), end, busy: true, pace: 0.7 + rnd() * 0.6 };
    });
    sims.set(d.id, { d, segs, speed: done && !wait ? peak * 0.92 : 0, peak, wait });
    d.status = wait ? "connecting" : "downloading";
    d.downloaded = segs.reduce((a, s) => a + s.pos - s.start, 0);
    return d as Download & { total: number };
  }
  const resting = (id: string) => id !== "main" && !queues.find((q) => q.id === id)?.running;
  const put = (d: Download) => {
    list.set(d.id, d);
    emit({ type: "upsert", download: { ...d } });
  };

  const day = 86_400_000;
  const old = (name: string, mb: number, ago: number, extra: Omit<Partial<Download>, "total"> = {}) => {
    const at = Date.now() - ago * day;
    const d = make({ name, total: mb * MB, createdAt: at, completedAt: at + 90_000, activeMs: (mb / 11) * 1000, ...extra });
    list.set(d.id, d);
  };
  const video = (quality: string, hue: number, name: string, secs: number) => ({
    selector: "", quality, output: { kind: "video" as const, container: "mp4" }, thumbnail: wave(name, hue), duration: secs, site: "Vimeo",
  });
  if (q.get("empty") === null) {
    old("Blender-5.0-windows-x64.msi", 412, 6.2, { url: "https://download.blender.org/release/blender-5.0.msi" });
    old("Class notes – Semester 5.pdf", 18.4, 5.1, { url: "https://drive.example.edu/notes.pdf" });
    old("Karachi skyline wallpaper pack.zip", 236, 4.3, { url: "https://wallpapers.example.org/karachi.zip" });
    old("Tears of Steel (1080p).mp4", 738, 3.2, { url: "https://vimeo.com/tears-of-steel", media: video("1080p", 210, "tos", 734) });
    old("Sufi evening – live session.mp3", 41, 2.2, { url: "https://audio.example.org/sufi.mp3" });
    old("LibreOffice 26.8 Setup.exe", 356, 1.4, { url: "https://download.documentfoundation.org/lo.exe" });
    old("Budget 2027.xlsx", 1.2, 0.5, { url: "https://sheets.example.org/budget.xlsx" });
    old("Family trip – Hunza.zip", 1240, 0.2, { url: "https://photos.example.org/hunza.zip" });
  }
  if (q.get("empty") === null && !film) {
    const wait = make({ name: "linuxmint-23-cinnamon-64bit.iso", total: 2.9 * GB, downloaded: 0, status: "queued", queue: "night", createdAt: Date.now() - 5000, url: "https://mirrors.kernel.org/linuxmint/mint.iso" });
    list.set(wait.id, wait);
    const paused = make({ name: "Open textbook – Physics.epub", total: 86 * MB, downloaded: 51 * MB, status: "paused", createdAt: Date.now() - 4000, url: "https://openstax.org/physics.epub" });
    paused.segments = [[0, 30 * MB, 43 * MB], [43 * MB, 64 * MB, 86 * MB]];
    list.set(paused.id, paused);
    for (const [d, done, peak] of [
      [make({ name: "ubuntu-26.04-desktop-amd64.iso", total: 5.8 * GB, createdAt: Date.now() - 3000, url: "https://releases.ubuntu.com/26.04/ubuntu.iso" }), 0.46, 9.4 * MB],
      [make({ name: "Big Buck Bunny (2160p).mp4", total: 633 * MB, createdAt: Date.now() - 2000, url: "https://vimeo.com/big-buck-bunny", media: video("2160p", 95, "bbb", 634) }), 0.31, 6.2 * MB],
    ] as [Download, number, number][])
      list.set(d.id, run(d, done, peak));
  }

  // Inside a page of the website the downloads rest while nobody can see them.
  let seen = true;
  if (parent !== window) new IntersectionObserver(([e]) => { seen = e!.isIntersecting; }).observe(document.documentElement);

  const STEP = 500;
  setInterval(() => {
    if (!seen) return;
    const items: Live[] = [];
    const limit = settings.speedLimitOn ? settings.speedLimit : Infinity;
    const busy = [...sims.values()].filter((s) => s.wait <= 0);
    const share = limit / Math.max(1, busy.length);
    for (const s of sims.values()) {
      const { d } = s;
      if (s.wait > 0) {
        s.wait -= STEP;
        if (s.wait <= 0) put(Object.assign(d, { status: "downloading" }));
        items.push(live(s));
        continue;
      }
      const cap = Math.min(share, d.speedLimit ?? Infinity);
      const want = Math.min(s.peak * (0.86 + rnd() * 0.28), cap);
      s.speed += (want - s.speed) * 0.35;
      let left = ((s.speed * STEP) / 1000) * (film ? 5 : 1);
      const open = s.segs.filter((x) => x.busy);
      const pace = open.reduce((a, x) => a + x.pace, 0);
      for (const x of open) {
        const got = Math.min(x.end - x.pos, (left * x.pace) / pace);
        x.pos += got;
        if (x.pos >= x.end - 1) {
          x.pos = x.end;
          x.busy = false;
          // Same rule as the real engine: help whoever has the most left.
          const big = s.segs.filter((y) => y.busy).sort((a, b) => b.end - b.pos - (a.end - a.pos))[0];
          if (big && big.end - big.pos > MB) {
            const mid = Math.floor((big.pos + big.end) / 2);
            s.segs.push({ start: mid, pos: mid, end: big.end, busy: true, pace: x.pace });
            big.end = mid;
            s.segs.sort((a, b) => a.start - b.start);
          }
        }
      }
      d.downloaded = Math.round(s.segs.reduce((a, x) => a + x.pos - x.start, 0));
      d.activeMs += STEP;
      if (d.downloaded >= d.total! - 2) {
        sims.delete(d.id);
        Object.assign(d, { status: "completed", downloaded: d.total, completedAt: Date.now() });
        put(d);
        emit({ type: "finished", download: { ...d } });
        pump();
      } else items.push(live(s));
    }
    if (items.length || busy.length) emit({ type: "tick", speed: items.reduce((a, i) => a + i.speed, 0), items, quotaWait: null });
  }, STEP);

  function live(s: Sim): Live {
    const left = s.d.total! - s.d.downloaded;
    return {
      id: s.d.id, status: s.wait > 0 ? "connecting" : "downloading", downloaded: s.d.downloaded, total: s.d.total, speed: Math.round(s.speed),
      eta: s.speed > 0 ? Math.round(left / s.speed) : null, connections: s.segs.filter((x) => x.busy).length,
      segments: s.segs.map((x) => [x.start, x.pos, x.end, x.busy ? 1 : 0]), stage: "", work: null,
    };
  }

  function pump() {
    for (const d of list.values()) {
      if (sims.size >= settings.maxActive) return;
      const on = queues.find((x) => x.id === d.queue)?.running;
      if (d.status === "queued" && on) put(run(d, d.downloaded / d.total!, (film ? 42 : 5 + rnd() * 7) * MB, 900));
    }
  }

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const nameOf = (url: string) => {
    try {
      const u = new URL(url);
      return decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "") || u.hostname;
    } catch {
      return "download";
    }
  };
  const sizeOf = (url: string) => (film ? 2.1 * GB : ([...url].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % 900) * MB + 24 * MB);

  function qualities(url: string): MediaInfo {
    const secs = 634;
    const v = (h: number, note: string, mb: number, fps = ""): Choice => ({
      id: `v${h}`, label: `${h}p${fps}`, note, height: h, codec: h > 1080 ? "VP9" : "H.264", ext: "mp4", size: mb * MB, approx: false, selector: "", output: { kind: "video", container: "mp4" },
    });
    const a = (k: number): Choice => ({
      id: `mp3-${k}`, label: `MP3 ${k}`, note: "kbps", height: null, codec: "MP3", ext: "mp3", size: secs * k * 125, approx: true, selector: "", output: { kind: "audio", format: "mp3", kbps: k },
    });
    return {
      url, title: "Big Buck Bunny – Blender Foundation", author: "Blender", site: "Vimeo", duration: secs, thumbnail: wave("bbb", 95), live: false, direct: false,
      videos: [v(2160, "4K", 633, "60"), v(1440, "2K", 341, "60"), v(1080, "Full HD", 158, "60"), v(720, "HD", 84), v(480, "", 41), v(360, "", 24)],
      audios: [a(320), a(192), a(128), { ...a(128), id: "original", label: "M4A", note: "Original", codec: "AAC", ext: "m4a", approx: false, output: { kind: "audio", format: "m4a", kbps: null } }],
      subtitles: [{ lang: "en", name: "English", auto: false }, { lang: "ur", name: "Urdu", auto: true }],
      playlist: null,
    };
  }

  const each = (ids: string[], f: (d: Download) => void) => ids.forEach((id) => list.has(id) && f(list.get(id)!));
  const stop = (d: Download, status: Download["status"]) => {
    const s = sims.get(d.id);
    if (s) d.segments = s.segs.map((x) => [x.start, x.pos, x.end]);
    sims.delete(d.id);
    put(Object.assign(d, { status }));
  };

  return {
    async snapshot(): Promise<Snapshot> {
      return {
        downloads: [...list.values()].map((d) => ({ ...d })), queues, settings: structuredClone(settings), tools,
        platform: { os: "web", mobile: false, version: "1.1.0" }, links: { repo: "", site: "" }, link: { port: 47321, browsers: [{ id: "x", name: "Chrome" }] },
      };
    },
    async listen(f) {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    async add(items: NewDownload[]) {
      const ids = items.map((x) => {
        const name = x.name || nameOf(x.url);
        const d = make({ name, total: x.total ?? sizeOf(x.url), url: x.url, media: x.media ?? null, queue: x.queue ?? "main", source: x.source ?? "manual", connections: x.connections ?? null, speedLimit: x.speedLimit ?? null, note: x.note ?? "" });
        d.downloaded = 0;
        d.status = x.paused && !resting(d.queue) ? "paused" : "queued";
        put(d);
        return d.id;
      });
      pump();
      return ids;
    },
    async probe(url) {
      await wait(650);
      if (!isLink(url)) throw { code: "invalid_url", message: "This link is not valid" };
      const name = nameOf(url);
      const category = categoryOf(name);
      return { url, name, total: sizeOf(url), resumable: true, mime: null, category, dir: folder(category), page: !extOf(name), duplicate: null, free: 214 * GB };
    },
    async media(url) {
      await wait(1100);
      return qualities(url);
    },
    async cancelLookup() {},
    async grab(query) {
      const names = ["gallery-01.jpg", "gallery-02.jpg", "gallery-03.jpg", "brochure.pdf", "price-list.xlsx", "intro.mp4", "podcast-ep1.mp3", "source.zip"];
      for (let i = 1; i <= 6; i++) {
        await wait(260);
        emit({ type: "grab", pages: i * 3, files: Math.min(names.length, i + 2) });
      }
      const site = query.url.replace(/\/$/, "");
      return names.filter((x) => !query.exts.length || query.exts.includes(extOf(x))).map((name) => ({ name, url: `${site}/files/${name}`, page: site }));
    },
    async peek() {
      await wait(500);
      return ["photos/", "photos/IMG_2041.jpg", "photos/IMG_2042.jpg", "photos/IMG_2043.jpg", "map.pdf", "readme.txt"].map((name, i) => ({ name, size: name.endsWith("/") ? 0 : (i * 3.7 + 0.4) * MB, folder: name.endsWith("/") }));
    },
    async expand(text) {
      const m = text.match(/^(.*)\[(\d+)-(\d+)\](.*)$/);
      if (!m) return text.match(/https?:\/\/\S+/g) ?? [];
      const [, a, from, to, b] = m;
      const out = [];
      for (let i = +from; i <= Math.min(+to, +from + 499); i++) out.push(a + String(i).padStart(from.length, "0") + b);
      return out;
    },
    async readList(text) {
      return (text.match(/https?:\/\/\S+/g) ?? []).map((url) => ({ url }));
    },
    async exportList() {
      return JSON.stringify([...list.values()].map((d) => ({ url: d.url, name: d.name })), null, 2);
    },
    async start(ids) {
      each(ids, (d) => {
        if (d.status === "completed" || sims.has(d.id)) return;
        put(run(d, d.downloaded / d.total!, (5 + rnd() * 7) * MB, 700));
      });
    },
    async pause(ids) {
      each(ids, (d) => d.status !== "completed" && stop(d, "paused"));
    },
    async pauseAll() {
      each([...list.keys()], (d) => (sims.has(d.id) || (d.status === "queued" && !resting(d.queue))) && stop(d, "paused"));
    },
    async resumeAll() {
      each([...list.keys()], (d) => (d.status === "paused" || d.status === "failed") && put(Object.assign(d, { status: "queued" })));
      pump();
    },
    async remove(ids) {
      ids.forEach((id) => (sims.delete(id), list.delete(id)));
      emit({ type: "removed", ids });
    },
    async restart(id) {
      each([id], (d) => put(run(Object.assign(d, { downloaded: 0 }), 0, 8 * MB, 700)));
    },
    async relink() {},
    async edit(id, e) {
      each([id], (d) => {
        const { checksum: _, ...rest } = e;
        if (e.queue && e.queue !== d.queue && resting(e.queue) && d.status !== "completed") stop(d, "queued");
        put(Object.assign(d, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined))));
      });
    },
    async reorder() {},
    async missing() {
      return [];
    },
    async checksum() {
      await wait(700);
      return "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
    },
    async openFile() {},
    async openFolder() {},
    async shareFile() {},
    async openUrl(url) {
      window.open(url, "_blank", "noopener");
    },
    async pickFolder() {
      return "D:\\Downloads";
    },
    async pickTextFile() {
      return "https://example.org/files/one.zip\nhttps://example.org/files/two.zip";
    },
    async saveTextFile() {
      return true;
    },
    async clipboard() {
      return copied;
    },
    async saveQueue(x) {
      queues = queues.some((o) => o.id === x.id) ? queues.map((o) => (o.id === x.id ? x : o)) : [...queues, { ...x, id: x.id || `q${++n}` }];
      emit({ type: "queues", queues });
    },
    async deleteQueue(id) {
      queues = queues.filter((x) => x.id !== id);
      emit({ type: "queues", queues });
    },
    async runQueue(id, on) {
      queues = queues.map((x) => (x.id === id ? { ...x, running: on } : x));
      emit({ type: "queues", queues });
      if (on) {
        each([...list.keys()], (d) => d.queue === id && d.status === "paused" && put(Object.assign(d, { status: "queued" })));
        pump();
      } else each([...list.keys()], (d) => d.queue === id && sims.has(d.id) && stop(d, "queued"));
    },
    async saveSettings(s) {
      Object.assign(settings, structuredClone(s));
      emit({ type: "settings", settings: structuredClone(settings) });
    },
    async saveLogin(host, user) {
      settings.logins = [...settings.logins.filter((l) => l.host !== host), { host, user }];
      emit({ type: "settings", settings: structuredClone(settings) });
    },
    async removeLogin(host) {
      settings.logins = settings.logins.filter((l) => l.host !== host);
      emit({ type: "settings", settings: structuredClone(settings) });
    },
    async stats(days) {
      const shape = [2.1, 0.6, 3.4, 1.2, 0, 4.8, 2.7, 1.1, 5.2, 0.9, 2.4, 3.1, 1.7, 2.6];
      return {
        days: Array.from({ length: days }, (_, i) => {
          const back = days - 1 - i;
          return { date: new Date(Date.now() - back * day).toISOString().slice(0, 10), bytes: shape[(shape.length - 1 - back + 140) % shape.length] * GB, files: 2 + (i % 5) };
        }),
        totalBytes: 486 * GB, totalFiles: 1284, topSpeed: 38.4 * MB,
      };
    },
    async installTools() {
      for (let p = 0; p <= 1; p += 0.1) {
        tools = tools.map((x) => ({ ...x, progress: p }));
        emit({ type: "tools", tools });
        await wait(120);
      }
      tools = tools.map((x) => ({ ...x, progress: null }));
      emit({ type: "tools", tools });
    },
    async answerPair() {},
    async unpair() {},
    async saveExtension() {
      return "C:\\Users\\You\\Downloads\\Baaz\\Browser extension";
    },
    async power() {
      emit({ type: "power", action: "nothing", seconds: 0 });
    },
    async checkUpdate() {
      return null;
    },
    async promptGet() {
      const url = "https://releases.ubuntu.com/26.04/ubuntu-26.04-desktop-amd64.iso";
      return { download: { url }, probe: { url, name: "ubuntu-26.04-desktop-amd64.iso", total: 5.8 * GB, resumable: true, mime: null, category: "programs", dir: folder("programs"), page: false, duplicate: null, free: 214 * GB } };
    },
    async promptAnswer() {},
    async showMain() {},
    async leave() {},
  };
}
