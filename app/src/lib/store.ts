import { create } from "zustand";
import { api, connect, toFault } from "./bridge";
import { isLink, isVideoSite, linksIn } from "./format";
import { faultText, setLanguage, t } from "./i18n";
import { chime } from "./sound";
import type {
  BrowserLink, Download, EngineEvent, Fault, Live, Platform, Queue, Settings, Source, ToolStatus, WhenDone,
} from "./types";

export type View = "home" | "downloads" | "video" | "grabber" | "queues" | "settings";
export type Filter = "all" | "active" | "waiting" | "done" | "failed" | `c:${string}` | `q:${string}`;

export interface Toast {
  id: number;
  text: string;
  tone: "good" | "bad" | "plain";
  action?: { label: string; run: () => void };
  /** How many finished downloads this one stands for. */
  done?: number;
}

interface State {
  ready: boolean;
  downloads: Record<string, Download>;
  /** Newest first. */
  order: string[];
  /** The order in which queues take them. */
  line: string[];
  live: Record<string, Live>;
  speed: number;
  /** One sample every half second, oldest first. */
  speedLog: number[];
  quotaWait: number | null;
  queues: Queue[];
  settings: Settings;
  tools: ToolStatus[];
  platform: Platform;
  links: { repo: string; site: string };
  link: BrowserLink;
  missing: Set<string>;

  view: View;
  filter: Filter;
  query: string;
  selected: Set<string>;
  detail: string | null;
  adding: { text: string; source: Source } | null;
  videoUrl: string;
  removing: string[] | null;
  relinking: string | null;
  pair: { id: string; name: string; code: string } | null;
  power: { action: WhenDone; until: number } | null;
  toasts: Toast[];
}

export const LOG_LENGTH = 120;

export const useStore = create<State>(() => ({
  ready: false,
  downloads: {},
  order: [],
  line: [],
  live: {},
  speed: 0,
  speedLog: Array(LOG_LENGTH).fill(0),
  quotaWait: null,
  queues: [],
  settings: null as unknown as Settings,
  tools: [],
  platform: { os: "web", mobile: false, version: "" },
  links: { repo: "", site: "" },
  link: { port: 0, browsers: [] },
  missing: new Set(),
  view: "home",
  filter: "all",
  query: "",
  selected: new Set(),
  detail: null,
  adding: null,
  videoUrl: "",
  removing: null,
  relinking: null,
  pair: null,
  power: null,
  toasts: [],
}));

const set = useStore.setState;
const get = useStore.getState;

let toastId = 0;
export function toast(text: string, tone: Toast["tone"] = "plain", action?: Toast["action"]) {
  const id = ++toastId;
  set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone, action }] }));
  setTimeout(() => dismiss(id), action ? 8000 : 4500);
}

/** One message for a burst of finished files instead of a pile of them. */
function finished(d: Download) {
  const before = get().toasts.find((x) => x.done);
  if (!before) {
    toast(t("{name} is ready", { name: d.name }), "good", { label: t("Open"), run: () => void attempt(() => api.openFile(d.id)) });
  } else {
    dismiss(before.id);
    toast(t("{n} files are ready", { n: before.done! + 1 }), "good", { label: t("Show"), run: () => go("downloads", "done") });
  }
  set((s) => ({ toasts: s.toasts.map((x) => (x.id === toastId ? { ...x, done: (before?.done ?? 0) + 1 } : x)) }));
}
export const dismiss = (id: number) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }));

/** Runs an action and shows what went wrong, if anything did. */
export async function attempt<T>(run: () => Promise<T>, done?: string): Promise<T | undefined> {
  try {
    const r = await run();
    if (done) toast(done, "good");
    return r;
  } catch (e) {
    toast(faultText(toFault(e)), "bad");
    return undefined;
  }
}

