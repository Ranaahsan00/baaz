"use client";

import { Plus } from "lucide-react";
import { engine, Flock, Item } from "./motion";

const quick = { duration: 0.38, ease: [0.2, 0.9, 0.25, 1] } as const;

async function shut(d: HTMLDetailsElement) {
  const { animate } = await engine();
  const body = d.lastElementChild as HTMLElement;
  d.dataset.closing = "";
  await animate(body, { height: 0, opacity: 0 }, { ...quick, duration: 0.24 });
  d.open = false;
  delete d.dataset.closing;
  body.removeAttribute("style");
}

/** Plain <details>, which open without JavaScript too; with it they unfold, and one closes as the next opens. */
export function Questions({ list, open, as: Head = "h3" }: { list: { q: string; a: string }[]; open?: boolean; as?: "h2" | "h3" }) {
  const toggle = async (e: React.MouseEvent<HTMLElement>) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();
    const d = e.currentTarget.parentElement as HTMLDetailsElement;
    if (d.dataset.closing !== undefined) return;
    if (d.open) return void shut(d);
    d.closest("[data-questions]")!.querySelectorAll<HTMLDetailsElement>("details[open]:not([data-closing])").forEach((x) => void shut(x));
    d.open = true;
    const body = d.lastElementChild as HTMLElement, full = body.offsetHeight;
    body.style.height = "0px";
    const { animate } = await engine();
    await animate(body, { height: [0, full], opacity: [0, 1] }, quick);
    if (d.dataset.closing === undefined) body.removeAttribute("style");
  };
  return (
    <div data-questions className="border-b border-line">
      <Flock gap={0.05} amount={0.05}>
        {list.map(({ q, a }, i) => (
          <Item key={q}>
            <details open={open && i === 0} className="group border-t border-line">
              <summary onClick={(e) => void toggle(e)} className="flex min-h-16 items-center gap-4 py-4 text-[clamp(1.05rem,1.5vw,1.25rem)] font-semibold transition-colors hover:text-ember">
                <Head className="flex-1 font-sans">{q}</Head>
                <Plus size={22} className="shrink-0 text-ember transition-transform duration-300 ease-wing group-open:rotate-[135deg] group-hover:scale-125 group-data-closing:rotate-0" />
              </summary>
              <div className="overflow-hidden"><p className="max-w-[68ch] pb-6 text-ink-2">{a}</p></div>
            </details>
          </Item>
        ))}
      </Flock>
    </div>
  );
}
