import { C, falcon, tortoise } from "./cast.js";

// ------------------------------------------------------------------ helpers

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
/** 0 before a, 1 after b, smooth in between. */
const seg = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const out = (t, a, b) => 1 - (1 - clamp((t - a) / (b - a))) ** 3;
const pop = (t, a, d = 0.45) => { const k = clamp((t - a) / d); return k === 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; };
const between = (t, a, b) => t >= a && t < b;
const blink = (t, seed = 0) => { const p = (t + seed) % 3.4; return p < 0.16 ? Math.sin((p / 0.16) * Math.PI) : 0; };
/** A mouth that moves as long as somebody talks. */
const talk = (t, ...spans) => (spans.some(([a, b]) => between(t, a, b)) ? 0.25 + 0.55 * Math.abs(Math.sin(t * 11) * Math.sin(t * 4.3 + 1)) : 0);
const T = (x, y, size, text, more = "") => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${text}</text>`;
const rect = (x, y, w, h, r, fill, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const all = (fill) => rect(0, 0, 1920, 1080, 0, fill);
const mark = (x, y, s) => `<g transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 100})">${MARK}</g>`;
const HALF = "M50 96C48.2 90 44.8 85.2 41.3 81C39.2 78.3 38 75.8 36.8 73C23.5 59.5 9.5 39 6 8.5C11 17.5 17 24.5 24.2 29.5C23.3 26 22.9 22.8 23 19.5C28.5 29 35.5 35.7 43.5 39.5L43.5 22.5L37.5 6L50 12.5Z";
const MARK = `<path fill="#FFC23D" d="${HALF}"/><path fill="#FF9417" transform="matrix(-1 0 0 1 100 0)" d="${HALF}"/>`;

function bubble(x, y, text, k, side = -1, size = 58) {
  if (k <= 0) return "";
  const w = text.length * size * 0.5 + 90;
  const left = side < 0 ? x - w : x;
  return `<g transform="translate(${x} ${y}) scale(${k.toFixed(3)}) translate(${-x} ${-y})">
    <path d="M${left + 34} ${y - 150}h${w - 68}q34 0 34 34v52q0 34 -34 34${side < 0 ? "h-30l24 44 -78 -44" : ""}h${-(w - (side < 0 ? 152 : 176))}${side < 0 ? "" : "l-78 44 24 -44h-54"}q-34 0 -34 -34v-52q0 -34 34 -34z" fill="#fff" stroke="${C.ink}" stroke-width="5" stroke-linejoin="round"/>
    ${T(left + w / 2, y - 70, size, text, `text-anchor="middle" fill="${C.ink}"`)}</g>`;
}

/** The time the music keeps; every beat the falcon's feet touch the ground. */
let beat = { first: 0, length: 0.5 };
const onBeat = (t) => ((scene.start + t - beat.first) / beat.length) * Math.PI;

const stars = Array.from({ length: 60 }, (_, i) => [(i * 733) % 1920, (i * 397) % 700, 1.4 + ((i * 7) % 5) * 0.6]);
const sky = (t, k = 1) => stars.map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${(k * (0.35 + 0.35 * Math.sin(t * 1.7 + i))).toFixed(2)}"/>`).join("");
const wind = (t, k, dir = 1) => Array.from({ length: 16 }, (_, i) => {
  const x = ((((i * 311 + t * dir * (1900 + (i % 4) * 500)) % 2500) + 2500) % 2500) - 300;
  return `<rect x="${x}" y="${(i * 149) % 1080}" width="${160 + (i % 5) * 70}" height="${3 + (i % 3) * 2}" rx="3" fill="${C.amber}" opacity="${(k * 0.55).toFixed(2)}"/>`;
}).join("");

/** A small numbered title at the top left. */
const step = (t, at, n, text, away = 0) => {
  const k = out(t, at, at + 0.5) * (1 - away);
  return `<g transform="translate(${lerp(-60, 0, k)} 0)" opacity="${k}">
    <circle cx="112" cy="92" r="46" fill="${C.ink}"/>${T(112, 111, 56, n, `text-anchor="middle" fill="${C.amber}"`)}${T(184, 112, 60, text, `fill="${C.ink}"`)}</g>`;
};

const bar = (x, y, w, h, p, color = C.amber, back = C.sand) =>
  `${rect(x, y, w, h, h / 2, back, `stroke="${C.ink}" stroke-width="4"`)}<clipPath id="bar${x}${y}"><rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="${h / 2 - 2}"/></clipPath><rect clip-path="url(#bar${x}${y})" x="${x}" y="${y}" width="${w * p}" height="${h}" fill="${color}"/>`;

/** A falcon far away. f: how high its wings are, -1 to 1. */
const bird = (x, y, s, f) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-44 ${-4 - f * 20}Q-20 ${-16 - f * 4} 0 -2Q20 ${-16 - f * 4} 44 ${-4 - f * 20}Q22 ${1 - f * 3} 6 9L0 16L-6 9Q-22 ${1 - f * 3} -44 ${-4 - f * 20}Z" fill="#171b26"/>`;

const eyes = (x, y, t, r = 26, color = "#fff") => {
  const open = 1 - blink(t, 1);
  return [-1, 1].map((s) => `<ellipse cx="${x + s * r * 1.35}" cy="${y}" rx="${r}" ry="${(r * open).toFixed(1)}" fill="${color}"/><circle cx="${x + s * r * 1.35 + 5}" cy="${y + 2}" r="${(r * 0.5 * open).toFixed(1)}" fill="${C.ink}"/>`).join("");
};

// ---------------------------------------------------- the real app in frames

const holder = document.getElementById("screens");
const windows = {};
const PC = { w: 1040, h: 650, bar: 34 };
/** How far to the right the phone stands. */
const PHONE = 230;