export function applyTheme(theme: Settings["theme"]) {
  const dark = theme === "dark" || (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  try {
    localStorage.setItem("theme", theme);
  } catch {
    /* private mode */
  }
}

function adopt(settings: Settings) {
  setLanguage(settings.language);
  applyTheme(settings.theme);
  set({ settings });
}

async function load() {
  const s = await api.snapshot();
  const downloads = Object.fromEntries(s.downloads.map((d) => [d.id, d]));
  const order = s.downloads.map((d) => d.id).sort((a, b) => downloads[b].createdAt - downloads[a].createdAt);
  adopt(s.settings);
  set({ ready: true, downloads, order, line: s.downloads.map((d) => d.id), queues: s.queues, tools: s.tools, platform: s.platform, links: s.links, link: s.link });
  checkMissing();
}

export async function checkMissing() {
  const ids = await api.missing().catch(() => [] as string[]);
  set({ missing: new Set(ids) });
}

function handle(e: EngineEvent) {
  switch (e.type) {
    case "upsert": {
      const d = e.download;
      set((s) => {
        const known = d.id in s.downloads;
        const running = d.status === "connecting" || d.status === "downloading" || d.status === "processing";
        const live = running || !(d.id in s.live) ? s.live : omit(s.live, [d.id]);
        return {
          downloads: { ...s.downloads, [d.id]: d },
          order: known ? s.order : [d.id, ...s.order],
          line: known ? s.line : [...s.line, d.id],
          live,
        };
      });
      break;
    }
    case "removed":
      set((s) => ({
        downloads: omit(s.downloads, e.ids),
        live: omit(s.live, e.ids),
        order: s.order.filter((id) => !e.ids.includes(id)),
        line: s.line.filter((id) => !e.ids.includes(id)),
        selected: new Set([...s.selected].filter((id) => !e.ids.includes(id))),
        detail: s.detail && e.ids.includes(s.detail) ? null : s.detail,
      }));
      break;
    case "tick":
      set((s) => ({
        speed: e.speed,
        speedLog: [...s.speedLog.slice(1 - LOG_LENGTH), e.speed],
        live: Object.fromEntries(e.items.map((i) => [i.id, i])),
        quotaWait: e.quotaWait,
      }));
      break;
    case "queues":
      set({ queues: e.queues });
      break;
    case "settings":
      adopt(e.settings);
      break;
    case "tools":
      set({ tools: e.tools });
      break;
    case "link":
      set({ link: e.link, pair: null });
      break;
    case "pair":
      set({ pair: { id: e.id, name: e.name, code: e.code } });
      break;
    case "finished":
      if (get().settings.sound) chime("done");
      finished(e.download);
      break;
    case "failed":
      if (get().settings.sound) chime("failed");
      toast(`${e.download.name}: ${faultText(e.download.error as Fault)}`, "bad");
      break;
    case "queueDone":
      toast(t("{name} has finished", { name: queueName(e.queue) }), "good");
      break;
    case "power":
      set({ power: e.action === "nothing" ? null : { action: e.action, until: Date.now() + e.seconds * 1000 } });
      break;
    case "incoming":
      takeText(e.text, e.source);
      break;
    case "notice":
      toast(t(e.text, { name: e.name }), e.tone);
      break;
    case "reload":
      void load();
      break;
    case "back":
      back();
      break;
    case "grab":
      break;
  }
}

function omit<T>(o: Record<string, T>, ids: string[]): Record<string, T> {
  const copy = { ...o };
  for (const id of ids) delete copy[id];
  return copy;
}

export const queueName = (q: Queue) =>
  q.id === "main" ? t("Main queue") : q.id === "night" ? t("Night queue") : q.name;
const BUILT_IN = /* words */ ["Video", "Music", "Documents", "Programs", "Compressed", "Images", "General"]; /* end */
export const categoryName = (c: { name: string }) => (BUILT_IN.includes(c.name) ? t(c.name) : c.name);

export async function boot() {
  await connect();
  await api.listen(handle);
  await load();
  document.documentElement.toggleAttribute("data-touch", get().platform.mobile);
  // Keeps the speed line moving, and falling to zero, while nothing runs.
  setInterval(() => {
    const s = get();
    if (s.speed === 0 && s.speedLog.some(Boolean)) set({ speedLog: [...s.speedLog.slice(1 - LOG_LENGTH), 0] });
  }, 500);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(get().settings.theme));
  addEventListener("focus", () => void checkMissing());
  if (get().platform.mobile) offerCopied();
  if (get().settings.checkUpdates && get().links.repo) setTimeout(lookForUpdate, 5000);
}

