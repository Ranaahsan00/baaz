import clsx from "clsx";
import { AppWindow, File, FileArchive, FileText, Image, Music, Video } from "lucide-react";
import { useState } from "react";
import type { Download } from "../lib/types";
import { clock } from "../lib/format";

const ICONS: Record<string, typeof File> = {
  video: Video, music: Music, documents: FileText, programs: AppWindow, compressed: FileArchive, images: Image,
};
export const categoryIcon = (id: string) => ICONS[id] ?? File;

export function FileIcon({ d, size = 44 }: { d: Pick<Download, "category" | "media" | "name">; size?: number }) {
  const [broken, setBroken] = useState(false);
  const Icon = categoryIcon(d.category);
  const picture = d.media?.thumbnail;
  if (picture && !broken) {
    return (
      <span className="relative block shrink-0 overflow-hidden rounded-[10px] bg-track" style={{ width: size * 1.45, height: size }}>
        <img src={picture} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-full object-cover" />
        {!!d.media?.duration && <span className="nums absolute right-1 bottom-1 rounded bg-night/85 px-1 text-[10px] leading-4 font-semibold text-night-ink">{clock(d.media.duration)}</span>}
      </span>
    );
  }
  return (
    <span className={clsx("grid shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent-ink")} style={{ width: size, height: size }}>
      <Icon size={size * 0.48} strokeWidth={1.9} />
    </span>
  );
}