/** Opens the app's own demo screens; they run on the film's clock. */
async function open(name, query, { w, h, bar: top = 0, radius = 16 }) {
  const box = document.createElement("div");
  box.className = "window";
  box.style.cssText += `width:${w}px;height:${h + top}px;border-radius:${radius}px`;
  if (top) box.innerHTML = `<div style="height:${top}px;display:flex;align-items:center;gap:8px;padding:0 14px;color:#aeb5c6;font:600 13px Text"><img src="/mark.svg" width="16" height="16">Baaz</div>`;
  const frame = document.createElement("iframe");
  frame.width = w;
  frame.height = h;
  frame.src = `/demo/index.html?lang=ur&theme=light${query}`;
  box.append(frame);
  holder.append(box);
  await new Promise((ok) => { frame.onload = ok; });
  windows[name] = { box, frame, top, x: 0, y: 0, s: 1, doc: frame.contentDocument };
}
function place(name, x, y, s, visible = true) {
  const w = windows[name];
  Object.assign(w, { x, y, s });
  w.box.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  w.box.style.visibility = visible ? "visible" : "hidden";
}
/** Where a piece of the screen is on the stage. */
function where(name, el) {
  const w = windows[name];
  const r = el.getBoundingClientRect();
  return { x: w.x + (r.x + r.width / 2) * w.s, y: w.y + (r.y + r.height / 2 + w.top) * w.s };
}
function find(name, label, scope = "") {
  const doc = windows[name].doc;
  const list = [...doc.querySelectorAll(`${scope} button, ${scope} label, ${scope} [role=radio]`)].filter((e) => e.offsetParent);
  const el = list.find((e) => (e.getAttribute("aria-label") || e.textContent).trim() === label) ?? list.find((e) => e.textContent.trim().startsWith(label));
  if (!el) throw new Error(`not on the screen: ${label}`);
  return el;
}
/** The part of the screen that scrolls. */
const scroller = (name) => [...windows[name].doc.querySelectorAll("main, main *")].find((e) => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(windows[name].frame.contentWindow.getComputedStyle(e).overflowY));
/** Moves the camera onto a part of the window: cx, cy in screen pixels. */
function camera(name, base, cx, cy, zoom, k) {
  const s = lerp(base.s, base.s * zoom, k);
  const w = windows[name];
  const fx = base.x + cx * base.s, fy = base.y + (cy + w.top) * base.s;
  place(name, lerp(base.x, 960 - cx * base.s * zoom, k), lerp(base.y, 470 - (cy + w.top) * base.s * zoom, k), s);
  return { fx, fy };
}

const mouse = { x: 1500, y: 1200, from: null, to: null, a: 0, b: 1, press: -9, shown: false, finger: false };
function go(t, x, y, d = 0.85) { Object.assign(mouse, { from: { x: mouse.x, y: mouse.y }, to: { x, y }, a: t, b: t + d, shown: true }); }
function cursor(t) {
  if (!mouse.shown) return "";
  if (mouse.to) {
    const k = seg(t, mouse.a, mouse.b);
    mouse.x = lerp(mouse.from.x, mouse.to.x, k);
    mouse.y = lerp(mouse.from.y, mouse.to.y, k) - Math.sin(k * Math.PI) * 40;
  }
  const since = t - mouse.press;
  const ring = since < 0.5 ? `<circle cx="${mouse.x}" cy="${mouse.y}" r="${18 + since * 130}" fill="none" stroke="${C.amber}" stroke-width="${10 - since * 18}"/>` : "";
  const s = since < 0.18 ? 0.84 : 1;
  if (mouse.finger) return `${ring}<circle cx="${mouse.x}" cy="${mouse.y}" r="${34 * s}" fill="${C.ink}" fill-opacity="${since < 0.18 ? 0.6 : 0.34}" stroke="#fff" stroke-width="5"/>`;
  return `${ring}<path transform="translate(${mouse.x} ${mouse.y}) scale(${2.5 * s})" d="M0 0v22l5.4-4.8 3.6 8.2 4-1.7-3.5-8.1 7.2-.6z" fill="${C.ink}" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>`;
}

// ------------------------------------------------------------------- scenes

/** acts: things that happen once. draw: the picture at any moment, back and
 *  front of the app windows. Times count from the start of the scene. */
