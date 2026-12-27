import clsx from "clsx";
import {
  CalendarClock, CheckCircle2, Copy, ExternalLink, FileQuestion, FolderOpen, Link2, ListOrdered, MoreVertical, Pause, Play, RotateCcw, Share2, Trash2,
} from "lucide-react";
import { memo, useState } from "react";
import { api } from "../lib/bridge";
import { bytes, duration, host, when } from "../lib/format";
import { faultText, language, t } from "../lib/i18n";
import { progressOf } from "../lib/progress";
import { attempt, isActive, queueName, toast, useStore } from "../lib/store";
import type { Download, Live, Queue } from "../lib/types";
import { Checkbox, IconButton, Menu, MenuButton, type MenuItem } from "../ui";
import { SegmentBar } from "./charts";
import { FileIcon } from "./FileIcon";

const STAGES: Record<string, string> = { /* words */
  tools: "Getting the video tools ready",
  resolve: "Asking the site for the video",
  video: "Getting the picture",
  audio: "Getting the sound",
  verify: "Checking the file",
  join: "Joining picture and sound",
  convert: "Converting",
  /* end */
};

export function statusText(d: Download, live?: Live, queue?: Queue): string {
  // The live numbers can be a blink behind; then they name the step before.
  const step = live?.status === d.status ? STAGES[live.stage] : undefined;
  switch (d.status) {
    case "completed": return d.completedAt ? when(d.completedAt, language()) : t("Done");
    case "failed": return faultText(d.error);
    case "paused": return t("Paused");
    // In a queue that is not running: say so, or nobody knows what it waits for.
    case "queued": return !queue || queue.running ? t("Waiting")
      : [t("Waiting for {queue}", { queue: queueName(queue) }), queue.schedule.on && queue.schedule.start].filter(Boolean).join(" · ");
    case "connecting": return step ? `${t(step)}…` : t("Connecting…");
    case "processing": return `${t(step ?? "Finishing")}…`;
    default: return t("Downloading");
  }
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text).then(() => toast(t("Copied"), "good"), () => toast(t("Could not copy"), "bad"));
}

export function menuFor(ids: string[]): MenuItem[] {
  const s = useStore.getState();
  const list = ids.map((id) => s.downloads[id]).filter(Boolean);
  const one = list.length === 1 ? list[0] : null;
  const gone = one ? s.missing.has(one.id) : false;
  const done = list.every((d) => d.status === "completed");
  const items: MenuItem[] = [];
  if (one && done) {
    items.push({ label: t("Open"), icon: ExternalLink, off: gone, run: () => void attempt(() => api.openFile(one.id)) });
    if (s.platform.mobile) items.push({ label: t("Share"), icon: Share2, off: gone, run: () => void attempt(() => api.shareFile(one.id)) });
    else items.push({ label: t("Show in folder"), icon: FolderOpen, off: gone, run: () => void attempt(() => api.openFolder(one.id)) });
  }
  if (!done) {
    if (list.some((d) => !isActive(d) && d.status !== "completed")) items.push({ label: t("Start now"), icon: Play, run: () => void attempt(() => api.start(ids, true)) });
    if (list.some((d) => isActive(d) || d.status === "queued")) items.push({ label: t("Pause"), icon: Pause, run: () => void attempt(() => api.pause(ids)) });
    for (const q of s.queues.filter((q) => list.some((d) => d.queue !== q.id)))
      items.push({ label: t("Move to {queue}", { queue: queueName(q) }), icon: q.schedule.on ? CalendarClock : ListOrdered, run: () => void attempt(() => Promise.all(ids.map((id) => api.edit(id, { queue: q.id })))) });
  }
  if (one) {
    items.push({ label: t("Copy link"), icon: Copy, run: () => void copyText(one.url) });
    if (!done && !one.media) items.push({ label: t("Use a new link"), icon: Link2, run: () => useStore.setState({ relinking: one.id }) });
    items.push({ label: done ? t("Download again") : t("Start over"), icon: RotateCcw, run: () => void attempt(() => api.restart(one.id)) });
  } else items.push({ label: t("Copy links"), icon: Copy, run: () => void copyText(list.map((d) => d.url).join("\n")) });
  items.push("line", { label: t("Remove"), icon: Trash2, danger: true, run: () => useStore.setState({ removing: ids }) });
  return items;
}

export function MainAction({ d, missing }: { d: Download; missing: boolean }) {
  const act = (run: () => Promise<void>) => (e: React.MouseEvent) => { e.stopPropagation(); void attempt(run); };
  if (d.status === "completed") {
    return missing
      ? <IconButton icon={RotateCcw} label={t("Download again")} onClick={act(() => api.restart(d.id))} />
      : <IconButton icon={ExternalLink} label={t("Open")} onClick={act(() => api.openFile(d.id))} />;
  }
  return isActive(d) || d.status === "queued"
    ? <IconButton solid icon={Pause} label={t("Pause")} onClick={act(() => api.pause([d.id]))} />
    : <IconButton solid icon={Play} label={t("Start")} onClick={act(() => api.start([d.id]))} />;
}

