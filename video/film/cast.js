// The two actors of the how-to video, drawn as SVG text for any pose.

export const C = {
  ink: "#171b26", night: "#121723", night2: "#1c2334", night3: "#2b3449", moon: "#f3efe6", moon2: "#aeb5c6", paper: "#f5f2ea", sand: "#ebe5d8",
  amber: "#ffb020", amber2: "#ffc861", ember: "#8a4b00", slate: "#465778", slate2: "#33415e", cream: "#fbefd6", red: "#e4572e", good: "#18794e",
};

const feather = (l, w, root = 0) =>
  `M${root} ${-w * 0.2}C${l * 0.26} ${-w * 0.6} ${l * 0.72} ${-w * 0.62} ${l} ${w * 0.04}` +
  `C${l * 0.9} ${w * 0.4} ${l * 0.72} ${w * 0.5} ${l * 0.5} ${w * 0.48}C${l * 0.3} ${w * 0.46} ${l * 0.12} ${w * 0.36} ${root} ${w * 0.2}Z`;

/** A lid that slides over a round eye. */
function eyelid(cx, cy, r, lid) {
  if (lid <= 0.02) return "";
  const y = cy - r + 2 * r * Math.min(lid, 0.999);
  const w = Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
  const top = lid > 0.95 ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.slate}"/><path d="M${cx - 24} ${cy + 6}q24 17 48 0" fill="none"/>`
    : `<path d="M${(cx - w).toFixed(1)} ${y.toFixed(1)}A${r} ${r} 0 ${lid > 0.5 ? 1 : 0} 1 ${(cx + w).toFixed(1)} ${y.toFixed(1)}Z" fill="${C.slate}"/>`;
  return top;
}

/** raise: 0 hangs down, 90 points sideways, 170 up. spread: 0 folded, 1 open. */
function wing(side, { raise = 6, spread = 0 }) {
  const long = Array.from({ length: 7 }, (_, i) => {
    const a = 90 - raise + (i - 3) * (3.2 + 11.5 * spread);
    return `<path transform="rotate(${a.toFixed(1)})" d="${feather(172 - i * 9 + 40 * spread, 36 + 6 * spread)}" fill="${i % 2 ? "#ffaa14" : "#ffb934"}"/>`;
  });
  const short = Array.from({ length: 5 }, (_, i) => {
    const a = 90 - raise + (i - 2) * (5 + 13 * spread);
    return `<path transform="rotate(${a.toFixed(1)})" d="${feather(92 - i * 3 + 12 * spread, 38)}" fill="${i % 2 ? "#ffcb67" : "#ffd88c"}"/>`;
  });
  return `<g transform="translate(${200 + side * 84} 236) scale(${side} 1)">${long.join("")}${short.join("")}<circle r="19" fill="#ffe2ab"/></g>`;
}

/**
 * The falcon, about 400 × 480. look: where the eyes go, -1…1. lid: 0 open, 1
 * shut. brow: -1 worried, 1 determined. mouth: 0…1. goggles: 0 on the
 * forehead, 1 over the eyes. front: wings before the body.
 */
