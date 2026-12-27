// Talks to the Baaz app on this computer.

import type { MediaInfo, NewDownload, Status, Wait } from "./types";
import { setLanguage } from "./words";

const PORTS = Array.from({ length: 9 }, (_, i) => 47321 + i);

/** The app is not running. */
export class NoApp extends Error {}
/** It runs, but the user has not allowed this browser yet. */
export class NotPaired extends Error {}

interface Saved {
  port?: number;
  token?: string;
}

let port = 0;
let downUntil = 0;
const saved = () => chrome.storage.local.get(["port", "token"]) as Promise<Saved>;

async function post(p: number, path: string, body: unknown, token: string | undefined, ms: number): Promise<Response> {
  return fetch(`http://127.0.0.1:${p}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-baaz": "1", ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body ?? {}),
    signal: AbortSignal.timeout(ms),
  });
}

export interface Hello {
  version: string;
  language: string;
  paired: boolean;
}

async function greet(p: number, token?: string): Promise<Hello> {
  const r = await post(p, "/hello", {}, token, 2500);
  const h = await r.json();
  if (h.app !== "baaz") throw new Error("someone else");
  if (port !== p) {
    port = p;
    void chrome.storage.local.set({ port: p });
  }
  setLanguage(h.language);
  void chrome.storage.local.set({ language: h.language });
  return h;
}

/** Finds the app. `patient` looks again even if it was missing a moment ago. */
export async function hello(patient = false): Promise<Hello> {
  if (!patient && Date.now() < downUntil) throw new NoApp();
  const s = await saved();
  const last = port || s.port;
  if (last) {
    try {
      return await greet(last, s.token);
    } catch {
      /* moved or closed */
    }
  }
  try {
    return await Promise.any(PORTS.filter((p) => p !== last).map((p) => greet(p, s.token)));
  } catch {
    // Asking a closed port takes a second or two, so do not do it for every
    // single download while the app is closed.
    downUntil = Date.now() + 10_000;
    port = 0;
    throw new NoApp();
  }
}

async function call<T>(path: string, body?: unknown, ms = 5000): Promise<T> {
  if (!port) await hello();
  const { token } = await saved();
  if (!token) throw new NotPaired();
  let r: Response;
  try {
    r = await post(port, path, body, token, ms);
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") throw e;
    await hello(true); // perhaps it restarted on another port
    r = await post(port, path, body, token, ms);
  }
  if (r.status === 401) throw new NotPaired();
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `HTTP ${r.status}`);
  const text = await r.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const app = {
  async status(): Promise<Status> {
    const s = await call<Status>("/status");
    setLanguage(s.language);
    return s;
  },
  offer: (download: NewDownload, direct = false) => call<{ taken: boolean; why?: string }>("/offer", { download, direct }, 15_000),
  add: (items: NewDownload[], ask = false) => call<{ ids: string[] }>("/add", { items, ask }),
  media: (q: { url: string; headers: { name: string; value: string }[] }) => call<{ id: string }>("/media", q),
  wait: (id: string) => call<Wait>("/media/wait", { id }, 8000),
  stop: (id: string) => call<void>("/media/stop", { id }),
  set: (s: { capture?: boolean; limit?: boolean }) => call<void>("/switch", s),
  open: () => call<void>("/open"),

  async pair(name: string, code: string): Promise<string> {
    const r = await post(port, "/pair", { name, code }, undefined, 5000);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()).id;
  },
  async pairAnswer(id: string): Promise<"waiting" | "allowed" | "denied"> {
    const a = await (await post(port, "/pair/wait", { id }, undefined, 5000)).json();
    if (a.state === "allowed") await chrome.storage.local.set({ token: a.token });
    return a.state;
  },
};

/** Before the first answer from the app, speak the language it used last. */
export async function lastLanguage() {
  setLanguage(((await chrome.storage.local.get("language")) as { language?: string }).language ?? "en");
}

export type { MediaInfo };
