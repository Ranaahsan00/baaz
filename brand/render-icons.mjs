// Renders the SVG logo files to PNG with whichever Chromium browser is installed.
// Usage: node brand/render-icons.mjs
import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const browser = [
  process.env.CHROME_PATH,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!browser) throw new Error("No Chromium browser found; set CHROME_PATH");

const run = promisify(execFile);
async function render(svg, size, out) {
  const dir = mkdtempSync(join(tmpdir(), "baaz-icon-"));
  const page = join(dir, "page.html");
  const src = pathToFileURL(join(here, svg)).href;
  writeFileSync(page, `<!doctype html><style>*{margin:0}img{display:block;width:${size}px;height:${size}px}</style><img src="${src}">`);
  await run(browser, [
    "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
    "--default-background-color=00000000", `--user-data-dir=${join(dir, "profile")}`,
    `--window-size=${size},${size}`, `--screenshot=${out}`, pathToFileURL(page).href,
  ]);
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* the browser may still hold a lock */ }
}

const jobs = process.argv.length > 2
  ? [[process.argv[2], Number(process.argv[3]), process.argv[4]]]
  : ["icon", "icon-small", "icon-maskable", "icon-foreground"].map((n) => [`${n}.svg`, 1024, join(here, `${n}.png`)]);
await Promise.all(jobs.map(([svg, size, out]) => render(svg, size, out)));
