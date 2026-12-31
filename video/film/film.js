import { wing } from "./wing.js";

/** Ink, pearl and one blue, as everywhere in Baaz. */
const C = { bg: "#07090d", ink: "#f4f7fb", ink2: "#b0bac8", ink3: "#8f9aab", night: "#0b111a", blue: "#5aa7ff", sky: "#8cc2ff", bad: "#ff8d7a", glass: "rgb(226 236 250 / 7%)", control: "rgb(226 236 250 / 11%)", track: "rgb(226 236 250 / 13%)", line: "rgb(226 236 250 / 14%)", sheet: "#121821" };

// ------------------------------------------------------------------ helpers

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
/** 0 before a, 1 after b, smooth in between. */
const seg = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const out = (t, a, b) => 1 - (1 - clamp((t - a) / (b - a))) ** 3;
const between = (t, a, b) => t >= a && t < b;
const T = (x, y, size, text, more = "") => `<text x="${x}" y="${y}" font-size="${size}" fill="${C.ink}" ${more}>${text}</text>`;
const rect = (x, y, w, h, r, fill, more = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const all = (fill, opacity = 1) => rect(0, 0, 1920, 1080, 0, fill, `opacity="${opacity}"`);
const glass = (x, y, w, h, r = 40, fill = C.glass) => rect(x, y, w, h, r, fill, `stroke="${C.line}" stroke-width="1.5"`) + `<path d="M${x + r} ${y + 1}h${w - 2 * r}" stroke="#f0f6ff" stroke-opacity=".18" stroke-width="1.5"/>`;
const HALF = "M50 96C48.2 90 44.8 85.2 41.3 81C39.2 78.3 38 75.8 36.8 73C23.5 59.5 9.5 39 6 8.5C11 17.5 17 24.5 24.2 29.5C23.3 26 22.9 22.8 23 19.5C28.5 29 35.5 35.7 43.5 39.5L43.5 22.5L37.5 6L50 12.5Z";
const mark = (x, y, s) => `<g transform="translate(${x - s / 2} ${y - s / 2}) scale(${s / 100})"><path fill="#79B5FF" d="${HALF}"/><path fill="#1C6FE8" transform="matrix(-1 0 0 1 100 0)" d="${HALF}"/></g>`;
const bar = (x, y, w, h, p, color = C.blue) => rect(x, y, w, h, h / 2, C.track) + (p > 0 ? rect(x, y, Math.max(h, w * p), h, h / 2, color) : "");
/** Comes in from a little below. */
const enter = (t, at, inside, d = 0.6) => { const k = out(t, at, at + d); return k ? `<g opacity="${k.toFixed(3)}" transform="translate(0 ${((1 - k) * 32).toFixed(1)})">${inside}</g>` : ""; };
/** The feathers of a file of which this much is there; some connections are quicker. */
const PACE = [1.12, 1.44, 1.05, 1.6, 1.22, 1, 1.35, 1.18, 1.52, 1.08, 1.3, 1.02, 1.41, 1.15, 1.26, 1.07];
const flight = (p) => PACE.map((k) => clamp(p * k));
/** A far bird. f: how high its wings are, -1 to 1. */
const bird = (x, y, s, f) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-44 ${-4 - f * 20}Q-20 ${-16 - f * 4} 0 -2Q20 ${-16 - f * 4} 44 ${-4 - f * 20}Q22 ${1 - f * 3} 6 9L0 16L-6 9Q-22 ${1 - f * 3} -44 ${-4 - f * 20}Z" fill="${C.night}"/>`;
const DAWN = `<defs><linearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1729"/><stop offset=".55" stop-color="#2a5185"/><stop offset=".85" stop-color="#b5d6f8"/></linearGradient></defs>`;

// ---------------------------------------------------- the real app in frames

const holder = document.getElementById("screens");
const windows = {};
const PC = { w: 1040, h: 650, bar: 34 };
/** The window in the middle of the stage, coming up at the start of a scene. */
const rest = (t) => ({ x: 284, y: 24 + 80 * (1 - out(t, 0, 0.7)), s: 1.3 });
/** How far to the right the phone stands. */
const PHONE = 90;

/** Opens the app's own demo screens; they run on the film's clock. */
async function open(name, query, { w, h, bar: top = 0, radius = 16 }) {
  const box = document.createElement("div");
  box.className = "window";
  box.style.cssText += `width:${w}px;height:${h + top}px;border-radius:${radius}px`;
  if (top) box.innerHTML = `<div style="height:${top}px;display:flex;align-items:center;gap:8px;padding:0 14px;color:#b0bac8;font:600 13px Mona"><img src="/mark.svg" width="16" height="16">Baaz</div>`;
  const frame = document.createElement("iframe");
  frame.width = w;
  frame.height = h;
  frame.src = `/demo/index.html?lang=ur&theme=dark${query}`;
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

const mouse = { x: 1700, y: 1200, from: null, to: null, a: 0, b: 1, press: -9, shown: false, finger: false };
function go(t, x, y, d = 0.85) { Object.assign(mouse, { from: { x: mouse.x, y: mouse.y }, to: { x, y }, a: t, b: t + d, shown: true }); }
function cursor(t) {
  if (!mouse.shown) return "";
  if (mouse.to) {
    const k = seg(t, mouse.a, mouse.b);
    mouse.x = lerp(mouse.from.x, mouse.to.x, k);
    mouse.y = lerp(mouse.from.y, mouse.to.y, k) - Math.sin(k * Math.PI) * 40;
  }
  const since = t - mouse.press;
  const ring = since < 0.5 ? `<circle cx="${mouse.x}" cy="${mouse.y}" r="${18 + since * 130}" fill="none" stroke="${C.blue}" stroke-width="${8 - since * 15}"/>` : "";
  const s = since < 0.18 ? 0.84 : 1;
  if (mouse.finger) return `${ring}<circle cx="${mouse.x}" cy="${mouse.y}" r="${34 * s}" fill="#fff" fill-opacity="${since < 0.18 ? 0.6 : 0.3}" stroke="#fff" stroke-width="3"/>`;
  return `${ring}<path transform="translate(${mouse.x} ${mouse.y}) scale(${2.5 * s})" d="M0 0v22l5.4-4.8 3.6 8.2 4-1.7-3.5-8.1 7.2-.6z" fill="#fff" stroke="${C.night}" stroke-width="1.6" stroke-linejoin="round"/>`;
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
      const after = t >= 7.7;
      const p = after ? 0 : 0.03 + 0.15 * clamp(t / 5);
      const left = ["3 ghante 12 min baqi", "3 ghante 48 min baqi", "5 ghante 6 min baqi", "9 ghante 31 min baqi"][Math.min(3, Math.floor(t / 1.25))];
      return {
        back: enter(t, -0.3, glass(320, 232, 1280, 520) + T(400, 344, 40, "shaadi-ki-video.mp4") + T(1520, 344, 32, "2.1 GB", `style="fill:${C.ink3}" text-anchor="end" class="plain"`) +
          T(392, 560, 176, `${Math.round(p * 100)}%`, `style="letter-spacing:-.05em"`) + (after ? T(1520, 552, 36, "Download nakaam", `style="fill:${C.bad}" text-anchor="end"`) : T(1520, 552, 32, left, `style="fill:${C.ink2}" text-anchor="end" class="plain"`)) +
          bar(400, 640, 1120, 16, p, C.ink3)) + (between(t, 5, 7.7) ? all("#000", 0.96) : after ? all("#000", 0.96 * (1 - out(t, 7.7, 8.1))) : ""),
        front: "",
      };
    },
  },
  {
    name: "Baaz aa gaya",
    length: 8,
    captions: [[1.9, 4.5, "Salam! Yeh hai <b>Baaz.</b>", "Hello! This is Baaz, the Urdu word for falcon."], [4.7, 7.8, "Free download manager. <b>Tez, aur sab yaad rakhta hai.</b>", "A free download manager. Fast, and it never forgets."]],
    sounds: [[0.05, "whoosh"], [1.05, "land"], [4.6, "tada"]],
    draw(t) {
      return {
        back: enter(t, 0.9, T(216, 520, 240, "Baaz", `style="letter-spacing:-.055em"`)) + enter(t, 1.4, T(228, 616, 48, "Free download manager", `style="fill:${C.ink2}"`)) +
          wing(1000 + 60 * (1 - out(t, 0, 1.2)), 128, 1.92, flight(0.95 * seg(t, 1, 6.4)), out(t, 0.1, 1.5)),
        front: "",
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
      const dialog = seg(t, 3.1, 3.9) * (1 - seg(t, 7.7, 8.5)), wide = seg(t, 9.2, 10.3);
      if (dialog) camera("pc", rest(t), 520, 325, 1.2, dialog);
      else camera("pc", rest(t), 615, 270, 1.6, wide);
      return { back: "", front: cursor(t) };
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
      camera("pc", rest(t), 520, 350, 1.22, seg(t, 2.6, 3.8));
      const page = scroller("pc");
      if (page) page.scrollTop = (page.scrollHeight - page.clientHeight) * seg(t, 13.0, 13.8);
      return { back: "", front: cursor(t) };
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
      [3.8, (t) => go(t, 1140, 316, 1)],
      [4.9, (t) => { mouse.press = t; }],
      [6.2, (t) => go(t, 1010, 480, 0.9)],
      [7.4, (t) => { mouse.press = t; }],
      [8.2, (t) => go(t, 1500, 1200, 0.9)],
    ],
    draw(t) {
      const y = 80 * (1 - out(t, 0, 0.7)), shown = out(t, 0, 0.7);
      const list = out(t, 5, 5.4) * (1 - seg(t, 7.9, 8.2)), pill = out(t, 2.9, 3.3) * (t > 4.95 ? 0 : 1);
      const fly = seg(t, 8.2, 10), there = out(t, 10, 10.6);
      const rows = [["4K", "1.48 GB"], ["1080p", "412 MB"], ["720p", "238 MB"], ["MP3", "24 MB"]];
      return {
        back: `<g opacity="${shown}" transform="translate(0 ${y})">${glass(90, 160, 1240, 740, 32, C.sheet)}${rect(130, 176, 760, 48, 24, C.control)}${T(158, 208, 24, "https://koi-bhi-video.example", `class="plain" style="fill:${C.ink2}"`)}${mark(1266, 200, 40)}
          <clipPath id="clip"><rect x="112" y="248" width="1196" height="630" rx="20"/></clipPath>
          <g clip-path="url(#clip)"><g transform="translate(112 248) scale(1.25)">${DAWN}<rect width="960" height="504" fill="url(#dawn)"/><circle cx="250" cy="${360 - t * 6}" r="52" fill="#f4f9ff"/>
            ${[[0, 150, 1.15, 74], [300, 92, 0.7, 52], [520, 200, 0.55, 46]].map(([from, y, s, v], i) => bird(((from + t * v) % 1100) - 60, y + Math.sin(t * 0.9 + i * 2) * 16, s, Math.sin(t * (7 + i)) * (Math.sin(t * 0.8 + i) > -0.2 ? 1 : 0.15))).join("")}
            <path d="M0 400 90 322l62 44 104-122 78 92 70-54 118 132 96-88 92 66 110-140 140 166v120H0Z" fill="#234063"/><path d="M0 460 120 390l96 52 128-84 116 90 150-70 130 62 220-96v196H0Z" fill="#0a121d"/>
            <path d="M24 480h912" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".3"/><path d="M24 480h${160 + t * 12}" stroke="#fff" stroke-width="4" stroke-linecap="round"/></g></g>
          ${pill > 0 ? `<g opacity="${pill}">${glass(1012, 280, 256, 72, 20, "rgb(14 19 27 / 86%)")}<path d="M1052 302v22m-11 -9l11 11 11 -11M1036 334h32" stroke="${C.blue}" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${T(1088, 327, 32, "Download")}</g>` : ""}
          ${list > 0 ? `<g opacity="${list}" transform="translate(0 ${-16 * (1 - list)})">${glass(800, 280, 480, 384, 28, "rgb(14 19 27 / 92%)")}${T(832, 340, 32, "Shaheen ki parwaz")}
            ${rows.map(([q, s], i) => `${i === 1 && t > 6.9 ? rect(801, 368 + i * 72, 478, 72, 0, "rgb(90 167 255 / 24%)") : ""}<path d="M800 ${368 + i * 72}h480" stroke="${C.line}" stroke-width="1.5"/>${T(832, 415 + i * 72, 32, q)}${T(1248, 414 + i * 72, 28, s, `text-anchor="end" class="plain" style="fill:${C.ink2}"`)}`).join("")}</g>` : ""}
        </g>` + enter(t, 0.3, glass(1430, 376, 400, 308, 40) + mark(1630, 496, 128) + T(1630, 632, 36, there ? "Baaz ko mil gaya" : "Baaz", `text-anchor="middle"`)) + (there ? `${bar(1494, 652, 272, 6, 0.9 * seg(t, 10.2, 12.4))}` : ""),
        front: (fly > 0 && fly < 1 ? `<g opacity="${Math.min(1, (1 - fly) * 5)}" transform="translate(${lerp(1040, 1630, fly)} ${lerp(476, 496, fly) - Math.sin(fly * Math.PI) * 160}) scale(${lerp(1, 0.6, fly)})">${glass(-104, -40, 208, 80, 24, C.blue)}<text y="12" font-size="36" text-anchor="middle" style="fill:${C.night}">1080p</text></g>` : "") + cursor(t),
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
    acts: [[2.2, (t) => go(t, 640 + PHONE, 580, 0.9)], [3.2, (t) => { mouse.press = t; }], [5, (t) => go(t, 512 + PHONE, 786, 0.9)], [6.1, (t) => { mouse.press = t; }], [7.3, (t) => go(t, 1500, 1200, 0.9)]],
    draw(t) {
      const y = 80 * (1 - out(t, 0, 0.7)), shown = out(t, 0, 0.7);
      const sheet = out(t, 3.4, 3.9), inApp = t > 6.4, off = seg(t, 8.6, 9.0), p = 0.35 + 0.6 * seg(t, 9.4, 11.8);
      place("phone", 350 + PHONE, 62, 1.13, inApp && off < 1);
      const apps = [["Messages", "M-26 -16h52v32h-30l-14 14v-14h-8z"], ["Baaz", ""], ["Mail", "M-28 -18h56v36h-56zM-28 -18l28 22 28 -22"], ["Notes", "M-20 -26h40v52h-40zM-10 -10h20M-10 4h20"]];
      const words = [["Share", 3.2], ["Baaz", 6.1], ["Bas!", 9.4]];
      const now = words.findLastIndex(([, at]) => t >= at);
      return {
        back: `<g opacity="${shown}" transform="translate(${PHONE} ${y - 60})">${rect(334, 106, 462, 891, 58, "#1b2330", `stroke="${C.line}" stroke-width="2"`)}<clipPath id="ph"><rect x="350" y="122" width="430" height="859" rx="42"/></clipPath>
          <g clip-path="url(#ph)">${rect(350, 122, 430, 859, 0, C.night)}
            <g transform="translate(350 122)">${DAWN}<rect width="430" height="280" fill="url(#dawn)"/><circle cx="130" cy="190" r="34" fill="#f4f9ff"/><path d="M0 230 90 150 180 226 270 130 430 240v50H0z" fill="#234063"/><path d="M196 118l50 30-50 30z" fill="#fff"/>
              ${T(26, 340, 30, "Shaheen ki parwaz")}${T(26, 380, 24, "2.4 lakh views", `class="plain" style="fill:${C.ink3}"`)}
              ${rect(26, 470, 158, 64, 32, C.control)}${T(105, 511, 28, "Pasand", `text-anchor="middle"`)}${rect(204, 470, 172, 64, 32, between(t, 3.2, 3.5) ? C.blue : C.control)}${T(290, 511, 28, "Share", `text-anchor="middle"`)}
              ${[0, 1].map((i) => `${rect(26, 590 + i * 130, 160, 100, 16, C.control)}${rect(206, 604 + i * 130, 190, 16, 8, C.control)}${rect(206, 640 + i * 130, 130, 16, 8, C.control)}`).join("")}</g>
            <rect x="350" y="122" width="430" height="859" fill="#000" opacity="${(sheet * 0.55).toFixed(2)}"/>
            <g transform="translate(350 ${981 - 296 * sheet})">${glass(0, 0, 430, 340, 36, "#18202b")}${T(32, 62, 30, "Kis ko bhejein?")}
              ${apps.map(([n, d], i) => `<g transform="translate(${56 + i * 106} 160)">${rect(-40, -40, 80, 80, 24, i === 1 ? "#0e1826" : C.control, i === 1 ? `stroke="${C.blue}" stroke-width="${3 * seg(t, 4.2, 4.6)}"` : "")}${d ? `<path d="${d}" fill="none" stroke="${C.ink2}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" transform="scale(.8)"/>` : mark(0, 0, 56)}${T(0, 76, 20, n, `text-anchor="middle" class="plain"`)}</g>`).join("")}</g></g></g>` +
          words.map(([w], i) => T(1040, 380 + i * 152, 128, w, `style="letter-spacing:-.05em;fill:${now === i ? C.ink : "#3a4656"}"`)).join(""),
        front: (off > 0 ? `<g transform="translate(${PHONE} -60)"><rect x="350" y="122" width="430" height="859" rx="42" fill="#030406" opacity="${off}"/><g opacity="${out(t, 9.2, 9.7)}">${glass(374, 440, 382, 136, 28, "#141b26")}${mark(422, 488, 40)}${T(456, 498, 26, "shaheen.mp4")}${T(728, 498, 26, `${Math.round(p * 100)}%`, `text-anchor="end" style="fill:${C.ink2}"`)}${bar(402, 536, 326, 8, p)}</g></g>` : "") + cursor(t),
      };
    },
  },
  {
    name: "Raat ki queue",
    length: 11,
    captions: [[0.6, 4.6, "Raat ki <b>queue</b> lagayein, aur aap so jayein.", "Set the night queue and go to sleep."], [5.2, 10.6, "Kaam khatam? <b>Computer khud band ho jata hai.</b>", "All done? The computer switches itself off."]],
    sounds: [[0.1, "night"], [8, "off"]],
    draw(t) {
      const k = clamp((t - 0.8) / 7), minutes = 23 * 60 + Math.floor((372 * k) / 6) * 6;
      const clock = `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      const files = [["Drama, 8 qistein", 0, 0.45], ["Ubuntu.iso", 0.4, 0.75], ["Gaane, 40 files", 0.7, 1]];
      const dead = seg(t, 8, 8.5);
      return {
        back: enter(t, -0.2, [...clock].map((c, i) => T([272, 420, 512, 604, 752][i], 520, 256, c, `text-anchor="middle"`)).join("") + bar(208, 600, 608, 8, k) + T(208, 664, 28, "23:00", `class="plain" style="fill:${C.ink3}"`) + T(816, 664, 28, "05:12", `class="plain" text-anchor="end" style="fill:${C.ink3}"`)) +
          enter(t, 0.1, `<g opacity="${1 - dead}">${glass(960, 200, 760, 560)}${T(1024, 296, 40, "Raat ki queue")}${files.map(([n, a, b], i) => { const p = clamp((k - a) / (b - a)), y = 392 + i * 120; return `${T(1024, y, 32, n)}${T(1656, y, 32, p >= 1 ? "Mukammal" : `${Math.round(p * 100)}%`, `text-anchor="end" style="fill:${p >= 1 ? C.sky : C.ink2}"`)}${bar(1024, y + 28, 632, 8, p)}`; }).join("")}</g>`) +
          (dead ? `<g opacity="${dead}">${glass(960, 200, 760, 560, 40, "#030406")}<path d="M1340 416v52M1306 432a52 52 0 1 0 68 0" fill="none" stroke="${C.blue}" stroke-width="8" stroke-linecap="round"/>${T(1340, 616, 36, "Computer band", `text-anchor="middle" style="fill:${C.ink2}"`)}</g>` : ""),
        front: "",
      };
    },
  },
  {
    name: "Bijli gayi? Koi masla nahin",
    length: 9.5,
    captions: [[0.3, 2.5, "Aur jab <b>bijli phir jaye?</b>", "And when the power goes out again?"], [3.0, 5.2, "Baaz ko <b>yaad rehta hai.</b>", "Baaz remembers."], [5.6, 9.2, "Wahin se shuru, <b>jahan ruka tha.</b>", "It carries on exactly where it stopped."]],
    sounds: [[0, "whoosh"], [2.6, "off"], [5.3, "on"], [5.5, "whoosh"], [8, "done"]],
    draw(t) {
      const dark = between(t, 2.6, 5.3) ? 1 : t >= 5.3 ? 1 - out(t, 5.3, 5.7) : 0;
      const p = t < 2.6 ? 0.04 + 0.57 * out(t, 0, 2.6) : 0.61 + 0.39 * seg(t, 5.4, 8);
      return {
        back: enter(t, -0.3, glass(160, 200, 1600, 600) + T(240, 312, 40, "shaadi-ki-video.mp4") + T(232, 544, 208, `${Math.round(p * 100)}%`, `style="letter-spacing:-.055em"`) +
          T(240, 624, 36, p >= 1 ? "Mukammal" : "42 MB/s", `style="fill:${p >= 1 ? C.sky : C.ink2}"`) + bar(240, 696, 800, 16, p)) + wing(1140, 236, 1.32, p >= 1 ? flight(1) : PACE.map((q, i) => clamp(p + (q - 1.2) * 0.4 * (1 - p)))),
        front: dark ? all("#000", 0.94 * dark) + `<g opacity="${dark}">${bar(240, 696, 800, 16, 0.61)}${between(t, 3.2, 5.3) ? T(240, 624, 48, "61% yaad hai") : ""}</g>` : "",
      };
    },
  },
  {
    name: "Free, hamesha ke liye",
    length: 8,
    captions: [[1.2, 7.7, "Abhi download karein. <b>Baaz intezar mein hai.</b>", "Download it now. Baaz is waiting."]],
    sounds: [[0, "tada"], [1.2, "pop"], [1.5, "pop"], [1.8, "pop"], [2.1, "pop"]],
    draw(t) {
      return {
        back: enter(t, 0, mark(272, 288, 128) + T(208, 536, 176, "Free.", `style="letter-spacing:-.055em"`) + T(216, 640, 72, "Hamesha ke liye.", `style="letter-spacing:-.035em;fill:${C.ink2}"`)) +
          [["Windows", 208, 184], ["Mac", 408, 120], ["Linux", 544, 136], ["Android", 696, 176]].map(([n, x, w], i) => enter(t, 1.2 + i * 0.3, rect(x, 704, w, 64, 20, C.control, `stroke="${C.line}" stroke-width="1.5"`) + T(x + w / 2, 746, 30, n, `text-anchor="middle"`), 0.4)).join("") +
          wing(1040, 128, 1.8, flight(1), out(t, 0, 1.2)),
        front: "",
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
  async enter(i) {
    scene = SCENES[i];
    holder.replaceChildren();
    Object.assign(mouse, { x: 1700, y: 1200, to: null, press: -9, shown: false, finger: !!scene.finger });
    next = 0;
    last = 0;
    await document.fonts.load("600 20px Mona");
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
