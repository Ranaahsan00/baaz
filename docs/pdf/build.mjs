// node docs/pdf/build.mjs: prints structure.html to Baaz-Mukammal-Structure.pdf.
// Needs `npm ci` in /app (fonts) and /e2e (playwright), and Edge or Chrome.
// Every <section class="page"> is one A4 page; text that does not fit is an error.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const here = import.meta.dirname;
const { chromium } = createRequire(path.join(here, "../../e2e/run.mjs"))("playwright-core");
const { AMBERS, COVERTS, FEATHERS, filled } = await import("../../website/src/components/feathers.ts");

const wing = (fill) => {
  const g = (f, inner) => `<g transform="${f.at}">${inner}</g>`;
  return `<svg viewBox="26 -46 380 398" stroke="#121723" stroke-width="2.2" stroke-linejoin="round" style="overflow:visible">${[
    ...FEATHERS.flight.map((f, i) => g(f, `<path d="${f.d}" fill="#2b3449"/><path d="${f.d}" fill="${AMBERS[i % 2]}" style="clip-path:${filled(fill[i], i)}"/>`)),
    ...FEATHERS.coverts.map((f, i) => g(f, `<path d="${f.d}" fill="${COVERTS[i % 2]}"/>`)),
    ...FEATHERS.shoulder.map((f) => g(f, `<path d="${f.d}" fill="#ffe2ab"/>`)),
  ].join("")}</svg>`;
};

/** One file at three moments: [from, to, how far], in percent. */
const MOMENTS = [
  [[0, 25, 9], [25, 50, 32], [50, 75, 55], [75, 100, 80]],
  [[0, 25, 25], [25, 50, 41], [50, 75, 58], [75, 100, 89]],
  [[0, 25, 25], [25, 50, 44], [50, 66.5, 61], [66.5, 75, 70], [75, 100, 92]],
];
const segments = `<svg viewBox="0 0 700 118">${MOMENTS.map((row, r) => row.map(([a, b, now], i) => {
  const y = r * 41;
  const helper = r === 2 && i === 3;
  return `<rect x="${a * 7 + 1}" y="${y}" width="${(b - a) * 7 - 2}" height="26" rx="3" fill="#ebe5d8"/>
    <rect x="${a * 7 + 1}" y="${y}" width="${Math.max(0, (now - a) * 7 - 2)}" height="26" rx="3" fill="${helper ? "#d97a06" : "#ffb020"}"/>`;
}).join("") + (r === 2 ? `<path d="M466 ${r * 41 - 5}v36" stroke="#171b26" stroke-width="2"/>` : "")).join("")}</svg>`;

const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
await page.goto(pathToFileURL(path.join(here, "structure.html")).href);
const report = await page.evaluate(async ([wingArt, segmentArt]) => {
  document.querySelector("[data-wing]").innerHTML = wingArt;
  document.querySelector("[data-segments]").innerHTML = segmentArt;
  const pages = [...document.querySelectorAll(".page")];
  const toc = document.querySelector("ol[data-toc]");
  let n = 0;
  pages.forEach((p, i) => {
    const foot = p.querySelector(":scope > footer");
    if (foot) foot.innerHTML = `<span>Baaz: mukammal structure</span><span>${i + 1}</span>`;
    const title = p.querySelector("[data-toc-as]");
    if (!title) return;
    title.id = `h${i + 1}`;
    toc.insertAdjacentHTML("beforeend", `<li data-n="${++n}"><a href="#${title.id}">${title.dataset.tocAs}</a><i></i><span>${i + 1}</span></li>`);
  });
  await document.fonts.ready;
  await Promise.all([...document.images].map((im) => im.decode().catch(() => { throw new Error(`no picture: ${im.src}`); })));
  return pages.map((p, i) => {
    const foot = p.querySelector(":scope > footer");
    if (!foot) return null;
    const last = Math.max(...[...p.children].filter((c) => c !== foot).map((c) => c.getBoundingClientRect().bottom));
    const room = foot.getBoundingClientRect().top - last;
    const wide = [...p.querySelectorAll("*")].some((c) => c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== "inline");
    return { page: i + 1, room: Math.round((room / 96) * 25.4), wide };
  }).filter(Boolean);
}, [wing([1, 1, 1, 0.92, 1, 0.74, 0.88, 0.6, 0.8, 0.42, 0.66, 0.3, 0.5, 0.36, 0.2, 0.28]), segments]);

const out = path.join(here, "../Baaz-Mukammal-Structure.pdf");
await page.pdf({ path: out, preferCSSPageSize: true, printBackground: true, outline: true, tagged: true });
await browser.close();
console.log(report.map((r) => `page ${r.page}: ${r.room} mm free${r.wide ? ", something is too wide" : ""}`).join("\n"));
console.log(`${out}, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
if (report.some((r) => r.room < 2)) { console.error("Too much text on a page"); process.exit(1); }
