// Lists every sentence shown in the app that has no Roman Urdu version yet,
// and every translation nothing uses any more. Run: npm run words
import fs from "node:fs";
import path from "node:path";

const src = path.join(import.meta.dirname, "../src");
const files = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f) && !/(ur|demo)\.ts$/.test(f));
const used = new Set();
const add = (s) => s && used.add(JSON.parse(`"${s.replace(/\\'/g, "'")}"`));
for (const f of files) {
  const text = fs.readFileSync(path.join(src, f), "utf8");
  for (const m of text.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) add(m[1]);
  for (const m of text.matchAll(/\bcount\([^"]*?"((?:[^"\\]|\\.)*)",\s*"((?:[^"\\]|\\.)*)"/g)) add(m[1]), add(m[2]);
  // Tables of words that are translated where they are shown.
  for (const m of text.matchAll(/\/\* words \*\/([\s\S]*?)\/\* end \*\//g))
    for (const w of m[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) add(w[1]);
}
// Problems the engine and the shell describe in their own words. Those with a
// code listed in i18n.ts get a friendlier sentence from there.
const coded = new Set([...fs.readFileSync(path.join(src, "lib/i18n.ts"), "utf8").matchAll(/^  ([a-z_]+): "/gm)].map((m) => m[1]));
const snake = (s) => s.replace(/\B[A-Z]/g, "_$&").toLowerCase();
// Only a bug, or a phone, could ever bring these up.
const never = ["Part is missing", "Unknown checksum type", "Sharing works on phones only"];
for (const dir of ["../../crates/engine/src", "../src-tauri/src"].map((d) => path.join(src, d)))
  for (const f of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, f), "utf8").split("#[cfg(test)]\nmod tests")[0];
    for (const m of text.matchAll(/Fault::(?:new\(\s*(?:crate::error::)?FaultCode::(\w+),\s*|other\(\s*)"((?:[^"\\]|\\.)*)"/g))
      if (!coded.has(snake(m[1] ?? "Other")) && !never.includes(m[2])) add(m[2]);
    for (const m of text.matchAll(/^const NO_\w+: &str = "((?:[^"\\]|\\.)*)"/gm)) add(m[1]);
  }
// Sentences the app shell sends to be shown.
const shell = fs.readFileSync(path.join(src, "../src-tauri/src/desktop.rs"), "utf8");
for (const m of shell.matchAll(/"type": "notice"[^}]*?"text": "((?:[^"\\]|\\.)*)"/g)) add(m[1]);

const { ur } = await import("../src/lib/ur.ts");
const missing = [...used].filter((k) => !(k in ur));
const unused = Object.keys(ur).filter((k) => !used.has(k));
if (missing.length) console.log(`No Roman Urdu for ${missing.length}:\n` + missing.map((k) => `  ${JSON.stringify(k)}: "",`).join("\n"));
if (unused.length) console.log(`Not used any more:\n` + unused.map((k) => `  ${k}`).join("\n"));
console.log(`${used.size} sentences, ${missing.length} missing, ${unused.length} unused`);
process.exit(missing.length ? 1 : 0);
