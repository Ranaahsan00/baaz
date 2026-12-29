// Drives the real app and the real extension, in a real browser, against a
// small website of our own. Windows only: there the app's window can be driven
// from outside. Use a normal terminal: with administrator rights WebView2 does
// not open the port that is asked for here (checks.yml shows the way around).
// The windows are real ones: leave mouse and keyboard alone until it is done.
//
//   node run.mjs [path to baaz.exe] [--chrome] [--home folder] [--shots folder] [--only text] [--video]
//
// --chrome use Google Chrome instead of Edge
// --home   use this data folder (and what is installed in it) instead of a new one
// --shots  save pictures of the steps there
// --only   run just the steps with this text in their name
// --video  also list and download the qualities of a stream; this needs the
//          video tools, which the app fetches first if they are missing
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contents, startFtp, startSite } from "./site.mjs";

const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined);
const flag = (name) => args.includes(name) && !!args.splice(args.indexOf(name), 1);
const givenHome = option("--home");
const shots = option("--shots");
const only = option("--only");
const withVideo = flag("--video");
const withChrome = flag("--chrome");
const root = path.join(import.meta.dirname, "..");
const exe = path.resolve(args[0] ?? path.join(root, "target/release/baaz.exe"));
const extension = path.join(root, "extension/dist/chrome");
const PROGRAM = withChrome ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";

const MB = 1024 * 1024;
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "baaz-e2e-"));
const home = givenHome ? path.resolve(givenHome) : path.join(temp, "home");
const profile = path.join(temp, "profile");
const saves = path.join(temp, "browser-downloads");
fs.mkdirSync(path.join(profile, "Default"), { recursive: true });
fs.mkdirSync(saves);
fs.mkdirSync(home, { recursive: true });
// Not into the real Downloads folder of whoever runs this.
if (!givenHome) fs.writeFileSync(path.join(home, "settings.json"), JSON.stringify({ downloadDir: path.join(temp, "downloads") }));
if (shots) fs.mkdirSync(shots, { recursive: true });

let failed = 0;
const step = async (name, run, always = false) => {
  if (only && !always && !name.includes(only)) return;
  const t = Date.now();
  try {
    const note = await run();
    console.log(`ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)${note ? `: ${note}` : ""}`);
  } catch (e) {
    failed++;
    // Playwright gives its reason only after a few lines, and in colour.
    console.log(`FAIL  ${name}: ${String(e.message).replace(/\x1b\[\d+m/g, "").split("\n").slice(0, 16).join("\n      ")}`);
  }
};
/** A wait ends as soon as the thing is there. The limit is long because a busy
 *  computer needs longer; it only costs time when something is really broken. */
const until = async (what, look, ms = 30_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) {
    const found = await look();
    if (found) return found;
  }
  throw new Error(`waited ${ms / 1000}s for ${what}`);
};
/** Reaches into a program we started. The first start on a fresh computer takes
 *  long, so there is patience; but a program that is gone is not waited for. */
const connect = async (name, child, port) => {
  let answer = "nothing";
  const said = [];
  for (const out of [child.stdout, child.stderr]) out?.on("data", (d) => said.push(d));
  const why = () => `; the port said: ${answer}${said.length ? `; the program said: ${Buffer.concat(said).toString().trim().slice(-1500)}` : ""}`;
  return until(`${name} on port ${port}`, async () => {
    if (child.exitCode !== null) throw new Error(`${name} ended with code ${child.exitCode}`);
    return chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch((e) => void (answer = e.message.split("\n")[0]));
  }, 60_000).catch((e) => { throw new Error(e.message + why()); });
};
const snap = (page, name) => (shots ? page.screenshot({ path: path.join(shots, `${name}.png`) }) : undefined);

// ------------------------------------------------------------------ the parts

