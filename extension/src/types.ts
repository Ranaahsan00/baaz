// What the app answers; see app/src-tauri/src/link.rs.

export interface Header { name: string; value: string }

export interface NewDownload {
  url: string;
  page?: string;
  name?: string;
  total?: number | null;
  mime?: string | null;
  headers?: Header[];
  media?: Record<string, unknown>;
}

export interface Rules {
  on: boolean;
  ask: boolean;
  exts: string[];
  minKb: number;
  skipHosts: string[];
}

export interface Status {
  version: string;
  language: "en" | "ur";
  theme: "system" | "light" | "dark";
  browser: Rules;
  videoHeight: number;
  audioKbps: number;
  limitOn: boolean;
  limit: number;
  speed: number;
  active: { id: string; name: string; total: number | null; downloaded: number; speed: number }[];
}

export interface Choice {
  id: string;
  label: string;
  note: string;
  height: number | null;
  ext: string;
  size: number | null;
  approx: boolean;
  selector: string;
  output: unknown;
}

export interface MediaInfo {
  url: string;
  title: string;
  author: string | null;
  site: string | null;
  duration: number | null;
  thumbnail: string | null;
  direct: boolean;
  videos: Choice[];
  audios: Choice[];
}

export type Wait =
  | { state: "working"; tools: number | null }
  | { state: "done"; info: MediaInfo }
  | { state: "failed"; fault: { code: string; message: string } };

/** A stream or media file a page has loaded. */
export interface Stream {
  url: string;
  kind: "hls" | "dash" | "file";
  mime: string;
  size: number | null;
  /** The page or frame that loaded it; servers often check this. */
  page: string;
}

/** Messages to the background script. */
export type Ask =
  | { type: "look"; page: string; src: string; login?: boolean }
  /** The same for one known address, picked in the popup. */
  | { type: "ask"; url: string; page: string; login?: boolean }
  | { type: "wait"; id: string }
  | { type: "stop"; id: string }
  | { type: "get"; login?: boolean; info: MediaInfo; choice: Choice; title: string; page: string }
  | { type: "file"; url: string; page: string; title: string; size: number | null }
  | { type: "hidden"; host: string }
  /** Alt is held on a link: the browser keeps what comes next. */
  | { type: "leave" }
  /** A link browsers no longer open themselves. */
  | { type: "ftp"; url: string; page: string }
  | { type: "streams"; tab: number }
  | { type: "links"; tab: number }
  | { type: "welcome" };

export type Looked =
  | { state: "ticket"; id: string }
  | { state: "file"; url: string; size: number | null; ext: string }
  | { state: "off"; why: "app" | "pair" };
