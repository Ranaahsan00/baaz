"use client";

import { useMotionValueEvent, useReducedMotionConfig, useSpring, useTransform } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { FEATHERS, filled, outline, PACE, PARTS } from "./feathers";
import { Art, Title, useNear, usePass } from "./motion";

const STEPS = [
  { name: "First it cuts.", text: "Baaz asks the server how large the file is and cuts it into parts. Here there are sixteen; you can have up to thirty-two." },
  { name: "Then all parts fly at once.", text: "Every part gets a connection of its own. One that is done early does not rest: it takes over half of the part that has the most left." },
  { name: "And then it joins.", text: "The parts close up into one file, down to the last byte. If the power goes out on the way, Baaz continues where each part stopped." },
];

// ------------------------------------------------------- a file that becomes a wing

/** The file: a block of sixteen slices in the middle of the wing's picture. */
const BLOCK = { x: 82, y: 153, w: 268, h: 15.4 };

/** Every point of every feather, and where it lies while the feather is still a slice. */
const SHAPES = FEATHERS.flight.map((f, i) => outline(f.l, f.w, f.root).map(([x, y], k) => {
  const along = ((x - f.root) / (f.l - f.root)) * BLOCK.w, top = k < 13;
  const corner = (i === 0 && top) || (i === PARTS - 1 && !top) ? Math.max(0, 13 - Math.min(along, BLOCK.w - along)) : 0;
  return { x, y, sx: along, sy: top ? corner - BLOCK.h / 2 : BLOCK.h / 2 - corner };
}));

interface Piece { feather: number; from: number; to: number; starts: number; ends: number }

/** What the engine really does: a connection that is done halves the largest piece that is left. */
const PIECES: Piece[] = (() => {
  const all = PACE.map((speed, feather) => ({ feather, from: 0, to: 1, starts: 0, speed }));
  const busy = [...all];
  const ends = (p: (typeof all)[number]) => p.starts + (p.to - p.from) / p.speed;
  while (busy.length) {
    const next = busy.reduce((a, b) => (ends(b) < ends(a) ? b : a));
    const now = ends(next);
    busy.splice(busy.indexOf(next), 1);
    const left = (p: (typeof all)[number]) => (ends(p) - now) * p.speed;
    const most = busy.reduce<(typeof all)[number] | undefined>((a, b) => (!a || left(b) > left(a) ? b : a), undefined);
    if (!most || left(most) < 0.14) continue;
    const half = { feather: most.feather, from: most.to - left(most) / 2, to: most.to, starts: now, speed: next.speed };
    most.to = half.from;
    all.push(half);
    busy.push(half);
  }
  const last = Math.max(...all.map(ends));
  return all.map((p) => ({ feather: p.feather, from: p.from, to: p.to, starts: p.starts / last, ends: ends(p) / last }));
})();