const ftp = await startFtp();
const site = await startSite({ ftp: ftp.url });
const appProcess = spawn(exe, [], {
  env: { ...process.env, BAAZ_HOME: home, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9333" },
  stdio: ["ignore", "pipe", "pipe"],
});
fs.writeFileSync(
  path.join(profile, "Default/Preferences"),
  JSON.stringify({ download: { default_directory: saves, prompt_for_download: false }, savefile: { default_directory: saves } }),
);
// Edge loads an extension that is named on the command line. Chrome stopped
// doing that; it wants to be asked through its debugging pipe.
const program = spawn(PROGRAM, [
  "--headless=new", "--remote-debugging-port=9444", `--user-data-dir=${profile}`, "--no-first-run", "--window-size=1100,760",
  ...(withChrome ? ["--remote-debugging-pipe", "--enable-unsafe-extension-debugging"] : [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]),
  "about:blank",
], { stdio: withChrome ? ["ignore", "ignore", "ignore", "pipe", "pipe"] : "ignore" });

process.on("exit", () => { program.kill(); appProcess.kill(); });

const [baaz, browser] = await Promise.all([connect("the app", appProcess, 9333), connect("the browser", program, 9444)]);
if (withChrome) {
  const [, , , ask, answer] = program.stdio;
  let said = "";
  answer.on("data", (d) => (said += d));
  ask.write(`${JSON.stringify({ id: 1, method: "Extensions.loadUnpacked", params: { path: extension } })}\0`);
  const reply = JSON.parse((await until("Chrome to load the extension", () => said.includes("\0") && said)).split("\0")[0]);
  if (reply.error) throw new Error(`Chrome refuses the extension: ${reply.error.message}`);
}
// Playwright takes over downloads when it connects; the browser must do its own.
await (await browser.newBrowserCDPSession()).send("Browser.setDownloadBehavior", { behavior: "default" });
const web = browser.contexts()[0];
const windows = () => baaz.contexts()[0].pages();
const app = await until("the app's window", () => windows().find((p) => !p.url().includes("#") && p.url() !== "about:blank"));
await app.getByRole("button", { name: "Paste" }).waitFor();
const prompts = () => windows().filter((p) => p.url().includes("#prompt"));
app.on("pageerror", (e) => console.log("      page error in the app:", e.message.slice(0, 300)));

const state = () => app.evaluate(() => window.__TAURI_INTERNALS__.invoke("snapshot"));
const list = async () => (await state()).downloads;
const before = new Set((await list()).map((d) => d.id));
const seen = new Set();
/** Waits for a download that is new since the last call, and for its end. */
const next = async (name, ms = 60_000) => {
  // A name that is taken gets a number: "slow (2).iso".
  const fits = (x) => (name instanceof RegExp ? name.test(x.name) : x.name.replace(/ \(\d+\)(?=\.\w+$)/, "") === name);
  const d = await until(`${name} in the app`, async () => (await list()).find((x) => !before.has(x.id) && !seen.has(x.id) && fits(x)));
  seen.add(d.id);
  return until(`${name} to finish`, async () => {
    const now = (await list()).find((x) => x.id === d.id);
    if (now.status === "failed") throw new Error(`${now.name} failed: ${JSON.stringify(now.error)}`);
    return now.status === "completed" && now;
  }, ms);
};
const fileOf = (d) => path.join(d.dir, d.name);
/** The file must be, byte for byte, what the website has. */
const same = (d, original, size) => {
  const got = fs.readFileSync(fileOf(d));
  if (!got.equals(contents(original, size))) throw new Error(`${d.name} (${got.length} bytes) differs from the original (${size} bytes)`);
  return `${d.name}, ${(size / MB).toFixed(0)} MB, same bytes`;
};
const nav = (name) => app.getByRole("navigation", { name: "Main" }).getByRole("button", { name }).first().click();

// -------------------------------------------------------------------- the app

// This window stays in front of everything else until it is answered.
await step("app: welcomes a new user, once", async () => {
  if ((await state()).settings.welcomed) return "not a new user";
  const hello = app.getByRole("dialog", { name: "Welcome to Baaz" });
  await hello.waitFor();
  await snap(app, "hello");
  await hello.getByRole("button", { name: "Start downloading" }).click();
  await hello.waitFor({ state: "detached" });
  await until("the app to remember it", async () => (await state()).settings.welcomed);
}, true);

await step("app: a pasted link downloads", async () => {
  await app.getByLabel("Link to a file or video").fill(`${site.url}/files/slow.iso?mb=12&kbps=2500`);
  await app.getByRole("button", { name: "Download", exact: true }).first().click();
  const dialog = app.getByRole("dialog");
  await dialog.getByText("12.0 MB").first().waitFor();
  await snap(app, "add");
  await dialog.getByRole("button", { name: "Download", exact: true }).click();
  await sleep(1200);
  await snap(app, "running");
  return same(await next("slow.iso"), "slow.iso", 12 * MB);
});

await step("app: photo[1-3].jpg becomes three files", async () => {
  await nav("Downloads");
  await app.getByRole("button", { name: "Add", exact: true }).click();
  await app.getByRole("dialog").getByRole("textbox").first().fill(`${site.url}/files/photo[1-3].jpg?mb=1`);
  await app.getByRole("dialog").getByRole("button", { name: /Download 3 files/ }).click();
  for (const n of [1, 2, 3]) same(await next(new RegExp(`^photo${n}\\b.*jpg$`)), `photo${n}.jpg`, MB);
  await snap(app, "downloads");
});

await step("app: the site grabber finds files two pages deep", async () => {
  await nav("Site grabber");
  await app.getByLabel("Page or website").fill(`${site.url}/`);
  await app.getByRole("button", { name: "Find files" }).click();
  await app.getByText("manual.pdf").waitFor();
  await snap(app, "grabber");
});

// -------------------------------------------------------------- the extension

/** The browser has extensions of its own too, so ask each for its name. */
const worker = () => until("the extension", async () => {
  for (const w of web.serviceWorkers()) if ((await w.evaluate(() => chrome.runtime.getManifest().short_name).catch(() => "")) === "Baaz") return w;
});
const id = new URL((await worker()).url()).host;

await step("extension: pairs after the same number shows on both sides", async () => {
  const welcome = web.pages().find((p) => p.url().includes("welcome.html")) ?? (await web.newPage());
  if (!welcome.url().includes("welcome.html")) await welcome.goto(`chrome-extension://${id}/welcome.html`);
  await welcome.getByRole("button", { name: "Connect" }).click();
  const code = (await welcome.locator(".code").textContent()).trim();
  await snap(welcome, "welcome");
  await app.getByText(code).waitFor();
  await snap(app, "pair");
  await app.getByRole("button", { name: "Allow", exact: true }).click();
  await welcome.getByText("Connected. You are ready.").waitFor();
  return code;
}, true);

const page = await web.newPage();
await page.goto(site.url);
const kept = async () => (await worker()).evaluate(() => chrome.downloads.search({}));
const accept = async () => {
  const w = await until("the small window", () => prompts().at(-1));
  const button = w.getByRole("button", { name: "Download", exact: true });
  await button.waitFor();
  const inside = await button.evaluate((b) => b.getBoundingClientRect().bottom <= innerHeight && b.getBoundingClientRect().top >= 0);
  await snap(w, "prompt");
  if (!inside) throw new Error("the Download button is out of sight");
  await button.click();
  await until("the small window to close", () => !prompts().length);
};

await step("extension: a click on a file goes to Baaz, and only there", async () => {
  await page.click("#zip");
  await accept();
  const note = same(await next("archive.zip"), "archive.zip", 6 * MB);
  await until("the browser to drop its own copy", async () => !(await kept()).length && !fs.readdirSync(saves).length);
  return note;
});

await step("extension: a file behind a login works", async () => {
  await page.click("#private");
  await accept();
  return same(await next("report.pdf"), "report.pdf", MB);
});

await step("extension: a link that works once stays with the browser", async () => {
  await page.click("#once");
  const d = await until("the browser's own download", async () => (await kept()).find((x) => x.url.includes("/once/") && x.state === "complete"))
    .catch(async (e) => { throw new Error(`${e.message}; it has ${JSON.stringify(await kept())}; the site saw ${JSON.stringify(site.log.filter((r) => r.path.includes("/once/")))}`); });
  if (prompts().length) throw new Error("Baaz asked anyway");
  if (!fs.readFileSync(d.filename).equals(contents("ticket.zip", MB))) throw new Error("the file is damaged");
});

await step("extension: Alt and a click leave the file with the browser", async () => {
  await page.click("#zip", { modifiers: ["Alt"] });
  const d = await until("the browser's own download", async () => (await kept()).find((x) => x.url.includes("/archive.zip") && x.state === "complete"));
  if (prompts().length) throw new Error("Baaz asked anyway");
  if (!fs.readFileSync(d.filename).equals(contents("archive.zip", 6 * MB))) throw new Error("the file is damaged");
});

await step("extension: an ftp link, which browsers no longer open, goes to Baaz", async () => {
  await page.goto(`${site.url}/about`);
  await page.click("#old");
  await accept();
  const note = same(await next("old-film.zip"), "old-film.zip", 3 * MB);
  await page.goto(site.url);
  return note;
});

await step("extension: a page of links opens as a list in the app", async () => {
  const tab = await (await worker()).evaluate(async (url) => (await chrome.tabs.query({})).find((t) => t.url === url).id, `${site.url}/`);
  const popup = await web.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  const n = await popup.evaluate((t) => chrome.runtime.sendMessage({ type: "links", tab: t }), tab);
  await popup.close();
  if (n !== 6) throw new Error(`${n} links instead of 6`);
  await app.getByRole("dialog").getByText("photo.jpg").waitFor();
  await snap(app, "links");
  await app.keyboard.press("Escape");
});

/** The panel on a video lives in a closed shadow root: only the debugger can
 *  read it, and clicks go where it is drawn. */
const inside = await web.newCDPSession(page);
const panelSays = (text, ms) => until(`"${text}" in the panel`, async () =>
  JSON.stringify(await inside.send("DOM.getDocument", { depth: -1, pierce: true })).includes(text), ms);
const openPanel = async (route, name) => {
  await page.goto(site.url + route);
  const box = await page.locator("#v").boundingBox();
  // The extension first looks at the page; from then on the moving mouse brings the button.
  let there = 0;
  await until("the button on the video", async () => {
    await page.mouse.move(box.x + 200 + 30 * (there = 1 - there), box.y + 120);
    return JSON.stringify(await inside.send("DOM.getDocument", { depth: -1, pierce: true })).includes('"class","pill"');
  });
  await sleep(300);
  await snap(page, `${name}-button`);
  await page.mouse.click(box.x + box.width - 90, box.y + 26);
  return box;
};

await step("extension: the button on a video sends the file", async () => {
  const box = await openPanel("/video", "video");
  await panelSays("Original file");
  await sleep(200);
  await snap(page, "video-panel");
  await page.mouse.click(box.x + box.width - 150, box.y + 76);
  const d = await next(/^clip.*mp4$/);
  if (!fs.readFileSync(fileOf(d)).equals(fs.readFileSync(path.join(import.meta.dirname, "media/clip.mp4")))) throw new Error("the file is damaged");
  return d.name;
});

await step("extension: the popup shows what the page plays", async () => {
  const popup = await web.newPage();
  await popup.setViewportSize({ width: 348, height: 560 });
  await page.bringToFront();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.getByText("clip.mp4").waitFor();
  await popup.bringToFront();
  await sleep(300);
  await snap(popup, "popup");
  await popup.close();
});

if (withVideo) {
  await step("extension: a stream shows its qualities, and the chosen one downloads", async () => {
    const box = await openPanel("/stream", "stream");
    const media = () => site.log.filter((r) => r.path.endsWith("master.m3u8")).length;
    const asked = media();
    await until("the app to read the stream", () => media() > asked, 150_000);
    await panelSays("360p", 15_000);
    await sleep(200);
    await snap(page, "stream-panel");
    await page.mouse.click(box.x + box.width - 150, box.y + 118);
    const d = await next(/^Test site.*mp4$/, 40_000);
    await snap(app, "stream-done");
    return `${d.name}, ${d.media?.quality}, ${(fs.statSync(fileOf(d)).size / 1024).toFixed(0)} KB`;
  });
}

// ----------------------------------------------------------------------- end

await (await browser.newBrowserCDPSession()).send("Browser.close").catch(() => {});
await step("app: quits when asked", async () => {
  spawn(exe, ["--quit"], { env: { ...process.env, BAAZ_HOME: home }, stdio: "ignore" });
  await until("the app to close", () => appProcess.exitCode !== null);
}, true);
site.close();
ftp.close();
// The browsers let go of their files a little after they close.
for (let i = 0; i < 20 && fs.existsSync(temp); i++) {
  await sleep(500);
  try { fs.rmSync(temp, { recursive: true, force: true }); } catch { /* still in use */ }
}
console.log(failed ? `\n${failed} failed` : "\nall good");
process.exit(failed ? 1 : 0);
