// npm run demo: puts the app's own screens, with pretend downloads, on the
// website. Run it after changing anything in /app/src, then commit the result.
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const here = path.join(import.meta.dirname, "..");
const app = path.join(here, "../app");
execSync("npm run build:demo", { cwd: app, stdio: "inherit" });
const to = path.join(here, "public/demo");
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(path.join(app, "dist-demo"), to, { recursive: true });
// Only letters the screens use: the other alphabets of the fonts stay home.
for (const f of fs.readdirSync(path.join(to, "assets"))) if (/-(vietnamese|latin-ext|extra)-/.test(f)) fs.rmSync(path.join(to, "assets", f));
console.log("website/public/demo is up to date");
