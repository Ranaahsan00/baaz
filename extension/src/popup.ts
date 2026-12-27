import { app, hello, lastLanguage, NoApp, NotPaired } from "./app";
import { bytes, extOf, forbidden, host, isVideoSite, nameFromUrl } from "./common";
import { qualities } from "./qualities";
import type { Status, Stream } from "./types";
import { ask, h, icon, show } from "./ui";
import { t } from "./words";

const main = document.getElementById("app")!;
const welcome = () => { void ask({ type: "welcome" }); close(); };

function top(note: string, connected: boolean) {
  return h("div", { class: "top" }, h("img", { src: "icons/mark.svg", width: 30, height: 30, alt: "" }), h("b", {}, "Baaz", h("small", {}, note)),
    connected && h("button", { type: "button", onclick: () => void app.open().then(() => close()) }, icon("open", 14), t("Open Baaz")));
}

function help(e: unknown) {
  const paired = !(e instanceof NotPaired);
  show(main, top(paired ? t("Baaz is not open.") : `${t("Connect")}…`, false),
    h("section", { class: "help" },
      h("h2", {}, paired ? t("Open the Baaz app") : t("Connect this browser to Baaz")),
      h("p", {}, paired ? t("The app is not open, or not installed yet.") : t("Your downloads then go to Baaz by themselves: faster, and safe to pause.")),
      h("div", { class: "buttons" }, paired
        ? [h("a", { class: "main", href: "baaz://open" }, t("Open Baaz")), h("button", { class: "plain", type: "button", onclick: () => void start() }, t("Try again")), h("button", { class: "plain", type: "button", onclick: welcome }, t("Get Baaz"))]
        : h("button", { class: "main", type: "button", onclick: welcome }, t("Connect")))));
}

function toggle(label: string, on: boolean, change: (on: boolean) => unknown, small?: string) {
  const b = h("button", { class: "switch", type: "button", role: "switch", "aria-checked": String(on), "aria-label": label });
  b.addEventListener("click", () => {
    const next = b.getAttribute("aria-checked") !== "true";
    b.setAttribute("aria-checked", String(next));
    void change(next);
  });
  return h("div", { class: "line" }, h("span", {}, label, small && h("small", {}, small)), b);
}

const running = h("section", {});
function active(s: Status) {
  running.hidden = !s.active.length;
  show(running, h("h2", {}, t("Downloading now")), s.active.map((d) =>
    h("div", { class: "item" }, h("div", {}, h("b", { title: d.name }, d.name), h("span", {}, `${bytes(d.speed)}/s`)),
      h("progress", d.total ? { max: d.total, value: Math.min(d.downloaded, d.total) } : {}))));
}

async function start() {
  let s: Status;
  try {
    if (!(await hello(true)).paired) throw new NotPaired();
    s = await app.status();
  } catch (e) {
    return help(e instanceof NotPaired ? e : new NoApp());
  }
  document.documentElement.dataset.theme = s.theme === "system" ? "" : s.theme;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const page = tab?.url ?? "";
  const web = /^https?:/.test(page) && !forbidden(page);
  const { hidden = [] } = (await chrome.storage.local.get("hidden")) as { hidden?: string[] };
  const { skipNext } = (await chrome.storage.session.get("skipNext")) as { skipNext?: true | number };

  const found = h("section", {});
  if (web) {
    const streams = tab.id ? await ask<Stream[]>({ type: "streams", tab: tab.id }) : [];
    const box = (url: string, from: string, el: HTMLElement) => () => qualities(el, { look: (login) => ({ type: "ask", url, page: from, login }), page: from, title: tab.title ?? "" }, () => close());
    const lines: HTMLElement[] = [];
    const add = (name: string, small: string, action: string, run: (el: HTMLElement) => void) => {
      const under = h("div", {});
      const line = h("div", { class: "line" }, h("span", {}, name, small && h("small", {}, small)), h("button", { class: "plain", type: "button", onclick: () => run(under) }, action));
      lines.push(h("div", {}, line, under));
    };
    if (isVideoSite(page)) add(t("Video on this page"), host(page), t("Qualities"), (el) => box(page, page, el)());
    for (const x of streams.filter((x) => x.kind !== "file").slice(0, 4)) add(t("Stream"), `${host(x.url)} · ${x.kind.toUpperCase()}`, t("Qualities"), (el) => box(x.url, x.page || page, el)());
    for (const x of streams.filter((x) => x.kind === "file").slice(0, 8)) {
      const name = nameFromUrl(x.url) || x.mime;
      add(name, [bytes(x.size), (extOf(name) || x.mime.split("/")[1] || "").toUpperCase()].filter(Boolean).join(" · "), t("Get"), () =>
        void ask({ type: "file", url: x.url, page, title: tab.title ?? "", size: x.size }).then(() => close()));
    }
    const none = h("p", { class: "empty" }, t("Nothing playing here yet. Start the video and look again."));
    const links = h("button", {
      class: "plain wide", type: "button",
      onclick: () => void ask<number>({ type: "links", tab: tab.id! }).then((n) => (typeof n === "number" && n > 0 ? close() : links.replaceChildren(t("No links on this page.")))),
    }, icon("links", 16), t("All links on this page…"));
    show(found, h("h2", {}, t("Found on this page")), lines.length ? lines : none, links);
  }

  active(s);
  const site = host(page);
  show(main, top(s.active.length ? `${bytes(s.speed)}/s` : t("Baaz is open and ready."), true),
    web && found,
    h("section", {},
      toggle(t("Take downloads from this browser"), s.browser.on, (on) => app.set({ capture: on })),
      toggle(t("Leave the next download to the browser"), skipNext === true, (on) => (on ? chrome.storage.session.set({ skipNext: true }) : chrome.storage.session.remove("skipNext")), t("Or hold Alt while you click a link")),
      web && hidden.includes(site) && toggle(t("On {site}", { site }), false, (on) => on && chrome.storage.local.set({ hidden: hidden.filter((x) => x !== site) }), t("Download"))),
    running);
  setInterval(() => void app.status().then(active, () => {}), 1000);
}

void lastLanguage().then(start);
