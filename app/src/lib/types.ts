// Mirrors crates/engine/src/model.rs. Sizes are bytes, times are epoch ms.

export type Status = "queued" | "connecting" | "downloading" | "processing" | "paused" | "completed" | "failed";
export type Source = "manual" | "browser" | "batch" | "grabber" | "clipboard" | "share" | "import";

export interface Fault {
  code: string;
  message: string;
  http?: number;
}
export interface Header {
  name: string;
  value: string;
}
export interface Auth {
  user: string;
  password: string;
}
export type MediaOutput =
  | { kind: "video"; container: string }
  | { kind: "audio"; format: string; kbps: number | null };

export interface MediaSpec {
  selector: string;
  quality: string;
  output: MediaOutput;
  thumbnail?: string | null;
  duration?: number | null;
  site?: string | null;
  artist?: string | null;
  subtitles?: string[];
}
export interface Checksum {
  algo: string;
  value: string;
}

export interface Download {
  id: string;
  url: string;
  page: string | null;
  name: string;
  dir: string;
  path: string;
  category: string;
  queue: string;
  status: Status;
  error: Fault | null;
  retryAt: number | null;
  total: number | null;
  downloaded: number;
  resumable: boolean | null;
  mime: string | null;
  hasAuth: boolean;
  connections: number | null;
  speedLimit: number | null;
  checksum: Checksum | null;
  verified: boolean | null;
  media: MediaSpec | null;
  note: string;
  syncHours: number | null;
  source: Source;
  createdAt: number;
  completedAt: number | null;
  activeMs: number;
  segments: [number, number, number][];
}

export interface NewDownload {
  url: string;
  page?: string;
  name?: string;
  dir?: string;
  category?: string;
  queue?: string;
  paused?: boolean;
  headers?: Header[];
  auth?: Auth;
  total?: number | null;
  mime?: string | null;
  connections?: number;
  speedLimit?: number;
  checksum?: Checksum;
  media?: MediaSpec;
  note?: string;
  syncHours?: number;
  source?: Source;
}

export interface Edit {
  name?: string;
  dir?: string;
  category?: string;
  queue?: string;
  connections?: number;
  speedLimit?: number;
  checksum?: string;
  note?: string;
  syncHours?: number;
}

export interface Live {
  id: string;
  status: Status;
  downloaded: number;
  total: number | null;
  speed: number;
  eta: number | null;
  connections: number;
  /** [start, position, end, busy] */
  segments: [number, number, number, number][];
  stage: string;
  work: number | null;
}

export type WhenDone = "nothing" | "quit" | "sleep" | "shutdown";
export interface Schedule {
  on: boolean;
  start: string;
  stop: string;
  days: boolean[];
  once: boolean;
}
export interface Queue {
  id: string;
  name: string;
  running: boolean;
  maxActive: number;
  schedule: Schedule;
  whenDone: WhenDone;
}
export interface Category {
  id: string;
  name: string;
  exts: string[];
  dir: string;
  hosts: string[];
}

export interface Settings {
  downloadDir: string;
  categoryDirs: boolean;
  categories: Category[];
  connections: number;
  maxActive: number;
  retries: number;
  timeoutSecs: number;
  speedLimitOn: boolean;
  speedLimit: number;
  quotaOn: boolean;
  quotaMb: number;
  quotaHours: number;
  onDuplicate: "rename" | "overwrite" | "skip";
  userAgent: string;
  proxy: { mode: "system" | "none" | "manual"; url: string; user: string; password: string; bypass: string };
  logins: { host: string; user: string }[];
  browser: { on: boolean; ask: boolean; exts: string[]; minKb: number; skipHosts: string[] };
  videoHeight: number;
  videoContainer: string;
  audioKbps: number;
  language: "en" | "ur";
  theme: "system" | "light" | "dark";
  autostart: boolean;
  startHidden: boolean;
  closeToTray: boolean;
  notify: boolean;
  sound: boolean;
  watchClipboard: boolean;
  miniWindow: boolean;
  scanFiles: boolean;
  checkUpdates: boolean;
  welcomed: boolean;
}

export interface Probe {
  url: string;
  name: string;
  total: number | null;
  resumable: boolean;
  mime: string | null;
  category: string;
  dir: string;
  page: boolean;
  duplicate: string | null;
  free: number | null;
}

export interface Choice {
  id: string;
  label: string;
  note: string;
  height: number | null;
  codec: string;
  ext: string;
  size: number | null;
  approx: boolean;
  selector: string;
  output: MediaOutput;
}
export interface MediaInfo {
  url: string;
  title: string;
  author: string | null;
  site: string | null;
  duration: number | null;
  thumbnail: string | null;
  live: boolean;
  direct: boolean;
  videos: Choice[];
  audios: Choice[];
  subtitles: { lang: string; name: string; auto: boolean }[];
  playlist: {
    title: string;
    count: number;
    items: { url: string; title: string; duration: number | null; thumbnail: string | null }[];
  } | null;
}

export interface Found {
  url: string;
  name: string;
  page: string;
}
export interface GrabQuery {
  url: string;
  depth: number;
  sameSite: boolean;
  exts: string[];
  include: string[];
  exclude: string[];
  maxPages: number;
}
export interface Entry {
  name: string;
  size: number;
  folder: boolean;
}

export interface Stats {
  days: { date: string; bytes: number; files: number }[];
  totalBytes: number;
  totalFiles: number;
  topSpeed: number;
}
export type ToolId = "ytdlp" | "js" | "ffmpeg";
export interface ToolStatus {
  id: ToolId;
  version: string | null;
  progress: number | null;
}

export interface Platform {
  os: "windows" | "macos" | "linux" | "android" | "ios" | "web";
  mobile: boolean;
  version: string;
}
export interface BrowserLink {
  port: number;
  browsers: { id: string; name: string }[];
}

export interface Snapshot {
  downloads: Download[];
  queues: Queue[];
  settings: Settings;
  tools: ToolStatus[];
  platform: Platform;
  /** Owner/name on GitHub and the website, empty in a copy built at home. */
  links: { repo: string; site: string };
  link: BrowserLink;
}

export type EngineEvent =
  | { type: "upsert"; download: Download }
  | { type: "removed"; ids: string[] }
  | { type: "tick"; speed: number; items: Live[]; quotaWait: number | null }
  | { type: "queues"; queues: Queue[] }
  | { type: "settings"; settings: Settings }
  | { type: "finished"; download: Download }
  | { type: "failed"; download: Download }
  | { type: "queueDone"; queue: Queue }
  | { type: "tools"; tools: ToolStatus[] }
  // Sent by the app shell rather than the engine:
  | { type: "reload" }
  | { type: "back" }
  | { type: "link"; link: BrowserLink }
  | { type: "pair"; id: string; name: string; code: string }
  | { type: "power"; action: WhenDone; seconds: number }
  | { type: "incoming"; text: string; source: Source }
  | { type: "grab"; pages: number; files: number }
  | { type: "notice"; tone: "good" | "bad"; text: string; name: string };
