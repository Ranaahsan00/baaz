// The list of qualities, shown on the page itself and in the popup.

import { bytes } from "./common";
import type { Ask, Choice, Looked, MediaInfo, Wait } from "./types";
import { ask, h, icon, show } from "./ui";
import { t } from "./words";

interface Want {
  /** Asks for the qualities; `login` sends the site's cookies along. */
  look: (login: boolean) => Ask;
  page: string;
  title: string;
}

/** Fills `box` with the progress and then the choices. Returns a stop function. */
export function qualities(box: HTMLElement, want: Want, done: () => void): () => void {
  let ticket = "";
  let gone = false;
  const row = (label: string, note: string, size: string, pick: () => Ask) => {
    const b = h("button", {
      class: "row", type: "button",
      onclick: async () => {
        b.setAttribute("disabled", "");
        const r = await ask<{ error?: string } | undefined>(pick());
        if (r?.error !== undefined) return failed(r.error);
        show(b, icon("check"), h("b", { class: "sent" }, t("Sent to Baaz")));
        setTimeout(done, 1100);
      },
    }, h("b", {}, label), h("span", {}, note), h("i", {}, size));
    return b;
  };

  function failed(message: string, login = false) {
    show(box, h("div", { class: "say" }, h("p", {}, message || t("Baaz could not take this one.")),
      h("div", { class: "buttons" },
        h("button", { class: "plain", type: "button", onclick: () => void run(false) }, t("Try again")),
        login && h("button", { class: "plain", type: "button", title: t("Uses your login on this site for this one video."), onclick: () => void run(true) }, t("Try with my login")))));
  }

  function off(why: "app" | "pair") {
    show(box, h("div", { class: "say" }, h("p", {}, why === "app" ? t("Baaz is not open.") : t("This browser is not connected to Baaz yet.")),
      h("div", { class: "buttons" }, why === "app"
        ? [h("a", { class: "main", href: "baaz://open" }, t("Open Baaz")), h("button", { class: "plain", type: "button", onclick: () => void run(false) }, t("Try again"))]
        : h("button", { class: "main", type: "button", onclick: () => void ask({ type: "welcome" }) }, t("Connect")))));
  }

  function list(info: MediaInfo, login: boolean) {
    const tabs = info.videos.length > 0 && info.audios.length > 0;
    const rows = (all: Choice[]) => all.map((c) => row(c.label, t(c.note), c.size ? (c.approx ? "≈ " : "") + bytes(c.size) : "", () => ({ type: "get", login, info, choice: c, title: want.title, page: want.page })));
    const body = h("div", { class: "rows" });
    const open = (kind: "videos" | "audios") => {
      show(body, rows(info[kind]));
      bar.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String((i === 0) === (kind === "videos"))));
    };
    const bar = h("div", { class: "tabs" },
      h("button", { type: "button", onclick: () => open("videos") }, icon("video", 15), t("Video")),
      h("button", { type: "button", onclick: () => open("audios") }, icon("music", 15), t("Only sound")));
    show(box, tabs && bar, body);
    open(info.videos.length ? "videos" : "audios");
  }

  async function run(login: boolean) {
    const text = h("p", {}, t("Looking for qualities…"));
    show(box, h("div", { class: "say wait" }, h("span", { class: "spin" }), text));
    const r = await ask<Looked & { error?: string }>(want.look(login));
    if (gone) return;
    if (r.state === "off") return r.why ? off(r.why) : failed(r.error ?? "");
    if (r.state === "file") {
      return show(box, h("div", { class: "rows" }, row(r.ext.toUpperCase(), t("Original file"), bytes(r.size), () => ({ type: "file", url: r.url, page: want.page, title: want.title, size: r.size }))));
    }
    ticket = r.id;
    while (!gone) {
      const w = await ask<Wait & { error?: string }>({ type: "wait", id: ticket });
      if (gone) return;
      if (w.state === "working") {
        if (w.tools !== null) text.textContent = t("Getting the video tools, only once: {n}%", { n: Math.round(w.tools * 100) });
        await new Promise((ok) => setTimeout(ok, 300));
      } else {
        ticket = "";
        if (w.state === "done" && w.info.videos.length + w.info.audios.length) return list(w.info, login);
        return failed(w.state === "failed" ? t(w.fault.message) : (w.error ?? ""), !login);
      }
    }
  }
  void run(false);
  return () => {
    gone = true;
    if (ticket) void ask({ type: "stop", id: ticket });
  };
}
