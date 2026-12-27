import { app, lastLanguage, NoApp, NotPaired } from "./app";
import { extOf, forbidden, host, isVideoSite, nameFromUrl } from "./common";
import type { Ask, Header, Looked, NewDownload, Rules, Stream } from "./types";
import { t } from "./words";

const WELCOME = "welcome.html";

// ------------------------------------------------------- catching downloads

const caught = chrome.downloads as typeof chrome.downloads & { onDeterminingFilename?: typeof chrome.downloads.onDeterminingFilename };
if (caught.onDeterminingFilename) {
  // Chrome holds the download until we answer, so no window flashes up.
  caught.onDeterminingFilename.addListener((item, suggest) => {
    void take(item).then((taken) => (taken ? discard(item.id) : suggest()), () => suggest());
    return true;
  });
} else {
  chrome.downloads.onCreated.addListener((item) => void take(item).then((taken) => (taken ? discard(item.id) : undefined)));
}

async function discard(id: number) {
  await chrome.downloads.cancel(id).catch(() => {});
  // A small file may have been done already.
  await chrome.downloads.removeFile(id).catch(() => {});
  await chrome.downloads.erase({ id }).catch(() => {});
}

/** Offers a download to the app; false leaves it to the browser. */
async function take(item: chrome.downloads.DownloadItem): Promise<boolean> {
  const url = item.finalUrl || item.url;
  // Private windows stay private: the app keeps a list, a private window must not.
  if (!/^https?:/.test(url) || item.incognito || item.byExtensionId || item.state !== "in_progress" || forbidden(url)) return false;
  try {
    const { browser } = await app.status();
    if (!browser.on) return false;
    // "true" waits for the next download, however long; a time is over soon.
    const { skipNext } = (await chrome.storage.session.get("skipNext")) as { skipNext?: true | number };
    if (skipNext) {
      await chrome.storage.session.remove("skipNext");
      if (skipNext === true || skipNext > Date.now()) return false;
    }
    const size = item.totalBytes > 0 ? item.totalBytes : null;
    const name = item.filename.split(/[\\/]/).pop() || nameFromUrl(url);
    if (!wanted(browser, url, name, item.mime, size, item.referrer)) return false;
    const r = await app.offer({ url, page: item.referrer || undefined, name, total: size, mime: item.mime || null, headers: await headersFor(url, item.referrer) });
    return r.taken;
  } catch {
    return false; // not running or not connected: the browser does its job
  }
}

function wanted(b: Rules, url: string, name: string, mime: string, size: number | null, page?: string): boolean {
  const skip = (h: string) => b.skipHosts.some((s) => h === s.replace(/^\*\./, "") || h.endsWith(`.${s.replace(/^\*\./, "")}`));
  if (skip(host(url)) || (page && skip(host(page)))) return false;
  if (size !== null && size < b.minKb * 1024) return false;
  if (!b.exts.length) return true;
  return [extOf(name), extOf(nameFromUrl(url)), MIME[mime]].some((e) => e && b.exts.includes(e));
}

/** For files whose names say nothing. */
const MIME: Record<string, string> = {
  "application/zip": "zip", "application/x-zip-compressed": "zip", "application/x-rar-compressed": "rar", "application/vnd.rar": "rar",
  "application/x-7z-compressed": "7z", "application/pdf": "pdf", "application/x-msdownload": "exe", "application/vnd.android.package-archive": "apk",
  "application/x-iso9660-image": "iso", "video/mp4": "mp4", "video/webm": "webm", "video/x-matroska": "mkv", "audio/mpeg": "mp3", "audio/mp4": "m4a",
};

/** What the browser itself would have sent along. */
async function headersFor(url: string, page?: string, cookies = true): Promise<Header[]> {
  const out: Header[] = [{ name: "User-Agent", value: navigator.userAgent }];
  if (page) out.push({ name: "Referer", value: page });
  if (cookies) {
    const list = await chrome.cookies.getAll({ url, partitionKey: {} }).catch(() => chrome.cookies.getAll({ url })).catch(() => []);
    if (list.length) out.push({ name: "Cookie", value: list.map((c) => `${c.name}=${c.value}`).join("; ") });
  }
  return out;
}

// ------------------------------------------------------ noticing media streams

const streams = new Map<number, Stream[]>();
const keyOf = (tab: number) => `tab:${tab}`;

/** The browser may put this script to sleep, so keep a copy outside it. */
async function streamsOf(tab: number): Promise<Stream[]> {
  if (!streams.has(tab)) streams.set(tab, ((await chrome.storage.session.get(keyOf(tab))) as Record<string, Stream[]>)[keyOf(tab)] ?? []);
  return streams.get(tab)!;
}

