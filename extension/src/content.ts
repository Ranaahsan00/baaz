// The small "Download" button on videos.

import { lastLanguage } from "./app";
import { forbidden, host } from "./common";
import content from "./content.css";
import panel from "./panel.css";
import { qualities } from "./qualities";
import { ask, h, icon, show } from "./ui";
import { t } from "./words";

const BIG_ENOUGH = { width: 200, height: 110 };

let video: HTMLVideoElement | null = null;
let stop: (() => void) | null = null;
let leaving = 0;
const outer = document.createElement("div");
const root = h("div", { class: "root" });
outer.attachShadow({ mode: "closed" }).append(h("style", {}, content + panel), root);

function place() {
  if (!video) return;
  const r = video.getBoundingClientRect();
  if (!video.isConnected || r.width < BIG_ENOUGH.width || r.bottom < 40 || r.top > innerHeight - 40) return hide();
  const width = root.offsetWidth;
  root.style.top = `${Math.max(8, Math.min(r.top + 10, innerHeight - root.offsetHeight - 8))}px`;
  root.style.left = `${Math.max(8, Math.min(r.right - width - 10, innerWidth - width - 8))}px`;
}

function hide() {
  stop?.();
  stop = null;
  video = null;
  outer.remove();
}

function offer(v: HTMLVideoElement) {
  clearTimeout(leaving);
  if (stop || document.fullscreenElement) return; // the list is open: leave it alone
  if (v !== video || !outer.isConnected) {
    video = v;
    show(root, h("div", { class: "pill" },
      h("button", { class: "go", type: "button", onclick: open }, icon("download", 17), t("Download")),
      h("button", { class: "x", type: "button", title: t("Hide this button on {site}", { site: host(location.href) }), onclick: () => { void ask({ type: "hidden", host: host(location.href) }); quit(); } }, icon("close", 14))));
    document.documentElement.append(outer);
  }
  place();
}

function open() {
  const v = video!;
  const box = h("div", {});
  const title = document.title.replace(/^\(\d+\)\s*/, "");
  show(root, h("section", { class: "panel", role: "dialog", "aria-label": t("Download with Baaz") },
    h("header", {}, h("b", {}, title || t("Video on this page")), h("button", { type: "button", "aria-label": t("Close"), onclick: hide }, icon("close"))), box));
  // Sites with a feed keep the address of each video in a link around it.
  const own = v.closest("article, [role=article], [data-testid=tweet]")?.querySelector<HTMLAnchorElement>("a[href*='/status/'], a[href*='/reel/'], a[href*='/p/'], a[href*='/videos/'], a[href*='/video/']")?.href;
  const page = own && host(own) === host(location.href) ? own : location.href;
  stop = qualities(box, { look: (login) => ({ type: "look", page, src: v.currentSrc || v.src, login }), page, title }, hide);
  place();
}

/** Players lay their controls over the video, so look at everything under the mouse. */
function under(x: number, y: number, from: DocumentOrShadowRoot = document, deep = 0): HTMLVideoElement | null {
  for (const el of from.elementsFromPoint(x, y)) {
    if (el instanceof HTMLVideoElement) {
      const r = el.getBoundingClientRect();
      if (r.width >= BIG_ENOUGH.width && r.height >= BIG_ENOUGH.height) return el;
    }
    const inner = el.shadowRoot && deep < 4 && el !== outer ? under(x, y, el.shadowRoot, deep + 1) : null;
    if (inner) return inner;
  }
  return null;
}

let waiting = false;
function move(e: PointerEvent) {
  if (waiting || e.pointerType === "touch") return;
  waiting = true;
  setTimeout(() => {
    waiting = false;
    if (e.composedPath()[0] === outer || outer.matches(":hover")) return clearTimeout(leaving);
    const v = under(e.clientX, e.clientY);
    if (v) return offer(v);
    if (video && !stop) {
      clearTimeout(leaving);
      leaving = window.setTimeout(hide, 900);
    }
  }, 80);
}

function played(e: Event) {
  if (e.target instanceof HTMLVideoElement && !stop && e.target.offsetWidth >= BIG_ENOUGH.width) {
    offer(e.target);
    leaving = window.setTimeout(() => !stop && hide(), 5000);
  }
}

/** Links that are not simply followed. */
function press(e: MouseEvent) {
  const link = e.composedPath().find((el): el is HTMLAnchorElement => el instanceof HTMLAnchorElement && !!el.href);
  if (!link || !e.isTrusted || e.button) return;
  if (e.type === "pointerdown") {
    if (e.altKey) void ask({ type: "leave" });
  } else if (link.protocol === "ftp:" && !e.altKey) {
    e.preventDefault();
    void ask({ type: "ftp", url: link.href, page: location.href });
  }
}

const away = (e: PointerEvent) => stop && e.target !== outer && hide();
function quit() {
  hide();
  document.removeEventListener("pointermove", move);
  document.removeEventListener("play", played, true);
}

void (async () => {
  document.addEventListener("pointerdown", press, true);
  document.addEventListener("click", press, true);
  if (forbidden(location.href)) return;
  await lastLanguage();
  const { hidden = [] } = (await chrome.storage.local.get("hidden")) as { hidden?: string[] };
  if (hidden.includes(host(location.href))) return;
  document.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("play", played, true);
  document.addEventListener("pointerdown", away, true);
  document.addEventListener("fullscreenchange", hide);
  addEventListener("scroll", place, { passive: true, capture: true });
  addEventListener("resize", place);
})();
