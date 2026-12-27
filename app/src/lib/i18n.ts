import type { Fault, Settings } from "./types";
import { ur } from "./ur";

let lang: Settings["language"] = "en";

export function setLanguage(next: Settings["language"]) {
  lang = next;
  // Roman Urdu is Urdu written left to right in Latin letters.
  document.documentElement.lang = next === "ur" ? "ur-Latn" : "en";
}

export const language = () => lang;

/** The English sentence is the key; a missing translation shows English. */
export function t(key: string, vars?: Record<string, string | number>): string {
  let s = lang === "ur" ? (ur[key] ?? key) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** `count(3, "1 file", "{n} files")` */
export const count = (n: number, one: string, many: string) => t(n === 1 ? one : many, { n });

const FAULTS: Record<string, string> = { /* words */
  invalid_url: "This link is not valid.",
  network: "The connection dropped. Baaz will try again.",
  timeout: "The server is not answering.",
  not_found: "The server says this file no longer exists.",
  forbidden: "The server refused. The link may have expired or needs a login.",
  server: "The server has a problem right now.",
  range_lost: "The server no longer lets this download resume.",
  file_changed: "The file on the server has changed.",
  web_page: "The site sent a web page instead of the file. The link may have expired or needs a login.",
  turned_away: "The site is turning this connection away for now. Try again later, or switch between Wi-Fi and mobile data.",
  sign_in: "This website shows the video only to people who are signed in. Open it in a browser that has the Baaz extension and download it there.",
  disk_full: "The disk is full.",
  not_found_locally: "The file was moved or deleted.",
  tool_missing: "The video tools are not installed yet.",
  /* end */
};

export function faultText(f: Fault | null | undefined): string {
  if (!f) return "";
  const known = FAULTS[f.code];
  if (!known) return t(f.message);
  return f.http && f.code !== "not_found" ? `${t(known)} (${f.http})` : t(known);
}
