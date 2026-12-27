import { ArrowDownToLine } from "lucide-react";
import { EXTENSIONS, offers, type Published } from "@/lib/site";
import { Flock, Item } from "./motion";

export function ExtensionFiles({ release }: { release: Published }) {
  return (
    <Flock className="grid gap-4 sm:grid-cols-2">
      {offers(EXTENSIONS, release).map((o) => (
        <Item key={o.file} className="grid">
          <a href={o.href} className="group relative isolate flex items-center gap-5 overflow-hidden rounded-[24px] bg-sheet p-6">
            <span aria-hidden="true" className="absolute inset-0 -z-10 origin-left scale-x-0 bg-amber transition-transform duration-500 ease-wing group-hover:scale-x-100 group-focus-visible:scale-x-100" />
            <span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-ink text-amber transition-transform duration-500 ease-wing group-hover:-rotate-6 group-hover:scale-110"><ArrowDownToLine size={23} /></span>
            <span>
              <span className="block text-[1.15rem] leading-snug font-bold">{o.label}</span>
              <span className="text-[15px] text-ink-2 transition-colors duration-300 group-hover:text-ink">{o.note}{o.size && <span className="nums">, {o.size}</span>}</span>
            </span>
          </a>
        </Item>
      ))}
    </Flock>
  );
}