const SCENES = [
  {
    name: "Aam download ka haal",
    length: 11,
    captions: [
      [0.5, 4.7, "Aam download: aahista… <b>bohat</b> aahista.", "An ordinary download: slow… very slow."],
      [5.2, 7.5, "Aur phir <b>bijli chali gayi.</b>", "And then the power goes out."],
      [7.9, 10.8, "Sab kuch dobara. <b>Zero se.</b>", "Everything again. From zero."],
    ],
    sounds: [[0, "slow"], [5, "off"], [7.7, "on"], [8.1, "sad"]],
    draw(t) {
      const dark = between(t, 5, 7.7);
      const after = t >= 7.7;
      const p = after ? 0 : 0.03 + 0.15 * clamp(t / 5);
      const left = ["3 ghante 12 min baqi", "3 ghante 48 min baqi", "5 ghante 6 min baqi", "9 ghante 31 min baqi"][Math.min(3, Math.floor(t / 1.25))];
      const x = 260 + 1400 * p;
      if (dark) return { back: all("#07090e"), front: eyes(560, 540, t, 30) + (t > 6.1 ? T(690, 540, 54, "…bijli?", `fill="#fff" opacity="${out(t, 6.1, 6.4)}"`) : "") };
      const fall = after ? out(t, 7.9, 8.5) : 0;
      return {
        back: all(C.paper) + rect(140, 150, 1640, 700, 44, "#fff", `stroke="${C.ink}" stroke-width="5"`) +
          rect(140, 150, 1640, 84, 44, C.sand) + rect(140, 192, 1640, 44, 0, C.sand) + `<path d="M140 236h1640" stroke="${C.ink}" stroke-width="5"/>` +
          [0, 1, 2].map((i) => `<circle cx="${196 + i * 44}" cy="194" r="13" fill="#fff" stroke="${C.ink}" stroke-width="4"/>`).join("") +
          T(260, 340, 58, "shaadi-ki-video.mp4", `fill="${C.ink}"`) + T(1660, 340, 48, "2.1 GB", `fill="#535a69" text-anchor="end" class="plain"`) +
          bar(260, 640, 1400, 46, p, "#9aa3b5") +
          (after ? T(260, 760, 50, "Download nakaam. Dobara shuru karein?", `fill="#c4321f"`) : T(260, 760, 50, left, `fill="#535a69" class="plain"`)) + T(1660, 760, 50, `${Math.round(p * 100)}%`, `fill="${C.ink}" text-anchor="end"`),
        front: after
          ? tortoise({ x: 420, y: 640 - Math.sin(fall * Math.PI) * 120 - fall * 158, scale: 0.92, turn: 180 * fall + (fall === 1 ? Math.sin((t - 8.5) * 6.5) * 9 : 0), walk: t * 13, lid: 0.05, mouth: -0.4, look: -0.4 })
          : tortoise({ x: x + 40, y: 640, scale: 0.92, walk: t * 3.4, lid: 0.48 + 0.1 * Math.sin(t) }),
      };
    },
  },
  {
    name: "Baaz aa gaya",
    length: 8,
    captions: [[1.9, 4.5, "Salam! Main hoon <b>Baaz.</b>", "Hello! I am Baaz, the falcon."], [4.7, 7.8, "Free download manager. <b>Tez, aur sab yaad rakhta hai.</b>", "A free download manager. Fast, and it never forgets."]],
    sounds: [[0.05, "whoosh"], [1.05, "land"], [4.6, "tada"]],
    draw(t) {
      const sweep = seg(t, 0.1, 1.0);
      const landed = t > 1.05;
      const x = lerp(-300, 960, sweep), y = lerp(-200, 900, sweep ** 1.3);
      const title = out(t, 4.6, 5.2);
      const fx = lerp(x, 520, title);
      const edge = -500 + sweep * 3200;
      const flap = landed ? 40 + 70 * out(t, 1.1, 1.5) + Math.sin(t * 5) * 8 : 150;
      return {
        back: all(C.paper) + `<path d="M-900 0H${edge}L${edge - 500} 1080H-900z" fill="${C.night}"/>` + (t > 0.9 ? sky(t, out(t, 0.9, 1.6)) : "") + wind(t, 1 - out(t, 1.1, 2.2)) +
          (title ? `<g opacity="${title}">${T(860, 470, 300, "Baaz", `fill="${C.moon}" style="letter-spacing:-.045em"`)}${T(872, 590, 66, "Free download manager", `fill="${C.amber}"`)}</g>` : ""),
        front: tortoise({ x: 1560 + 700 * out(t, 0.55, 1.6), y: 960 - 220 * Math.sin(out(t, 0.55, 1.6) * Math.PI), scale: 0.8, turn: 900 * out(t, 0.55, 1.6), lid: 0, mouth: 1, walk: t * 20 }) +
          falcon({
            x: fx, y: landed ? 900 : y, scale: lerp(0.8, 1.32, sweep), turn: landed ? 0 : lerp(65, 20, sweep), squash: landed ? Math.sin(clamp((t - 1.05) / 0.5) * Math.PI * 2) * (1 - clamp((t - 1.05) / 0.5)) * 1.4 : -0.6,
            goggles: 1 - seg(t, 1.35, 1.75), brow: 0.6, wind: t * 7, lid: blink(t, 0.4), mouth: talk(t, [1.95, 4.0]), left: { raise: flap, spread: landed ? 0.5 + 0.5 * out(t, 1.1, 1.5) : 0.35 }, right: { raise: flap + 10, spread: landed ? 0.5 + 0.5 * out(t, 1.1, 1.5) : 0.35 },
          }) + bubble(850, 330, "Salam!", pop(t, 1.9) * (1 - seg(t, 4.3, 4.6)), -1, 72),
      };
    },
  },
  {
    name: "Pehla download",
    length: 17,
    async load() { await open("pc", "&film", PC); },
    captions: [
      [0.5, 3.4, "Link copy karein, phir <b>Paste</b> dabayein.", "Copy a link, then press Paste."],
      [4.2, 7.6, "Naam, size, folder: sab saamne. <b>Download</b> dabayein.", "Name, size, folder: all in view. Press Download."],
      [9.6, 13.1, "File <b>kai hisson</b> mein aati hai, sab ek saath.", "The file arrives in many parts, all at once."],
      [13.3, 16.7, "Har par ek hissa. <b>Is liye tez.</b>", "Every feather is one part. That is why it is fast."],
    ],
    sounds: [[0.2, "slide"], [2.6, "click"], [2.9, "pop"], [7.2, "click"], [7.6, "whoosh"], [10, "shimmer"]],
    acts: [
      [1.5, (t) => { const p = where("pc", find("pc", "Paste", "main")); go(t, p.x, p.y, 1); }],
      [2.6, (t) => { mouse.press = t; find("pc", "Paste", "main").click(); }],
      [5.6, (t) => { const p = where("pc", find("pc", "Download", "dialog")); go(t, p.x, p.y, 1.2); }],
      [7.2, (t) => { mouse.press = t; find("pc", "Download", "dialog").click(); }],
      [8.1, (t) => go(t, 1500, 1200, 0.9)],
    ],
    draw(t) {
      const base = { x: 90, y: 150 + 900 * (1 - out(t, 0, 0.7)), s: 1.18 };
      const dialog = seg(t, 3.1, 3.9) * (1 - seg(t, 7.7, 8.5));
      const wing = seg(t, 9.2, 10.3);
      if (dialog) camera("pc", base, 520, 325, 1.42, dialog);
      else camera("pc", base, 800, 260, 1.75, wing);
      const near = Math.max(dialog, wing);
      return {
        back: all(C.paper) + step(t, 0.3, "1", "Link paste karein", near),
        front: falcon({
          x: lerp(1665, 1790, near), y: 1075 + 40 * near, scale: 1.02, turn: -4 * near, brow: 0.3, lid: blink(t, 1.2), look: t < 8.5 ? [-1, 0.1 + 0.5 * dialog] : [-1, -0.5], mouth: talk(t, [0.6, 3], [4.3, 7], [9.7, 12.6], [13.4, 15.6]), wind: t * 3,
          tilt: 3 * Math.sin(t * 2), left: { raise: t < 3 ? 95 * seg(t, 0.8, 1.3) : 70 + 50 * seg(t, 9.8, 10.4) + 8 * Math.sin(t * 6), spread: 0.55 }, right: { raise: 10 + 110 * seg(t, 13.2, 13.7) * (1 + 0.1 * Math.sin(t * 14)), spread: 0.3 + 0.7 * seg(t, 13.2, 13.7) },
        }) + cursor(t),
      };
    },
  },
  {
    name: "Video, apni quality mein",
    length: 16,
    async load() { await open("pc", "&film&view=video", PC); },
    captions: [
      [0.5, 4.2, "Video ka link dein, <b>har quality</b> saamne.", "Give it a video link and see every quality."],
      [4.6, 8.6, "4K, 1080p ya 480p. <b>Size bhi saath likha hai.</b>", "4K, 1080p or 480p, each with its size."],
      [9.4, 12.4, "Sirf gaana chahiye? <b>MP3!</b>", "Only want the song? MP3!"],
      [12.8, 15.7, "Baaz tasveer aur awaz khud jor deta hai.", "Baaz joins picture and sound for you."],
    ],
    sounds: [[0.2, "slide"], [5.4, "click"], [7.3, "click"], [9.4, "click"], [9.6, "dance"], [12.8, "click"], [14.6, "click"], [14.9, "whoosh"]],
    acts: [
      [4.4, (t) => { const p = where("pc", find("pc", "2160p")); go(t, p.x - 120, p.y, 0.9); }],
      [5.4, (t) => { mouse.press = t; find("pc", "2160p").click(); }],
      [6.3, (t) => { const p = where("pc", find("pc", "1080p60")); go(t, p.x - 120, p.y, 0.8); }],
      [7.3, (t) => { mouse.press = t; find("pc", "1080p60").click(); }],
      [8.4, (t) => { const p = where("pc", find("pc", "Sirf awaz")); go(t, p.x, p.y, 0.8); }],
      [9.4, (t) => { mouse.press = t; find("pc", "Sirf awaz").click(); }],
      [11.9, (t) => { const p = where("pc", find("pc", "Video", "main")); go(t, p.x, p.y, 0.8); }],
      [12.8, (t) => { mouse.press = t; find("pc", "Video", "main").click(); }],
      [13.9, (t) => { const p = where("pc", [...windows.pc.doc.querySelectorAll("main button")].at(-1)); go(t, p.x, p.y, 0.75); }],
      [14.75, (t) => { mouse.press = t; [...windows.pc.doc.querySelectorAll("main button")].at(-1).click(); }],
    ],
    draw(t) {
      const base = { x: 90, y: 150 + 900 * (1 - out(t, 0, 0.7)), s: 1.18 };
      const near = seg(t, 2.6, 3.8);
      camera("pc", base, 640, 390, 1.34, near);
      const page = scroller("pc");
      if (page) page.scrollTop = (page.scrollHeight - page.clientHeight) * seg(t, 13.0, 13.8);
      const dance = seg(t, 9.5, 9.9) * (1 - seg(t, 12.4, 12.8));
      const feet = onBeat(t);
      const notes = dance ? [0, 1, 2, 3].map((i) => { const k = (t * 0.7 + i / 4) % 1; return T(1500 + i * 95 + Math.sin(t * 3 + i) * 24, 640 - k * 420, 84, i % 2 ? "♪" : "♫", `fill="${i % 2 ? C.amber : C.red}" stroke="${C.ink}" stroke-width="9" paint-order="stroke" opacity="${(dance * Math.sin(k * Math.PI)).toFixed(2)}" style="font-family:'Segoe UI Symbol',sans-serif"`); }).join("") : "";
      return {
        back: all(C.paper) + step(t, 0.3, "2", "Video ki quality chunein", near),
        front: falcon({
          x: lerp(1665, 1760, near) + dance * Math.sin(feet) * 26, y: 1080 + near * 30 - dance * Math.abs(Math.sin(feet)) * 34, scale: 1.02, turn: dance * Math.sin(feet) * 7, brow: 0.1, lid: dance ? 1 : blink(t, 2), look: [-1, 0.2], wind: t * (3 + dance * 4),
          mouth: talk(t, [0.6, 3.8], [4.7, 8], [12.9, 15]) || dance * 0.5, tilt: dance * Math.sin(feet + 1) * 10, left: { raise: lerp(60, 110, dance) + Math.sin(feet) * 34 * dance, spread: 0.6 }, right: { raise: lerp(10, 110, dance) - Math.sin(feet) * 34 * dance, spread: 0.4 + 0.4 * dance },
        }) + notes + cursor(t),
      };
    },
  },
  {
    name: "Browser ke saath",
    length: 12.5,
    captions: [
      [0.5, 3.6, "Browser mein <b>Baaz extension</b> lagayein.", "Add the Baaz extension to your browser."],
      [4.0, 7.4, "Video par yeh <b>Download</b> button aa jata hai.", "A Download button appears on the video."],
      [8.2, 12.2, "Browser ke aam download bhi <b>seedha Baaz ke paas.</b>", "Ordinary downloads go straight to Baaz too."],
    ],
    sounds: [[0.2, "slide"], [2.9, "pop"], [4.9, "click"], [5.1, "pop"], [7.4, "click"], [7.9, "whoosh"], [10.5, "land"]],
    acts: [
      [3.8, (t) => go(t, 1130, 262, 1)],
      [4.9, (t) => { mouse.press = t; }],
      [6.2, (t) => go(t, 1010, 480, 0.9)],
      [7.4, (t) => { mouse.press = t; }],
      [8.2, (t) => go(t, 1500, 1200, 0.9)],
    ],
    draw(t) {
      const y = 900 * (1 - out(t, 0, 0.7));
      const open1 = pop(t, 5) * (1 - seg(t, 7.9, 8.2));
      const pill = pop(t, 2.9) * (1 - (t > 4.95 ? 1 : 0));
      const fly = seg(t, 8.2, 10.4);
      const rows = [["4K", "1.48 GB"], ["1080p", "412 MB"], ["720p", "238 MB"], ["MP3", "24 MB"]];
      const px = lerp(1010, 1560, fly), py = lerp(470, 660, fly) - Math.sin(fly * Math.PI) * 330;
      const flying = t > 8.1;
      return {
        back: all(C.paper) + step(t, 0.3, "3", "Browser ko Baaz se jorein") + `<g transform="translate(0 ${y})">
          ${rect(90, 160, 1240, 740, 26, "#fff", `stroke="${C.ink}" stroke-width="5"`)}
          <path d="M92 186q0 -24 26 -24h1184q26 0 26 24v46H92z" fill="${C.sand}"/>
          ${rect(130, 176, 760, 42, 21, "#fff")}${T(158, 206, 25, "https://koi-bhi-video.example", `class="plain" fill="#535a69"`)}
          <g transform="translate(1250 197)">${mark(0, 0, 40)}</g>
          <clipPath id="clip"><rect x="112" y="250" width="1196" height="630" rx="16"/></clipPath>
          <g clip-path="url(#clip)"><g transform="translate(112 250) scale(1.25)">
            <defs><linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2740"/><stop offset=".55" stop-color="#7a5a55"/><stop offset=".8" stop-color="#f0a24a"/></linearGradient></defs>
            <rect width="960" height="504" fill="url(#dawn)"/><circle cx="250" cy="${360 - t * 6}" r="52" fill="#ffe2ab"/>
            ${[[0, 150, 1.15, 74], [300, 92, 0.7, 52], [520, 200, 0.55, 46]].map(([from, y, s, v], i) => bird(((from + t * v) % 1100) - 60, y + Math.sin(t * 0.9 + i * 2) * 16, s, Math.sin(t * (7 + i)) * (Math.sin(t * 0.8 + i) > -0.2 ? 1 : 0.15))).join("")}
            <path d="M0 400 90 322l62 44 104-122 78 92 70-54 118 132 96-88 92 66 110-140 140 166v120H0Z" fill="#4a3a4a"/><path d="M0 460 120 390l96 52 128-84 116 90 150-70 130 62 220-96v196H0Z" fill="#231d2c"/>
            <path d="M0 470h960v40H0z" fill="#000" opacity=".5"/><path d="M24 486h912" stroke="#fff" stroke-width="5" opacity=".35"/><path d="M24 486h${160 + t * 12}" stroke="#fff" stroke-width="5"/>
          </g></g>
          ${pill > 0 ? `<g transform="translate(1130 312) scale(${pill})">${rect(-140, -40, 280, 80, 20, C.amber)}<path d="M-92 -16v22m-11 -9l11 11 11 -11M-108 16h32" stroke="${C.ink}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${T(-56, 13, 38, "Download", `fill="${C.ink}"`)}</g>` : ""}
          ${open1 > 0 ? `<g transform="translate(1280 280) scale(${open1})">${rect(-480, 0, 480, 390, 24, "#fff")}${T(-450, 56, 34, "Shaheen ki parwaz", `fill="${C.ink}"`)}
            ${rows.map(([q, s], i) => `${rect(-480, 84 + i * 74, 480, 74, 0, i === 1 && t > 6.9 ? "#fff1d6" : "#fff")}<path d="M-480 ${84 + i * 74}h480" stroke="#e5dfd1" stroke-width="2"/>${T(-450, 133 + i * 74, 34, q, `fill="${C.ink}"`)}${T(-30, 132 + i * 74, 31, s, `text-anchor="end" class="plain" fill="#535a69"`)}`).join("")}</g>` : ""}
        </g>` + `<g transform="translate(1640 ${710 + y})">${rect(-150, -150, 300, 300, 66, C.night)}${mark(0, 0, 200)}</g>`,
        front: (flying && t < 10.55 ? falcon({
          x: px + 70, y: py + 250, scale: 0.86, turn: 14, goggles: 1, brow: 0.8, wind: t * 12, look: [1, 0.4], left: { raise: 95 + Math.sin(t * 24) * 45, spread: 1 }, right: { raise: 95 + Math.sin(t * 24) * 45, spread: 1 },
          hold: `<g transform="translate(200 486)">${rect(-96, -20, 192, 118, 16, C.amber2, `stroke="${C.ink}" stroke-width="5"`)}${T(0, 54, 46, "1080p", `text-anchor="middle" fill="${C.ink}" stroke="none"`)}</g>`,
        }) : "") + (t >= 10.5 ? `<g transform="translate(1790 ${580 - 40 * pop(t, 10.5)}) scale(${pop(t, 10.5)})"><circle r="58" fill="${C.good}" stroke="#fff" stroke-width="8"/><path d="M-24 2l17 18 32 -36" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/></g>` : "") + cursor(t),
      };
    },
  },
  {
    name: "Phone par: Share, phir Baaz",
    length: 12,
    finger: true,
    async load() { await open("phone", "&view=video", { w: 380, h: 760, radius: 38 }); },
    captions: [
      [0.5, 4.0, "Phone par video ke neeche <b>Share</b> dabayein…", "On the phone press Share below the video…"],
      [4.3, 6.9, "…aur <b>Baaz</b> chunein.", "…and choose Baaz."],
      [7.6, 11.7, "Screen band kar dein, <b>download chalta rahega.</b>", "Switch the screen off. The download goes on."],
    ],
    sounds: [[0.2, "slide"], [3.2, "click"], [3.4, "slide"], [6.1, "click"], [6.4, "pop"], [8.7, "tick"]],
    acts: [[2.2, (t) => go(t, 640 + PHONE, 640, 0.9)], [3.2, (t) => { mouse.press = t; }], [5, (t) => go(t, 502 + PHONE, 848, 0.9)], [6.1, (t) => { mouse.press = t; }], [7.3, (t) => go(t, 1500, 1200, 0.9)]],
    draw(t) {
      const y = 1000 * (1 - out(t, 0, 0.7));
      const sheet = out(t, 3.4, 3.9);
      const inApp = t > 6.4;
      const off = seg(t, 8.6, 9.0);
      place("phone", 350 + PHONE, 122, 1.13, inApp && off < 1);
      const apps = [["Messages", "#3a7d5d", "M-26 -16h52v32h-30l-14 14v-14h-8z"], ["Baaz", C.night, ""], ["Mail", "#1f6fb2", "M-28 -18h56v36h-56zM-28 -18l28 22 28 -22"], ["Notes", "#8a7a5c", "M-20 -26h40v52h-40zM-10 -10h20M-10 4h20"]];
      return {
        back: all(C.paper) + step(t, 0.3, "4", "Phone par bhi") + `<g transform="translate(${PHONE} ${y})">
          ${rect(332, 104, 466, 896, 58, C.ink)}<clipPath id="ph"><rect x="350" y="122" width="430" height="859" rx="42"/></clipPath>
          <g clip-path="url(#ph)">${rect(350, 122, 430, 859, 0, "#fff")}
            <g transform="translate(350 122)"><rect width="430" height="280" fill="#1c2740"/><circle cx="130" cy="190" r="34" fill="#ffe2ab"/><path d="M0 230 90 150 180 226 270 130 430 240v50H0z" fill="#4a3a4a"/><path d="M196 118l50 30-50 30z" fill="#fff"/>
              ${T(26, 340, 32, "Shaheen ki parwaz", `fill="${C.ink}"`)}${T(26, 380, 24, "2.4 lakh views", `class="plain" fill="#535a69"`)}
              ${rect(26, 470, 158, 66, 33, C.sand)}${T(105, 513, 28, "Pasand", `text-anchor="middle" fill="${C.ink}"`)}${rect(204, 470, 172, 66, 33, t > 3.2 && t < 3.5 ? C.amber : C.sand)}${T(290, 513, 28, "Share", `text-anchor="middle" fill="${C.ink}"`)}
              ${[0, 1].map((i) => `${rect(26, 590 + i * 130, 160, 100, 14, C.sand)}${rect(206, 604 + i * 130, 190, 20, 10, C.sand)}${rect(206, 640 + i * 130, 130, 20, 10, C.sand)}`).join("")}
            </g>
            <rect x="350" y="122" width="430" height="859" fill="#000" opacity="${(sheet * 0.45).toFixed(2)}"/>
            <g transform="translate(350 ${981 - 300 * sheet})">${rect(0, 0, 430, 340, 34, "#fff")}${T(28, 60, 30, "Kis ko bhejein?", `fill="${C.ink}"`)}
              ${apps.map(([n, c, d], i) => `<g transform="translate(${56 + i * 106} 166) scale(${i === 1 ? 1 + 0.09 * Math.sin(t * 7) * (t > 4.2 ? 1 : 0) : 1})">${rect(-42, -42, 84, 84, 22, c)}${d ? `<path d="${d}" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>` : mark(0, 0, 62)}${T(0, 78, 23, n, `text-anchor="middle" fill="${C.ink}"`)}</g>`).join("")}</g>
          </g></g>`,
        front: (off > 0 ? `<g transform="translate(${PHONE} 0)"><rect x="350" y="122" width="430" height="859" rx="42" fill="#05070b" opacity="${off}"/>
            <g opacity="${out(t, 9.2, 9.7)}">${rect(374, 420, 382, 150, 26, C.night2)}${mark(420, 466, 46)}${T(456, 478, 28, "shaheen.mp4", `fill="${C.moon}"`)}${bar(400, 516, 330, 20, 0.35 + 0.6 * seg(t, 9.4, 11.8), C.amber, C.night3)}${T(728, 478, 28, `${Math.round(35 + 60 * seg(t, 9.4, 11.8))}%`, `text-anchor="end" fill="${C.amber}"`)}</g></g>` : "") +
          `<g>${["Share", "Baaz", "Bas!"].map((w, i) => { const k = pop(t, [3.2, 6.1, 9.4][i]); return k ? `<g transform="translate(${1090} ${300 + i * 165}) scale(${k})">${T(0, 0, 150, w, `fill="${i === 1 ? C.amber : C.ink}" ${i === 1 ? `stroke="${C.ink}" stroke-width="6" paint-order="stroke"` : ""}`)}</g>` : ""; }).join("")}</g>` +
          falcon({ x: 1690, y: 1040, scale: 1.12, lid: blink(t, 0.7), brow: 0.1, look: [-1, 0.1], wind: t * 3, mouth: talk(t, [0.6, 3.6], [4.4, 6.4], [7.7, 11]), tilt: 4 * Math.sin(t * 2.2), left: { raise: 88 + 10 * Math.sin(t * 5), spread: 0.6 }, right: { raise: 12, spread: 0.2 } }) + cursor(t),
      };
    },
  },
  {
    name: "Raat ki queue",
    length: 11,
    dark: true,
    captions: [[0.6, 4.6, "Raat ki <b>queue</b> lagayein, aur aap so jayein.", "Set the night queue and go to sleep."], [5.2, 10.6, "Kaam khatam? <b>Computer khud band ho jata hai.</b>", "All done? The computer switches itself off."]],
    sounds: [[0.1, "night"], [2, "snore"], [5, "snore"], [8, "off"]],
    draw(t) {
      const k = clamp((t - 0.8) / 7);
      const hour = 23 + 6.2 * k;
      const files = [["Drama, 8 qistein", 0, 0.45], ["Ubuntu.iso", 0.4, 0.75], ["Gaane, 40 files", 0.7, 1]];
      const dead = t > 8;
      const breath = Math.sin(t * 1.9);
      const zzz = [0, 1, 2].map((i) => { const z = (t * 0.45 + i / 3) % 1; return T(1500 + z * 130 + Math.sin(z * 9) * 16, 560 - z * 300, 50 + z * 60, "Z", `fill="${C.moon}" opacity="${Math.sin(z * Math.PI).toFixed(2)}"`); }).join("");
      return {
        back: all(C.night) + sky(t) + `<g transform="translate(0 -74)"><circle cx="1600" cy="190" r="84" fill="#ffe9c0"/><circle cx="1640" cy="164" r="76" fill="${C.night}"/>
          <path d="M0 960h1920v200H0z" fill="#0c101a"/>
          ${rect(200, 170, 900, 590, 30, "#0a0d15", `stroke="${C.night3}" stroke-width="12"`)}${rect(600, 766, 100, 120, 0, C.night3)}${rect(430, 880, 440, 34, 17, C.night3)}${rect(120, 912, 1100, 48, 10, "#3b2c1c")}
          ${dead ? `<g opacity="${1 - seg(t, 8, 8.35)}">${rect(230, 460, 840, 6, 3, "#fff")}</g>` : `${rect(224, 194, 852, 542, 18, C.paper)}${T(270, 272, 48, "Raat ki queue", `fill="${C.ink}"`)}
          ${files.map(([n, a, b], i) => { const p = clamp((k - a) / (b - a)); return `${rect(264, 310 + i * 132, 772, 112, 18, "#fff")}${T(292, 362 + i * 132, 36, n, `fill="${C.ink}"`)}${T(1010, 362 + i * 132, 34, p >= 1 ? "Mukammal" : `${Math.round(p * 100)}%`, `text-anchor="end" fill="${p >= 1 ? C.good : C.ink}"`)}${rect(292, 384 + i * 132, 716, 16, 8, C.sand)}${rect(292, 384 + i * 132, 716 * p, 16, 8, p >= 1 ? C.good : C.amber)}`; }).join("")}`}
          <g transform="translate(1290 330)"><circle r="104" fill="${C.moon}" stroke="${C.night3}" stroke-width="12"/>${Array.from({ length: 12 }, (_, i) => `<rect x="-3" y="-92" width="6" height="16" fill="${C.ink}" transform="rotate(${i * 30})"/>`).join("")}
            <rect x="-6" y="-52" width="12" height="60" rx="6" fill="${C.ink}" transform="rotate(${(hour % 12) * 30})"/><rect x="-4" y="-80" width="8" height="88" rx="4" fill="${C.red}" transform="rotate(${(hour % 1) * 360})"/><circle r="9" fill="${C.ink}"/></g></g>`,
        front: `<g transform="translate(0 -74)">` + falcon({ x: 1440, y: 968, scale: 1.0 + breath * 0.008, tilt: 13 + breath * 3, cap: true, lid: 1, brow: -0.6, mouth: 0.14 + 0.2 * Math.max(0, breath), wind: 0, left: { raise: 4, spread: 0 }, right: { raise: 4, spread: 0 }, squash: breath * 0.18 }) +
          tortoise({ x: 1740, y: 964, scale: 0.62, flip: -1, lid: 1, turn: breath }) + zzz + "</g>",
      };
    },
  },
  {
    name: "Bijli gayi? Koi masla nahin",
    length: 9.5,
    captions: [[0.3, 2.5, "Aur jab <b>bijli phir jaye?</b>", "And when the power goes out again?"], [3.0, 5.2, "Baaz ko <b>yaad rehta hai.</b>", "Baaz remembers."], [5.6, 9.2, "Wahin se shuru, <b>jahan ruka tha.</b>", "It carries on exactly where it stopped."]],
    sounds: [[0, "whoosh"], [2.6, "off"], [5.3, "on"], [5.5, "whoosh"], [8, "done"]],
    draw(t) {
      const dark = between(t, 2.6, 5.3);
      const p = t < 2.6 ? 0.04 + 0.57 * out(t, 0, 2.6) : 0.61 + 0.39 * seg(t, 5.4, 8);
      const x = 260 + 1400 * p;
      const party = out(t, 8, 9.2);
      const flap = Math.sin(t * 22) * 45;
      if (dark) return { back: all("#07090e") + bar(260, 740, 1400, 46, 0.61, "#7a5410", "#10141e"), front: eyes(1060, 330, t, 34, C.amber) + eyes(1066, 612, t + 0.8, 22) + T(1150, 716, 64, "61% yaad hai", `fill="${C.amber}" opacity="${out(t, 3.2, 3.6)}"`) };
      const bits = party ? Array.from({ length: 34 }, (_, i) => { const a = (i / 34) * Math.PI * 2, r = 720 * party * (0.4 + ((i * 37) % 10) / 14); return `<path transform="translate(${1500 + Math.cos(a) * r} ${480 + Math.sin(a) * r * 0.7 + party * party * 180}) rotate(${i * 40 + t * 200})" d="M0 0q26 -14 60 0q-34 14 -60 0z" fill="${[C.amber, C.amber2, C.red, C.slate][i % 4]}" stroke="${C.ink}" stroke-width="3" opacity="${1 - party ** 3}"/>`; }).join("") : "";
      return {
        back: all(C.paper) + rect(140, 130, 1640, 760, 44, "#fff", `stroke="${C.ink}" stroke-width="5"`) + T(260, 246, 58, "shaadi-ki-video.mp4", `fill="${C.ink}"`) + `<g transform="translate(1640 226)">${mark(0, 0, 76)}</g>` +
          bar(260, 740, 1400, 46, p) + T(260, 850, 50, p >= 1 ? "Mukammal!" : "42 MB/s", `fill="${p >= 1 ? C.good : "#535a69"}"`) + T(1660, 850, 54, `${Math.round(p * 100)}%`, `fill="${C.ink}" text-anchor="end"`) + (t < 2.4 || between(t, 5.5, 7.9) ? wind(t, 0.5, -1) : ""),
        front: tortoise({ x: x - 30, y: 706 + Math.sin(t * 6) * 8, scale: 0.72, lid: 0, look: 0.6, mouth: 1, walk: t * 12, turn: 5 * Math.sin(t * 5), stretch: 0.6 }) +
          falcon({ x: x - 20, y: 600 + Math.sin(t * 6) * 8, scale: 0.86, turn: p >= 1 ? 0 : 10, goggles: 1 - seg(t, 8, 8.4), brow: 0.7, wind: t * 12, look: [0.8, 0], lid: 0, mouth: p >= 1 ? 0.7 : 0, left: { raise: 95 + flap, spread: 1 }, right: { raise: 95 + flap, spread: 1 } }) + bits,
      };
    },
  },
  {
    name: "Free, hamesha ke liye",
    length: 8,
    dark: true,
    captions: [[1.2, 7.7, "Abhi download karein. <b>Baaz intezar mein hai.</b>", "Download it now. Baaz is waiting."]],
    sounds: [[0, "tada"], [1.2, "pop"], [1.5, "pop"], [1.8, "pop"], [2.1, "pop"]],
    draw(t) {
      const k = out(t, 0, 0.6);
      return {
        back: all(C.night) + sky(t) + `<g opacity="${k}" transform="translate(0 ${30 * (1 - k)})">${mark(930, 270, 210)}${T(1070, 340, 250, "Baaz", `fill="${C.moon}" style="letter-spacing:-.045em"`)}${T(826, 490, 74, "Free. Hamesha ke liye.", `fill="${C.amber}"`)}</g>` +
          ["Windows", "Mac", "Linux", "Android"].map((n, i) => { const s = pop(t, 1.2 + i * 0.3); const x = [826, 1106, 1266, 1452][i], w = [262, 142, 168, 226][i]; return s ? `<g transform="translate(${x + w / 2} 610) scale(${s})">${rect(-w / 2, -44, w, 88, 24, C.night3)}${T(0, 16, 44, n, `text-anchor="middle" fill="${C.moon}"`)}</g>` : ""; }).join(""),
        front: tortoise({ x: 1560, y: 890, scale: 0.82, flip: -1, lid: 0.1, mouth: 1, stretch: 0.5 + 0.5 * Math.sin(t * 4) }) +
          falcon({ x: 460, y: 900, scale: 1.26, lid: blink(t, 1.4), brow: 0.2, look: [0.7, 0], wind: t * 3, mouth: talk(t, [1.3, 4.4]), tilt: 3 * Math.sin(t * 2), left: { raise: 30, spread: 0.4 }, right: { raise: 130 + 18 * Math.sin(t * 9), spread: 0.9 } }),
      };
    },
  },
];