export const DownloadRow = memo(function DownloadRow({ d, live, selected, choosing, missing, open, onPick, onOpen }: {
  d: Download; live?: Live; selected?: boolean; choosing?: boolean; missing: boolean; open?: boolean;
  onPick?: (e: { shiftKey: boolean; ctrlKey: boolean }) => void; onOpen?: () => void;
}) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const status = statusText(d, live, useStore((s) => s.queues.find((q) => q.id === d.queue)));
  const p = progressOf(d, live);
  const done = d.status === "completed";
  const size = done ? bytes(d.total) : p.total ? `${bytes(p.done)} / ${bytes(p.total)}` : bytes(p.done);
  const pct = p.part === null ? "" : `${Math.floor(p.part * 100)}%`;
  const running = d.status === "downloading";
  return (
    <div
      role="row" aria-selected={selected} tabIndex={0}
      onClick={(e) => (choosing || e.ctrlKey || e.metaKey || e.shiftKey) && onPick ? onPick({ shiftKey: e.shiftKey, ctrlKey: true }) : onOpen?.()}
      onDoubleClick={() => done && !missing && void attempt(() => api.openFile(d.id))}
      onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") onOpen?.(); }}
      onContextMenu={(e) => { e.preventDefault(); setAt({ x: e.clientX, y: e.clientY }); }}
      className={clsx(
        "group @container flex h-full items-center gap-3.5 rounded-xl px-3 outline-offset-[-2px] transition-colors max-md:gap-3 max-md:px-2",
        selected ? "bg-accent-soft" : open ? "bg-hover" : "hover:bg-hover",
      )}
    >
      <span className="relative shrink-0">
        <FileIcon d={d} size={42} />
        {onPick && (
          <span className={clsx("absolute inset-0 grid place-items-center rounded-[10px] transition-opacity", selected ? "bg-accent-soft/80" : "bg-surface/80", !(choosing || selected) && "opacity-0 group-hover:opacity-100 focus-within:opacity-100 pointer-coarse:hidden")}>
            <Checkbox on={!!selected} label={t("Select {name}", { name: d.name })} onChange={() => onPick({ shiftKey: false, ctrlKey: true })} />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className={clsx("truncate font-semibold", missing && "text-ink-3 line-through")} title={d.name}>{d.name}</span>
          {d.media && <span className="shrink-0 rounded-md bg-track px-1.5 text-[11px] leading-[18px] font-semibold text-ink-2">{d.media.quality}</span>}
          {d.verified && <span title={t("Matches its checksum")} className="shrink-0 self-center text-good"><CheckCircle2 size={14} /></span>}
        </div>
        {!done && <SegmentBar p={p} tone={d.status === "failed" ? "bad" : isActive(d) ? "live" : "idle"} className="my-1.5" />}
        <div className="nums flex min-w-0 items-center gap-2 text-[12.5px] text-ink-2">
          {missing ? (
            <span className="flex items-center gap-1 text-bad"><FileQuestion size={13} /> {t("The file was moved or deleted.")}</span>
          ) : running ? (
            <>
              <b className="shrink-0 font-semibold text-ink">{bytes(p.speed)}/s</b>
              <span className="truncate">{pct}{p.eta !== null && ` · ${t("{time} left", { time: duration(p.eta) })}`}</span>
            </>
          ) : (
            <span className={clsx("truncate", d.status === "failed" && "text-bad")} title={status}>
              {status}{!done && pct && d.status !== "failed" && p.done > 0 && ` · ${pct}`}
            </span>
          )}
          <span className={clsx("ml-auto shrink-0 @min-[560px]:hidden", running && "hidden @min-[400px]:inline")}>{done || running ? size : bytes(p.total)}</span>
        </div>
      </div>
      <div className="nums hidden w-32 shrink-0 text-right text-[13px] @min-[560px]:block @min-[680px]:w-40">
        <div className="font-medium">{size}</div>
        <div className="truncate text-[12.5px] text-ink-3">{host(d.url)}</div>
      </div>
      <div className="flex shrink-0 items-center" onDoubleClick={(e) => e.stopPropagation()}>
        <MainAction d={d} missing={missing} />
        <MenuButton icon={MoreVertical} label={t("More")} items={() => menuFor([d.id])} className="max-md:hidden" />
      </div>
      {at && <Menu at={at} items={menuFor([d.id])} onClose={() => setAt(null)} />}
    </div>
  );
});
