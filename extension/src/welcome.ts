// Opens after installing: finds the app, connects the two, shows how it works.

import { app, hello, lastLanguage } from "./app";
import { h, icon, show } from "./ui";
import { t } from "./words";

declare const __SITE__: string;
declare const __REPO__: string;
const main = document.getElementById("app")!;
const firefox = navigator.userAgent.includes("Firefox");
const everywhere = { origins: ["<all_urls>"] };
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

let running = false;
let paired = false;
let code = "";
let refused = false;
let allowed = true;

function browserName(): string {
  const ua = navigator.userAgent;
  if ((navigator as { brave?: unknown }).brave) return "Brave";
  return firefox ? "Firefox" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Vivaldi/.test(ua) ? "Vivaldi" : "Chrome";
}

function step(state: "now" | "later" | "done", n: number, title: string, ...body: (Node | string | false | undefined)[]) {
  return h("li", { "data-state": state }, h("i", {}, state === "done" ? icon("check", 18) : String(n)), h("div", {}, h("h2", {}, title), body));
}

function draw() {
  const site = __SITE__ || (__REPO__ && `https://github.com/${__REPO__}/releases/latest`);
  let n = 0;
  show(main,
    h("div", { class: "head" }, h("img", { src: "icons/128.png", width: 76, height: 76, alt: "" }),
      h("div", {}, h("h1", {}, paired ? t("Connected. You are ready.") : t("Connect this browser to Baaz")), h("p", {}, t("Your downloads then go to Baaz by themselves: faster, and safe to pause.")))),
    h("ol", {},
      firefox && step(allowed ? "done" : "now", ++n, t("Let it see the pages"), h("p", {}, t("Firefox asks once. Baaz needs this to catch downloads and to find videos.")),
        !allowed && h("div", { class: "buttons" }, h("button", { class: "main", type: "button", onclick: () => void chrome.permissions.request(everywhere).then((ok) => { allowed = ok; draw(); }) }, t("Allow")))),
      step(running || paired ? "done" : "now", ++n, t("Open the Baaz app"),
        running || paired ? h("p", {}, t("Baaz is open and ready.")) : h("p", {}, t("Looking for Baaz on this computer…"), " ", t("Do you not have it yet? Get it for free, then come back here.")),
        !(running || paired) && h("div", { class: "buttons" }, h("a", { class: "main", href: "baaz://open" }, t("Open Baaz")), site && h("a", { class: "plain", href: site, target: "_blank" }, t("Get Baaz")))),
      step(paired ? "done" : running ? "now" : "later", ++n, t("Connect the two"),
        running && !paired && !code && h("div", { class: "buttons" }, h("button", { class: "main", type: "button", onclick: () => void connect() }, t("Connect"))),
        refused && h("p", {}, t("Baaz said no. You can try again.")),
        !!code && h("p", {}, t("Baaz now asks whether to allow this browser. Check that it shows this number:")),
        !!code && h("div", { class: "code" }, code)),
      step(paired ? "now" : "later", ++n, t("Try it"), h("p", {}, t("Click any download on the web, or move the mouse over a video and press Download.")))),
    h("p", { class: "tip" }, t("Tip: press the puzzle icon in the browser and pin Baaz, so it is always one click away.")));
}

async function connect() {
  code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
  refused = false;
  draw();
  try {
    const id = await app.pair(browserName(), code);
    let state: Awaited<ReturnType<typeof app.pairAnswer>> = "waiting";
    while (state === "waiting") {
      await pause(800);
      state = await app.pairAnswer(id);
    }
    paired = state === "allowed";
    refused = state === "denied";
  } catch {
    running = false;
  }
  code = "";
  draw();
}

void (async () => {
  await lastLanguage();
  if (firefox) allowed = await chrome.permissions.contains(everywhere);
  draw();
  for (;;) {
    if (!code) {
      const now = await hello(true).catch(() => null);
      if (!!now !== running || (now?.paired ?? paired) !== paired) {
        running = !!now;
        paired = now?.paired ?? paired;
        draw();
      }
    }
    await pause(1500);
  }
})();