let at = 0;
for (const s of SCENES) { s.start = at; at += s.length; }

// ---------------------------------------------------------- the frame's work

const back = document.getElementById("back");
const front = document.getElementById("front");
const caption = document.getElementById("caption");
let scene = null;
let next = 0;
let last = 0;

window.film = {
  length: at,
  scenes: SCENES.map(({ name, start, length, captions, sounds }) => ({ name, start, length, captions, sounds })),
  keepTime(b) { beat = b; },
  async enter(i) {
    scene = SCENES[i];
    holder.replaceChildren();
    Object.assign(mouse, { x: 1500, y: 1200, to: null, press: -9, shown: false, finger: !!scene.finger });
    next = 0;
    last = 0;
    await document.fonts.load("700 20px Display");
    await document.fonts.load("500 20px Text");
    await scene.load?.();
    scene.draw(0);
  },
  /** Everything as it is t seconds into the scene. */
  frame(t) {
    const acts = scene.acts ?? [];
    while (next < acts.length && acts[next][0] <= t) acts[next++][1](t);
    const p = scene.draw(t);
    back.innerHTML = p.back;
    front.innerHTML = p.front;
    const c = scene.captions.find(([a, b]) => t >= a && t < b);
    caption.style.visibility = c ? "visible" : "hidden";
    if (c) {
      if (caption.innerHTML !== c[2]) caption.innerHTML = c[2];
      caption.className = scene.dark ? "dark" : "";
      const k = Math.min(out(t, c[0], c[0] + 0.28), 1 - seg(t, c[1] - 0.15, c[1]));
      caption.style.opacity = k;
      caption.style.transform = `translate(-50%, ${(1 - k) * 26}px)`;
    }
  },
  /** Moves the transitions inside the app's screens along with the film. */
  settle(t) {
    const passed = Math.max(0, (t - last) * 1000);
    last = t;
    for (const { doc } of Object.values(windows)) {
      if (!doc.defaultView) continue;
      for (const a of doc.getAnimations()) {
        if (a.playState === "finished") continue;
        const end = a.effect?.getComputedTiming().endTime ?? 0;
        a.pause();
        const now = Number(a.currentTime ?? 0) + (a.filmed ? passed : 0);
        a.filmed = true;
        if (Number.isFinite(end) && now >= end) a.finish();
        else a.currentTime = now;
      }
    }
  },
};
