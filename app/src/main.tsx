import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { boot, openVideo } from "./lib/store";
import "./styles.css";
import { Mini, Prompt } from "./windows";

declare const __DEMO__: boolean;

// index.html serves three windows: the app, "#prompt/<id>" and "#mini".
const [window_, id] = location.hash.slice(1).split("/");

await boot();
if (window_ === "mini" || window_ === "prompt") document.body.style.background = "transparent";
if (__DEMO__) {
  // Lets the website open the demo on a certain screen.
  const { useStore } = await import("./lib/store");
  const q = new URLSearchParams(location.search);
  const view = q.get("view");
  if (q.get("empty") === null) {
    // As if it had been running for the last minute.
    const wave = (i: number) => 13.9 + 1.5 * Math.sin(i / 9) + 0.8 * Math.sin(i / 2.7) - Math.max(0, 26 - i) ** 2 / 90;
    useStore.setState((s) => ({ speedLog: s.speedLog.map((_, i) => wave(i) * 1024 * 1024) }));
  }
  if (view === "video") openVideo("https://vimeo.com/1084537");
  else if (view) useStore.setState({ view: view as "home" });
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>{window_ === "prompt" ? <Prompt id={id} /> : window_ === "mini" ? <Mini /> : <App />}</StrictMode>,
);