async function lookForUpdate() {
  const u = await api.checkUpdate().catch(() => null);
  if (u) toast(t("Version {v} is ready.", { v: u.version }), "good", { label: t("Get it"), run: () => void api.openUrl(u.url) });
}

/** The phone's back button undoes the last thing that opened. */
function back() {
  const menu = document.querySelector("[role=menu]");
  const dialog = [...document.querySelectorAll("dialog[open]")].at(-1);
  if (menu) menu.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  else if (dialog) dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  else if (get().detail || get().selected.size) set({ detail: null, selected: new Set() });
  else if (get().view !== "home") go("home");
  else void api.leave();
}

/** Phones only let an app see the clipboard while it is open, so look then. */
function offerCopied() {
  let last = "";
  const look = async () => {
    if (document.visibilityState !== "visible" || !get().settings.watchClipboard) return;
    const text = (await api.clipboard()).trim();
    if (text === last) return;
    last = text;
    const known = Object.values(get().downloads).some((d) => d.url === text);
    if (isLink(text) && !known) toast(t("You copied a link"), "plain", { label: t("Download"), run: () => takeText(text, "clipboard") });
  };
  document.addEventListener("visibilitychange", () => setTimeout(look, 400));
  setTimeout(look, 1200);
}

// ---------------------------------------------------------------- navigation

export function go(view: View, filter?: Filter) {
  set((s) => ({ view, filter: filter ?? s.filter, selected: new Set(), detail: null }));
}

export function openAdd(text = "", source: Source = "manual") {
  set({ adding: { text, source } });
}

/** What was pasted, dropped or shared: a video page opens the list of its
 *  qualities, anything else the add window. */
export function takeText(text: string, source: Source = "manual") {
  const links = linksIn(text);
  if (isLink(links) && isVideoSite(links)) openVideo(links);
  else openAdd(links, source);
}

export function openVideo(url: string) {
  set({ view: "video", videoUrl: url, adding: null, detail: null });
}

export function saveSettings(change: Partial<Settings>) {
  const next = { ...get().settings, ...change };
  adopt(next);
  return attempt(() => api.saveSettings(next));
}

export function reorder(id: string, before: string | null) {
  set((s) => {
    const line = s.line.filter((x) => x !== id);
    const at = before ? line.indexOf(before) : line.length;
    line.splice(at < 0 ? line.length : at, 0, id);
    return { line };
  });
  return attempt(() => api.reorder([id], before));
}

/** For a playlist, where the exact formats of each video are not known yet. */
export function videoSelector(height: number): string {
  const h = `[height<=${height}]`;
  return `bv*${h}[vcodec^=avc1]+ba[ext=m4a]/bv*${h}+ba[ext=m4a]/bv*${h}+ba/b${h}/b`;
}

// ------------------------------------------------------------------ choosing

export const isActive = (d: Download) =>
  d.status === "downloading" || d.status === "connecting" || d.status === "processing";

export function matches(d: Download, f: Filter): boolean {
  switch (f) {
    case "all":
      return true;
    case "active":
      return isActive(d);
    case "waiting":
      return d.status === "queued" || d.status === "paused";
    case "done":
      return d.status === "completed";
    case "failed":
      return d.status === "failed";
    default:
      return f.startsWith("c:") ? d.category === f.slice(2) : d.queue === f.slice(2) && d.status !== "completed";
  }
}