function kindOf(url: string, mime: string, size: number | null): Stream["kind"] | null {
  const path = url.split(/[?#]/)[0].toLowerCase();
  if (/mpegurl/.test(mime) || path.endsWith(".m3u8")) return "hls";
  if (/dash\+xml/.test(mime) || path.endsWith(".mpd")) return "dash";
  if (/\.(ts|m4s|aac|vtt|key)$/.test(path) || mime === "video/mp2t") return null; // pieces of a stream
  const media = /^(video|audio)\//.test(mime) || (/octet-stream/.test(mime) && /\.(mp4|webm|mkv|mp3|m4a|flac|ogg|wav)$/.test(path));
  return media && (size === null || size > 300_000) ? "file" : null;
}

chrome.webRequest.onHeadersReceived.addListener(
  (d) => {
    if (d.tabId < 0 || d.statusCode >= 300 || forbidden(d.url)) return;
    const head = (n: string) => d.responseHeaders?.find((h) => h.name.toLowerCase() === n)?.value ?? "";
    const whole = /\/(\d+)$/.exec(head("content-range"))?.[1] ?? head("content-length");
    const size = whole ? +whole : null;
    const mime = head("content-type").split(";")[0].trim().toLowerCase();
    const kind = kindOf(d.url, mime, size);
    if (!kind || isVideoSite(d.url)) return;
    const page = (d as { documentUrl?: string }).documentUrl ?? (d as { originUrl?: string }).originUrl ?? d.initiator ?? "";
    void streamsOf(d.tabId).then((list) => {
      if (list.length >= 40 || list.some((s) => s.url === d.url)) return;
      list.push({ url: d.url, kind, mime, size, page });
      void chrome.storage.session.set({ [keyOf(d.tabId)]: list });
      void badge(d.tabId, list.length);
    });
  },
  { urls: ["<all_urls>"], types: ["media", "xmlhttprequest", "object", "other"] },
  ["responseHeaders"],
);

const forget = (tab: number) => {
  streams.set(tab, []);
  void chrome.storage.session.remove(keyOf(tab));
  void badge(tab, 0);
};
chrome.webRequest.onBeforeRequest.addListener((d) => { if (d.tabId >= 0) forget(d.tabId); return undefined; }, { urls: ["<all_urls>"], types: ["main_frame"] });
chrome.tabs.onRemoved.addListener((tab) => {
  streams.delete(tab);
  void chrome.storage.session.remove(keyOf(tab));
});

async function badge(tabId: number, n: number) {
  await chrome.action.setBadgeText({ tabId, text: n ? String(Math.min(n, 99)) : "" }).catch(() => {});
}
void chrome.action.setBadgeBackgroundColor({ color: "#FFB020" });
void chrome.action.setBadgeTextColor?.({ color: "#171B26" });

// ------------------------------------------------- questions from the pages

chrome.runtime.onMessage.addListener((ask: Ask, sender, reply) => {
  answer(ask, sender).then(reply, (e: Error) =>
    reply({ state: "off", why: e instanceof NotPaired ? "pair" : e instanceof NoApp ? "app" : undefined, error: e.message }));
  return true;
});

async function answer(ask: Ask, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (ask.type) {
    case "look":
      return look(ask, sender);
    case "wait":
      return app.wait(ask.id);
    case "stop":
      return app.stop(ask.id);
    case "get": {
      const { info, choice } = ask;
      const media = { selector: choice.selector, quality: choice.label, output: choice.output, thumbnail: info.thumbnail, duration: info.duration, site: info.site, artist: info.author };
      const name = titleOf(ask.title || sender.tab?.title || "", info.title);
      return app.add([{ url: info.url, page: ask.page, name: `${name}.${choice.ext}`, total: choice.size, media, headers: await headersFor(info.url, ask.page, !!ask.login) }]);
    }
    case "file":
      return app.add([await fileFrom(ask.url, ask.page, titleOf(ask.title || sender.tab?.title || "", ""), ask.size)]);
    case "ask":
      return { state: "ticket", id: (await app.media({ url: ask.url, headers: await headersFor(ask.url, ask.page, !!ask.login) })).id };
    case "streams":
      return streamsOf(ask.tab);
    case "links":
      return sendLinks(ask.tab, false);
    case "welcome":
      return void chrome.tabs.create({ url: WELCOME });
    case "leave":
      return chrome.storage.session.set({ skipNext: Date.now() + 8000 });
    case "ftp":
      return void app.offer({ url: ask.url, page: ask.page }, true).catch(explain);
    case "hidden": {
      const { hidden = [] } = (await chrome.storage.local.get("hidden")) as { hidden?: string[] };
      return chrome.storage.local.set({ hidden: [...new Set([...hidden, ask.host])] });
    }
  }
}

/** Streams are called "master" or "index"; the page has a better name. */
function titleOf(page: string, own: string): string {
  if (own && !/^(master|index|playlist|manifest|video|chunklist|stream|main|hls)?[\W\d]*$/i.test(own)) return own;
  return page.replace(/^\(\d+\)\s*/, "").replace(/\s+/g, " ").trim() || own || "video";
}

async function fileFrom(url: string, page: string, title: string, size: number | null): Promise<NewDownload> {
  const own = nameFromUrl(url);
  // "videoplayback" or "1080" is no name; the page's title is.
  const name = /^[\w%-]*[a-z]{4}[\w%. -]*\.[a-z0-9]{2,4}$/i.test(own) ? own : `${title || host(page)}.${extOf(own) || "mp4"}`;
  return { url, page, name, total: size, headers: await headersFor(url, page) };
}

/** Works out what the video on a page really is, and asks for its qualities. */
async function look(ask: Extract<Ask, { type: "look" }>, sender: chrome.runtime.MessageSender): Promise<Looked> {
  await app.status(); // connected and running?
  let url = ask.page;
  let page = ask.page;
  if (!isVideoSite(ask.page) && !isVideoSite(sender.url ?? "")) {
    const all = sender.tab?.id ? await streamsOf(sender.tab.id) : [];
    const here = all.filter((s) => s.page === sender.url || host(s.page) === host(sender.url ?? ""));
    // A player loads the list of qualities first and single qualities after.
    const list = (here.length ? here : all).find((s) => s.kind !== "file");
    const direct = /^https?:/.test(ask.src) ? ask.src : undefined;
    if (direct && !/\.(m3u8|mpd)(\?|$)/.test(direct)) {
      return { state: "file", url: direct, size: all.find((s) => s.url === direct)?.size ?? null, ext: extOf(nameFromUrl(direct)) || "mp4" };
    }
    if (list) [url, page] = [list.url, list.page || page];
  } else if (isVideoSite(sender.url ?? "") && !isVideoSite(ask.page)) {
    url = sender.url!; // a player embedded in someone else's page
  }
  const { id } = await app.media({ url, headers: await headersFor(url, page, !!ask.login) });
  return { state: "ticket", id };
}

// -------------------------------------------------------------------- menus

function menus() {
  const make = (id: string, title: string, contexts: string[]) =>
    chrome.contextMenus.create({ id, title: t(title), contexts: contexts as unknown as chrome.contextMenus.CreateProperties["contexts"] });
  chrome.contextMenus.removeAll(() => {
    make("link", "Download with Baaz", ["link", "image", "video", "audio"]);
    make("video", "Download this video with Baaz…", ["page", "video"]);
    make("all", "Download all links with Baaz…", ["page"]);
    make("some", "Download selected links with Baaz…", ["selection"]);
  });
}

chrome.contextMenus.onClicked.addListener((e, tab) => {
  void (async () => {
    const page = e.pageUrl ?? tab?.url ?? "";
    if (e.menuItemId === "link") {
      const url = e.linkUrl ?? e.srcUrl ?? "";
      if (!/^(https?|ftp):/.test(url) || forbidden(url)) return;
      if (isVideoSite(url)) await app.add([{ url, page }], true);
      else await app.offer({ url, page, headers: await headersFor(url, page) }, true);
    } else if (e.menuItemId === "video") {
      if (!forbidden(page)) await app.add([{ url: page, page }], true);
    } else if (tab?.id) {
      await sendLinks(tab.id, e.menuItemId === "some");
    }
  })().catch(explain);
});

async function sendLinks(tabId: number, selected: boolean): Promise<number> {
  const found = await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, func: collect, args: [selected] });
  const seen = new Map<string, NewDownload>();
  for (const f of found) for (const [url, page] of f.result ?? []) if (!seen.has(url) && !forbidden(url)) seen.set(url, { url, page });
  const cookies = new Map<string, Header[]>();
  const items: NewDownload[] = [];
  for (const d of seen.values()) {
    const site = new URL(d.url).origin;
    if (!cookies.has(site)) cookies.set(site, await headersFor(d.url, d.page));
    items.push({ ...d, headers: cookies.get(site) });
  }
  if (items.length) await app.add(items, true);
  return items.length;
}

