// The falcon's wing of the logo, the app and the website: sixteen feathers, each a slice of a file.
const curve = (l, w, r) => `M${r} ${-w * 0.2}C${l * 0.26} ${-w * 0.6} ${l * 0.72} ${-w * 0.62} ${l} ${w * 0.04}C${l * 0.9} ${w * 0.4} ${l * 0.72} ${w * 0.5} ${l * 0.5} ${w * 0.48}C${l * 0.3} ${w * 0.46} ${l * 0.12} ${w * 0.36} ${r} ${w * 0.2}Z`;
const fan = (n, long, short, wide, root) => Array.from({ length: n }, (_, i) => {
  const s = i / (n - 1), l = long - (long - short) * s ** 0.85, w = wide * (1 - 0.24 * s);
  return { x: 96 - 40 * s - 16 * Math.sin(s * Math.PI), y: 96 + 138 * s, turn: -23 + 84 * s ** 1.15, l, w, d: curve(l, w, root) };
});
const FLIGHT = fan(16, 322, 128, 37, 16), DOWN = [...fan(11, 128, 62, 33, 9), ...fan(8, 62, 34, 32, 0)];
const UNDER = FLIGHT.map((f, i) => (0.9 * (128 - 66 * (i / 15) ** 0.85)) / f.l);

/** fill: how much of each of the sixteen parts is there. open: 0 folded, 1 spread. */
export function wing(x, y, s, fill, open = 1) {
  const at = (f) => `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${(f.turn + (1 - open) * (60 - f.turn) * 0.7).toFixed(2)})`;
  return `<g opacity="${Math.min(1, open * 2)}" transform="translate(${x} ${y}) scale(${s}) translate(-26 46)" stroke="#3d4c61" stroke-width="1" stroke-linejoin="round">
    <defs><linearGradient id="sky"><stop offset=".25" stop-color="#1d4f96"/><stop offset=".7" stop-color="#4a97f2"/><stop offset="1" stop-color="#8cc6ff"/></linearGradient><linearGradient id="down"><stop stop-color="#f4f7fb"/><stop offset="1" stop-color="#7f93ad"/></linearGradient></defs>
    ${FLIGHT.map((f, i) => { const p = fill[i] ? UNDER[i] + (1 - UNDER[i]) * fill[i] : 0; return `<g transform="${at(f)}"><path d="${f.d}" fill="#141c28"/>${p ? `<clipPath id="f${i}"><rect x="-10" y="-40" width="${(10 + f.l * p).toFixed(1)}" height="80"/></clipPath><path clip-path="url(#f${i})" d="${f.d}" fill="url(#sky)"/>` : ""}</g>`; }).join("")}
    ${DOWN.map((f) => `<path transform="${at(f)}" d="${f.d}" fill="url(#down)"/>`).join("")}</g>`;
}