export function falcon({
  x = 0, y = 0, scale = 1, turn = 0, tilt = 0, look = [0, 0], lid = 0, brow = 0.2, mouth = 0, left = {}, right = {}, goggles = 0, cap = false, wind = 0, squash = 0, front = "", hold = "",
} = {}) {
  const eye = (cx) => `
    <circle cx="${cx}" cy="120" r="31" fill="${C.amber}"/>
    <circle cx="${cx + look[0] * 6}" cy="${120 + look[1] * 6}" r="22" fill="${C.ink}"/>
    <circle cx="${cx + look[0] * 8 + 8}" cy="${111 + look[1] * 7}" r="7.5" fill="#fff"/>
    <circle cx="${cx + look[0] * 8 - 7}" cy="${130 + look[1] * 7}" r="3.4" fill="#fff" opacity=".8"/>
    ${eyelid(cx, 120, 32, lid)}`;
  const glass = (cx) => `
    <circle cx="${cx}" cy="0" r="33" fill="#c9ecff" fill-opacity="${goggles > 0.5 ? 0.42 : 0.95}" stroke="${C.ink}" stroke-width="4"/>
    <circle cx="${cx}" cy="0" r="33" fill="none" stroke="#9c6a1c" stroke-width="7"/><circle cx="${cx}" cy="0" r="37" fill="none" stroke="${C.ink}" stroke-width="3.5"/>
    <path d="M${cx - 17} -10q7 -13 21 -13" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/>`;
  const flag = Math.sin(wind) * 12;
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${(scale * (1 + squash * 0.12)).toFixed(4)} ${(scale * (1 - squash * 0.12)).toFixed(4)}) translate(-200 -440)" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M168 398l-26 74 34-16 24 24 24-24 34 16-26-74z" fill="${C.slate2}"/>
    <g fill="${C.amber}"><path d="M150 424c-4 14-22 16-28 24 12-2 14 4 24 2 6 6 14 6 18-2 10 2 12-4 22-4-8-8-14-8-16-20z"/><path d="M250 424c4 14 22 16 28 24-12-2-14 4-24 2-6 6-14 6-18-2-10 2-12-4-22-4 8-8 14-8 16-20z"/></g>
    ${front.includes("l") ? "" : wing(-1, left)}${front.includes("r") ? "" : wing(1, right)}
    <path d="M200 176c74 0 104 76 104 146 0 74-46 112-104 112S96 396 96 322c0-70 30-146 104-146z" fill="${C.slate}"/>
    <path d="M200 214c48 0 72 54 72 112 0 60-32 92-72 92s-72-32-72-92c0-58 24-112 72-112z" fill="${C.cream}" stroke="none"/>
    <g fill="none" stroke="${C.slate2}" stroke-width="5.5"><path d="M166 296l10 9 10-9M214 296l10 9 10-9M190 322l10 9 10-9M150 332l10 9 10-9M230 332l10 9 10-9M170 356l10 9 10-9M210 356l10 9 10-9M190 384l10 9 10-9"/></g>
    <g transform="rotate(${tilt} 200 200)">
      <path d="M118 214q82 44 164 0l-4 -30H122z" fill="${C.red}"/>
      <path d="M268 206c30 2 ${46 + flag * 0.6} ${10 + flag} 78 ${4 + flag * 1.6}l-6 26c-30 6-60 0-82-10z" fill="${C.red}"/>
      <path d="M200 26c62 0 104 44 104 98 0 58-44 92-104 92S96 182 96 124c0-54 42-98 104-98z" fill="${C.slate}"/>
      <path d="M200 120c10-22 42-34 66-22 26 14 24 62 0 84-18 18-44 26-66 26s-48-8-66-26c-24-22-26-70 0-84 24-12 56 0 66 22z" fill="${C.cream}" stroke="none"/>
      <path d="M146 138c-18 18-20 44-8 60 18-6 30-24 32-46zM254 138c18 18 20 44 8 60-18-6-30-24-32-46z" fill="${C.slate2}" stroke="none"/>
      ${eye(154)}${eye(246)}
      <path d="M112 ${96 - brow * 4}q40 -26 78 ${(8 + brow * 12).toFixed(1)}l-3 -20q-36 -26 -70 -2z" fill="${C.slate2}" stroke="none"/>
      <path d="M288 ${96 - brow * 4}q-40 -26 -78 ${(8 + brow * 12).toFixed(1)}l3 -20q36 -26 70 -2z" fill="${C.slate2}" stroke="none"/>
      <path d="M182 ${156 + mouth * 4}q18 14 36 0l-5 ${(16 + mouth * 20).toFixed(1)}q-13 ${(9 + mouth * 9).toFixed(1)} -26 0z" fill="${mouth > 0.12 ? "#7c1f1f" : "#d97a06"}"/>
      ${mouth > 0.12 ? `<path d="M187 ${(174 + mouth * 20).toFixed(1)}q13 ${(9 + mouth * 9).toFixed(1)} 26 0l-1 -7q-12 -7 -24 0z" fill="#d97a06"/>` : ""}
      <path d="M176 142c2-18 46-18 48 0 2 16-8 28-19 44-2 5-8 5-10 0-11-16-21-28-19-44z" fill="${C.amber}"/>
      <path d="M190 172c5 4 15 4 20 0l-5 14c-2 5-8 5-10 0z" fill="${C.ink}" stroke="none"/>
      <path d="M187 144h.1M213 144h.1" stroke-width="7"/>
      ${cap ? "" : `<g transform="translate(200 ${(48 + goggles * 72).toFixed(1)}) scale(${(0.86 + goggles * 0.24).toFixed(3)})">
        <path d="M-112 -9Q0 -34 112 -9l0 18Q0 -14 -112 9z" fill="#6b4a1d"/>${glass(-41)}${glass(41)}</g>`}
      ${cap ? `<path d="M104 92C112 22 180 -6 236 6c44 10 88 54 104 112l-26 6C300 92 282 74 268 70l24 22C230 74 164 74 104 92z" fill="#4a6fb5"/>
        <path d="M100 96q100 -44 196 -2l-4 -24Q200 28 106 72z" fill="#fff"/><circle cx="330" cy="126" r="17" fill="#fff"/>` : ""}
    </g>
    ${hold}
    ${front.includes("l") ? wing(-1, left) : ""}${front.includes("r") ? wing(1, right) : ""}
  </g>`;
}

/** The tortoise that is every ordinary download. walk: any growing number. */
export function tortoise({ x = 0, y = 0, scale = 1, flip = 1, walk = 0, lid = 0.45, look = 0, load = "", turn = 0, mouth = 0, stretch = 0 } = {}) {
  const leg = (lx, p) => `<path transform="translate(${lx} 168) rotate(${(Math.sin(walk + p) * 17).toFixed(1)})" d="M-17 -10h34l3 44q-19 9 -40 0z" fill="#9db384"/>`;
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale * flip} ${scale}) translate(-190 -205)" stroke="${C.ink}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M66 152q-34 4 -44 20 24 8 52 -2z" fill="#9db384"/>
    ${leg(120, 0)}${leg(256, Math.PI)}
    <g transform="translate(${(stretch * 26).toFixed(1)} ${(Math.sin(walk * 2) * 2 - stretch * 8).toFixed(1)})">
      <path d="M262 142c30 6 40-20 46-44 8-34 66-38 76 2 8 36-20 60-50 62-24 2-44 14-70 10z" fill="#b3c79a"/>
      <circle cx="350" cy="98" r="15" fill="#fff"/><circle cx="${354 + look * 5}" cy="99" r="8" fill="${C.ink}"/>
      <path d="M333 81h34v${(lid * 32).toFixed(1)}h-34z" fill="#b3c79a" stroke="none"/><path d="M334 ${(82 + lid * 30).toFixed(1)}h32" fill="none"/>
      <path d="M356 ${132}q16 ${(-4 + mouth * 14).toFixed(1)} 26 -8" fill="none"/>
    </g>
    <path d="M44 160C40 74 112 30 176 30s136 44 132 130q-132 30 -264 0z" fill="#8a7a5c"/>
    <path d="M176 30c-18 24-24 44-24 60l48 0c0-16-6-36-24-60zM152 90l-34 26 14 50M200 90l34 26-14 50M152 90h48M118 116L62 108M234 116l56-8" fill="none"/>
    <path d="M44 160q132 30 264 0l4 18q-136 30 -272 0z" fill="#6f6146"/>
    ${leg(94, Math.PI)}${leg(230, 0)}
    ${load}
  </g>`;
}
