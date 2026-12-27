// Publishes a new version of Baaz.
//
//   node scripts/release.mjs 1.1.0      writes the version everywhere, commits,
//                                       tags and pushes; GitHub does the rest
//   node scripts/release.mjs 1.1.0 --local   the same without pushing
//
// GitHub's build machines also call it with --check and --notes.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const at = (file) => path.join(root, file);
const read = (file) => fs.readFileSync(at(file), "utf8");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const stop = (text) => { console.error(text); process.exit(1); };

/** Every place that names the version, and how it is written there. */
const PLACES = [
  ["Cargo.toml", /^version = "([^"]+)"/m],
  ["Cargo.lock", /name = "baaz"\nversion = "([^"]+)"/],
  ["Cargo.lock", /name = "baaz-engine"\nversion = "([^"]+)"/],
  ["app/src-tauri/tauri.conf.json", /"version": "([^"]+)"/],
  ...["app", "extension", "website"].flatMap((d) => [
    [`${d}/package.json`, /"version": "([^"]+)"/],
    [`${d}/package-lock.json`, /"version": "([^"]+)"/],
    [`${d}/package-lock.json`, /"packages": \{\s+"": \{\s+"name": "[^"]+",\s+"version": "([^"]+)"/],
  ]),
];

function versions() {
  return PLACES.map(([file, re]) => [file, read(file).replaceAll("\r\n", "\n").match(re)?.[1] ?? "missing"]);
}

/** The part of the changelog about one version. */
function notes(version) {
  const parts = read("CHANGELOG.md").replaceAll("\r\n", "\n").split(/^## /m).slice(1);
  return parts.find((p) => p.split("\n")[0].trim() === version)?.split("\n").slice(1).join("\n").trim();
}

const [first, ...rest] = process.argv.slice(2);
const version = (first?.startsWith("--") ? rest[0] : first)?.replace(/^v/, "");
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) stop("Say which version, for example: node scripts/release.mjs 1.1.0");

if (first === "--notes") {
  console.log(notes(version) ?? "");
} else if (first === "--check") {
  const wrong = versions().filter(([, v]) => v !== version);
  if (wrong.length) stop(`The tag says ${version}, but: ${wrong.map(([f, v]) => `${f} says ${v}`).join(", ")}`);
  if (!notes(version)) stop(`CHANGELOG.md has no part "## ${version}"`);
} else {
  if (!notes(version)) stop(`First write in CHANGELOG.md what is new, under a line "## ${version}".`);
  if (git("tag", "--list", `v${version}`)) stop(`Version ${version} already exists.`);
  const open = git("status", "--porcelain").split("\n").filter((l) => l && !l.endsWith("CHANGELOG.md"));
  if (open.length) stop(`Commit these changes first:\n${open.join("\n")}`);
  for (const [file, re] of PLACES) {
    const text = read(file);
    const crlf = text.includes("\r\n");
    const next = text.replaceAll("\r\n", "\n").replace(re, (all, old) => all.replace(new RegExp(`${old.replaceAll(".", "\\.")}(?=[^"]*"$)`), version));
    fs.writeFileSync(at(file), crlf ? next.replaceAll("\n", "\r\n") : next);
  }
  const wrong = versions().filter(([, v]) => v !== version);
  if (wrong.length) stop(`Could not write the version in ${wrong.map(([f]) => f).join(", ")}`);
  if (git("status", "--porcelain")) {
    git("add", "--all");
    git("commit", "--message", `Release ${version}`);
  }
  git("tag", `v${version}`);
  if (rest.includes("--local")) console.log(`Version ${version} is ready here. Publish it with: git push origin HEAD v${version}`);
  else {
    git("push", "origin", "HEAD", `v${version}`);
    console.log(`On its way. GitHub now builds everything; in about 20 minutes the files are on the Releases page.`);
  }
}
