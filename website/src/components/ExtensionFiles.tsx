import { ArrowDownToLine } from "lucide-react";
import { EXTENSIONS, offers, type Published } from "@/lib/site";
import { Arrive } from "./motion";

export const ExtensionFiles = ({ release }: { release: Published }) => (
  <Arrive className="grid gap-4 sm:grid-cols-2 lg:gap-6">
    {offers(EXTENSIONS, release).map((o) => (
      <a key={o.file} href={o.href} className="glass group flex items-center gap-4 rounded-3xl p-6 transition-colors hover:border-line-2">
        <span className="control grid size-12 shrink-0 place-items-center rounded-xl transition-colors group-hover:text-blue"><ArrowDownToLine size={20} /></span>
        <span>
          <span className="block text-[18px] leading-6 font-semibold">{o.label}</span>
          <span className="block text-[15px] leading-6 text-ink-2">{o.note}{o.size && <span className="nums">, {o.size}</span>}</span>
        </span>
      </a>
    ))}
  </Arrive>
);