/** Whether a sign this large, in the middle of the file, reaches slice i. */
const reaches = (i: number, r: number) => Math.abs(i - 7.5) * BLOCK.h < r + BLOCK.h / 2;
const middle = (i: number) => `translate(${BLOCK.w / 2} ${((7.5 - i) * BLOCK.h).toFixed(1)})`;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** 0 before a, 1 after b, smooth in between. */
const seg = (p: number, a: number, b: number) => { const k = clamp((p - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** How the picture stands at one moment of the story, 0 to 1. */
function moment(p: number) {
  const open = seg(p, 0.05, 0.15) - seg(p, 0.86, 0.94);
  const at = clamp((p - 0.38) / 0.36);
  return {
    slices: FEATHERS.flight.map((f, i) => {
      const k = seg(p, 0.17 + i * 0.006, 0.34 + i * 0.006) - seg(p, 0.76 + (15 - i) * 0.003, 0.87 + (15 - i) * 0.003);
      const x = mix(BLOCK.x + (i % 2 ? 9 : -9) * open, f.x, k), y = mix(BLOCK.y + (i - 7.5) * (BLOCK.h + 5.5 * open), f.y, k);
      return {
        at: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(f.turn * k).toFixed(1)})`,
        d: `M${SHAPES[i]!.map((s) => `${mix(s.sx, s.x, k).toFixed(1)} ${mix(s.sy, s.y, k).toFixed(1)}`).join("L")}Z`,
      };
    }),
    clips: PIECES.map((q) => {
      const part = mix(q.from, q.to, clamp((at - q.starts) / (q.ends - q.starts)));
      if (at <= q.starts) return "inset(0 100% 0 0)";
      return q.from ? filled(part, q.feather).replace("-5%)", `${left(q)}%)`) : filled(part, q.feather);
    }),
    small: seg(p, 0.3, 0.4) - seg(p, 0.74, 0.8),
    before: 1 - seg(p, 0.15, 0.21),
    after: seg(p, 0.9, 0.95),
    pop: 1 + 0.07 * Math.sin(Math.PI * clamp((p - 0.9) / 0.08)),
    got: PIECES.reduce((s, q) => s + (q.to - q.from) * clamp((at - q.starts) / (q.ends - q.starts)), 0) / PARTS,
    busy: PIECES.filter((q) => at > q.starts && at < q.ends).length,
  };
}
const left = (q: Piece) => { const inset = filled(q.from, q.feather).split(" ")[1]!; return (100 - parseFloat(inset)).toFixed(2); };

const caption = (p: number, s: ReturnType<typeof moment>) =>
  p < 0.06 ? ["family-film.mp4", "2.0 GB"] : p < 0.38 ? ["16 parts", "125 MB each"] : s.got < 1 ? [`${s.busy} parts on their way`, `${Math.floor(s.got * 100)}%`] : p < 0.9 ? ["All parts are here", "100%"] : ["family-film.mp4", "Joined and checked"];

const scaled = (f: (typeof FEATHERS.coverts)[number], k: number) => `${f.at} rotate(${((1 - k) * (30 - f.turn)).toFixed(1)}) scale(${Math.max(0.001, k).toFixed(3)})`;

/** How Baaz works, told by the scrollbar: one file, sixteen parts, one wing, one file. */
export function Story({ id }: { id: string }) {
  const box = useRef<HTMLDivElement>(null);
  const art = useRef<SVGSVGElement>(null);
  const words = useRef<HTMLParagraphElement>(null);
  const calm = useReducedMotionConfig(), near = useNear();
  const [step, setStep] = useState(0);
  const p = useSpring(usePass(box, "start start", "end end"), { stiffness: 260, damping: 40, restDelta: 0.0005 });
  const line = useTransform(p, [0.02, 0.95], [0, 1]);
  const first = moment(0.6);

  const draw = (v: number) => {
    const svg = art.current;
    if (!svg) return;
    const s = moment(v);
    const all = (name: string) => svg.querySelectorAll<SVGElement>(`[data-s=${name}]`);
    all("slice").forEach((g, i) => g.setAttribute("transform", s.slices[i]!.at));
    all("shape").forEach((path, i) => path.setAttribute("d", s.slices[i]!.d));
    all("piece").forEach((path) => { const n = +path.dataset.n!; path.setAttribute("d", s.slices[PIECES[n]!.feather]!.d); path.style.clipPath = s.clips[n]!; });
    all("small").forEach((path, i) => path.setAttribute("transform", scaled(i < 11 ? FEATHERS.coverts[i]! : FEATHERS.shoulder[i - 11]!, clamp(s.small * 1.5 - (i % 11) * 0.045))));
    all("cover").forEach((g) => { g.style.opacity = String(s.before); });
    all("seal").forEach((g) => { g.style.opacity = String(s.after); });
    svg.querySelector("[data-s=all]")!.setAttribute("transform", `translate(216 153) scale(${s.pop.toFixed(3)}) translate(-216 -153)`);
    const [a, b] = caption(v, s);
    const [one, two] = words.current!.children as unknown as HTMLElement[];
    one!.textContent = a!; two!.textContent = b!;
  };
  useMotionValueEvent(p, "change", (v) => {
    if (calm) return;
    draw(v);
    setStep(v < 0.24 ? 0 : v < 0.76 ? 1 : 2);
  });
  useEffect(() => { if (near && !calm) draw(p.get()); }, [near, calm, p]);

  const [firstOne, firstTwo] = caption(0.6, first);
  return (
    <div ref={box} className="relative motion-safe:h-[280svh] noscript:h-auto!">
      <div className="flex items-center motion-safe:sticky motion-safe:top-0 motion-safe:h-svh motion-safe:min-h-[600px] motion-reduce:py-24 noscript:static! noscript:h-auto! noscript:py-24">
        <div className="wrap grid grid-cols-[minmax(0,1fr)] items-center gap-x-16 gap-y-8 pt-16 lg:grid-cols-[1fr_1.12fr]">
          <div className="max-lg:order-1">
            <Title id={id} text="Sixteen parts arrive sooner than one file." className="head max-lg:hidden" />
            <ol className="relative mt-12 grid gap-8 max-lg:mt-0 lg:pl-8 short:lg:mt-6 short:lg:gap-4">
              <span aria-hidden="true" className="absolute inset-y-1 left-0 w-0.5 overflow-hidden rounded-full bg-track max-lg:hidden motion-reduce:hidden"><m.span className="block size-full origin-top bg-blue" style={{ scaleY: line }} /></span>
              {STEPS.map((s, i) => (
                <li key={s.name} className={`noscript:row-auto! noscript:translate-y-0! noscript:opacity-100! transition-[opacity,transform] duration-500 ease-wing motion-safe:max-lg:col-start-1 motion-safe:max-lg:row-start-1 ${step === i ? "" : `motion-safe:max-lg:opacity-0 motion-safe:lg:opacity-50 ${i < step ? "motion-safe:max-lg:-translate-y-5" : "motion-safe:max-lg:translate-y-5"}`}`}>
                  <h3 className="sub">{s.name}</h3>
                  <p className="mt-2 max-w-[46ch] text-ink-2">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
          <div aria-hidden="true">
            <p className="head mb-4 lg:hidden">Sixteen parts arrive sooner than one file.</p>
            <div className="aspect-[412/420] max-h-[min(64svh,620px)] w-full max-lg:max-h-[38svh] short:max-lg:max-h-[29svh] max-[299px]:max-h-[24svh]!"><Art><svg ref={art} viewBox="10 -56 412 420" className="block size-full overflow-visible" stroke="#3d4c61" strokeWidth={1} strokeLinejoin="round">
              <defs>
                <linearGradient id="sky"><stop offset=".1" stopColor="#1d4f96" /><stop offset=".6" stopColor="#4a97f2" /><stop offset="1" stopColor="#8cc6ff" /></linearGradient>
                <linearGradient id="silver"><stop stopColor="#f4f7fb" /><stop offset="1" stopColor="#7f93ad" /></linearGradient>
                <clipPath id="slice"><rect x={0} y={-BLOCK.h / 2} width={BLOCK.w} height={BLOCK.h} /></clipPath>
              </defs>
              <g data-s="all">
                {first.slices.map((s, i) => (
                  <g key={i} data-s="slice" transform={s.at}>
                    <path data-s="shape" d={s.d} fill="#141c28" />
                    {PIECES.map((q, n) => q.feather === i && <path key={n} data-s="piece" data-n={n} d={s.d} fill={q.from ? "#a6d0ff" : "url(#sky)"} style={{ clipPath: first.clips[n] }} />)}
                    {reaches(i, 48) && <g data-s="cover" clipPath="url(#slice)" style={{ opacity: first.before }}><g transform={middle(i)} stroke="none"><circle r={48} fill="#f4f7fb" /><path d="M-14 -22v44l38 -22z" fill="#0b111a" /></g></g>}
                    {reaches(i, 38) && <g data-s="seal" clipPath="url(#slice)" style={{ opacity: first.after }}><path transform={middle(i)} d="M-36 2l26 27 48 -56" fill="none" stroke="#0b111a" strokeWidth={14} strokeLinecap="round" /></g>}
                  </g>
                ))}
                {[...FEATHERS.coverts, ...FEATHERS.shoulder].map((f, i) => <path key={i} data-s="small" transform={scaled(f, 1)} d={f.d} fill="url(#silver)" />)}
              </g>
            </svg></Art></div>
            <p ref={words} className="nums mx-auto control mt-6 flex w-fit items-center gap-3 rounded-full px-6 py-2 text-[15px] font-semibold whitespace-nowrap max-[359px]:gap-2 max-[359px]:px-4 max-[359px]:text-[13.5px] max-[299px]:gap-1.5 max-[299px]:px-2.5 max-[299px]:text-[12px]"><span>{firstOne}</span><span className="text-blue-ink">{firstTwo}</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}
