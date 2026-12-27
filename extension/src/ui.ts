type Child = Node | string | null | undefined | false | Child[];
type Props = Record<string, unknown>;

/** Builds an element: `h("button", { class: "x", onclick }, "Text")`. */
export function h(tag: string, props: Props = {}, ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  add(el, children);
  return el;
}

function add(el: Element, children: Child[]) {
  for (const c of children) {
    if (Array.isArray(c)) add(el, c);
    else if (c || c === "") el.append(c as Node | string);
  }
}

export function show(el: Element, ...children: Child[]) {
  el.replaceChildren();
  add(el, children);
}

const PATHS = {
  download: "M12 3v12M7 11l5 5 5-5M5 20h14",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 13l4.5 4.5L19 7.5",
  video: "M3 6h12v12H3zM15 10.5l6-3.5v10l-6-3.5",
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  links: "M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1",
  open: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
} as const;

export function icon(name: keyof typeof PATHS, size = 18): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) svg.setAttribute(k, String(v));
  const p = document.createElementNS(ns, "path");
  p.setAttribute("d", PATHS[name]);
  svg.append(p);
  return svg;
}

export const ask = <T>(message: import("./types").Ask): Promise<T> => chrome.runtime.sendMessage(message);