/** Runs inside the page. */
function collect(selected: boolean): [string, string][] {
  const sel = getSelection();
  const parts = selected && sel?.rangeCount ? Array.from({ length: sel.rangeCount }, (_, i) => sel.getRangeAt(i)) : null;
  const out: [string, string][] = [];
  for (const el of document.querySelectorAll<HTMLElement>("a[href], area[href], video[src], audio[src], source[src]")) {
    if (parts && !parts.some((r) => r.intersectsNode(el))) continue;
    const url = (el as HTMLAnchorElement).href || (el as HTMLVideoElement).src;
    if (/^(https?|ftp):/.test(url) && url.split("#")[0] !== location.href.split("#")[0]) out.push([url.split("#")[0], location.href]);
  }
  return out;
}

/** A click that led nowhere needs an answer: show the page that helps. */
function explain(e: unknown) {
  if (e instanceof NoApp || e instanceof NotPaired) void chrome.tabs.create({ url: WELCOME });
}

// ------------------------------------------------------------------ the rest

chrome.runtime.onInstalled.addListener((e) => {
  void lastLanguage().then(menus);
  if (e.reason === "install") void chrome.tabs.create({ url: WELCOME });
});
chrome.runtime.onStartup.addListener(() => void lastLanguage().then(menus));
chrome.storage.onChanged.addListener((c) => {
  if (c.language && c.language.oldValue !== c.language.newValue) void lastLanguage().then(menus);
});
