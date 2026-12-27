// npm run build  → dist/chrome, dist/firefox and dist/store (without YouTube,
// as the Chrome Web Store asks), each also as a zip.
import { build } from "esbuild";
import { zipSync } from "fflate";
import fs from "node:fs";
import path from "node:path";

const here = import.meta.dirname;
const { version } = JSON.parse(fs.readFileSync(path.join(here, "package.json"), "utf8"));
const product = JSON.parse(fs.readFileSync(path.join(here, "../brand/product.json"), "utf8"));
const repo = process.env.GITHUB_REPOSITORY || product.repo;
const site = process.env.BAAZ_SITE || product.site;

const manifest = (firefox) => ({
  manifest_version: 3,
  name: "Baaz Download Manager",
  short_name: "Baaz",
  version,
  description: "Sends downloads, links and videos from the browser to the free Baaz app.",
  icons: { 16: "icons/16.png", 32: "icons/32.png", 48: "icons/48.png", 128: "icons/128.png" },
  action: { default_popup: "popup.html", default_title: "Baaz", default_icon: { 16: "icons/16.png", 32: "icons/32.png" } },
  permissions: ["contextMenus", "cookies", "downloads", "scripting", "storage", "tabs", "webRequest"],
  host_permissions: ["<all_urls>"],
  content_scripts: [{ matches: ["http://*/*", "https://*/*"], js: ["content.js"], all_frames: true, run_at: "document_idle" }],
  ...(firefox
    ? { background: { scripts: ["background.js"], type: "module" }, browser_specific_settings: { gecko: { id: "extension@baaz.app", strict_min_version: "128.0", data_collection_permissions: { required: ["none"] } } } }
    : { background: { service_worker: "background.js", type: "module" }, minimum_chrome_version: "119" }),
});

const copy = (from, to) => {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
};

async function make(target, { firefox = false, store = false }) {
  const out = path.join(here, "dist", target);
  fs.rmSync(out, { recursive: true, force: true });
  const common = {
    bundle: true, minify: true, target: firefox ? "firefox128" : "chrome119", outdir: out, legalComments: "none", loader: { ".css": "text" },
    define: { __STORE__: String(store), __SITE__: JSON.stringify(site), __REPO__: JSON.stringify(repo) },
  };
  await Promise.all([
    build({ ...common, format: "esm", entryPoints: ["background", "popup", "welcome"].map((n) => path.join(here, `src/${n}.ts`)) }),
    build({ ...common, format: "iife", entryPoints: [path.join(here, "src/content.ts")] }),
  ]);
  for (const f of fs.readdirSync(path.join(here, "static"))) copy(path.join(here, "static", f), path.join(out, f));
  copy(path.join(here, "src/panel.css"), path.join(out, "panel.css"));
  for (const f of fs.readdirSync(path.join(here, "icons"))) copy(path.join(here, "icons", f), path.join(out, "icons", f));
  for (const f of ["bricolage-grotesque", "instrument-sans"])
    copy(path.join(here, `node_modules/@fontsource-variable/${f}/files/${f}-latin-wght-normal.woff2`), path.join(out, `fonts/${f}.woff2`));
  fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest(firefox), null, 2));

  const files = Object.fromEntries(
    fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => {
      const full = path.join(e.parentPath, e.name);
      return [path.relative(out, full).replaceAll("\\", "/"), fs.readFileSync(full)];
    }),
  );
  fs.writeFileSync(path.join(here, "dist", `baaz-${target}-${version}.zip`), zipSync(files, { level: 9 }));
  console.log(`${target}: ${Object.keys(files).length} files`);
}

// Every sentence on the screen must exist in Urdu too.
const code = fs.readdirSync(path.join(here, "src")).filter((f) => f.endsWith(".ts") && f !== "words.ts").map((f) => fs.readFileSync(path.join(here, "src", f), "utf8")).join("\n");
const words = fs.readFileSync(path.join(here, "src/words.ts"), "utf8");
const used = new Set([...code.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g), ...code.matchAll(/make\("\w+", "([^"]+)"/g)].map((m) => m[1]));
// The app explains in its own words why a video cannot be had.
const app = fs.readFileSync(path.join(here, "../crates/engine/src/media.rs"), "utf8");
const missing = [...used].filter((k) => !words.includes(`  "${k}": `));
const idle = [...words.matchAll(/^  "((?:[^"\\]|\\.)*)": /gm)].map((m) => m[1]).filter((k) => !used.has(k) && !app.includes(`"${k}"`));
if (missing.length) throw new Error(`no Urdu for: ${missing.join(" | ")}`);
if (idle.length) console.warn(`unused words: ${idle.join(" | ")}`);

await Promise.all([make("chrome", {}), make("firefox", { firefox: true }), make("store", { store: true })]);
