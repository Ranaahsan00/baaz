import clsx from "clsx";
import { Copy, ExternalLink, FileArchive, Folder, FolderOpen, Pause, Pencil, Play, Share2, ShieldCheck, Trash2, X } from "lucide-react";
import { useState } from "react";
import { api, toFault } from "../lib/bridge";
import { bytes, duration, extOf, host, when } from "../lib/format";
import { faultText, language, t } from "../lib/i18n";
import { progressOf } from "../lib/progress";
import { attempt, categoryName, isActive, queueName, toast, useStore } from "../lib/store";
import type { Download, Edit, Entry, Live } from "../lib/types";
import { Button, Field, IconButton, Input, Note, Select, SpeedInput, Stepper, TextArea } from "../ui";
import { SegmentBar } from "./charts";
import { copyText, statusText } from "./DownloadRow";
import { FileIcon } from "./FileIcon";

export function DetailPanel({ d, live, missing, onClose }: { d: Download; live?: Live; missing: boolean; onClose?: () => void }) {
  const { queues, settings, platform } = useStore();
  const [name, setName] = useState<string | null>(null);
  const [inside, setInside] = useState<Entry[] | "loading" | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const p = progressOf(d, live);
  const done = d.status === "completed";
  const running = isActive(d);
  const save = (e: Edit) => attempt(() => api.edit(d.id, e));
  const rename = () => {
    const next = name?.trim();
    setName(null);
    if (next && next !== d.name) void save({ name: next });
  };
  const look = async () => {
    setInside("loading");
    try {
      setInside(await api.peek(d.url));
    } catch (e) {
      setInside(null);
      toast(faultText(toFault(e)), "bad");
    }
  };
  const facts: [string, React.ReactNode][] = [
    [t("From"), <button key="u" type="button" onClick={() => void copyText(d.url)} title={d.url} className="inline-flex max-w-full items-center gap-2 font-medium hover:text-accent-ink"><span className="truncate">{host(d.url)}</span><Copy size={13} className="shrink-0 text-ink-3" /></button>],
    [t("Folder"), <span key="f" className="select-text break-all">{d.dir}</span>],
    [t("Added"), when(d.createdAt, language())],
  ];
  if (done && d.activeMs > 1500 && d.total) facts.push([t("Took"), `${duration(d.activeMs / 1000)} · ${bytes(d.total / (d.activeMs / 1000))}/s`]);
  if (d.resumable !== null && !done) facts.push([t("Can pause and resume"), d.resumable ? t("Yes") : t("No, it starts over")]);

  return (
    <div className="flex h-full flex-col">
      {onClose && (
        <header className="flex items-center justify-between pt-6 pr-4 pl-6">
          <h2 className="text-base leading-6 font-semibold">{t("Details")}</h2>
          <IconButton icon={X} label={t("Close")} onClick={onClose} />
        </header>
      )}
      <div className={clsx("min-h-0 flex-1", onClose && "overflow-y-auto px-6 pb-6")}>
        <div className="flex items-start gap-4 pt-2">
          <FileIcon d={d} size={48} />
          <div className="min-w-0 flex-1">
            {name === null ? (
              <button type="button" onClick={() => setName(d.name)} title={t("Rename")} className="group text-left font-semibold break-words">
                {d.name} <Pencil size={13} className="inline text-ink-3 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
              </button>
            ) : (
              <Input
                autoFocus value={name} aria-label={t("Name")} onChange={(e) => setName(e.target.value)} onBlur={rename}
                onFocus={(e) => e.target.setSelectionRange(0, d.name.length - (extOf(d.name).length ? extOf(d.name).length + 1 : 0))}
                onKeyDown={(e) => { if (e.key === "Enter") rename(); if (e.key === "Escape") { e.stopPropagation(); setName(null); } }}
              />
            )}
            <p className={clsx("mt-1 text-[13px]", d.status === "failed" ? "text-bad" : "text-ink-2")}>{missing ? t("The file was moved or deleted.") : statusText(d, live, queues.find((q) => q.id === d.queue))}</p>
          </div>
        </div>

        {!done && (
          <div className="mt-6">
            <div className="nums mb-2 flex items-baseline justify-between">
              <b className="figure text-[32px] leading-8 font-semibold tracking-tight">{p.part === null ? "…" : `${Math.floor(p.part * 100)}%`}</b>
              <span className="text-ink-2">{bytes(p.done)}{p.total ? ` / ${bytes(p.total)}` : ""}</span>
            </div>
            <SegmentBar p={p} tone={d.status === "failed" ? "bad" : running ? "live" : "idle"} className="h-2!" />
            {running && (
              <dl className="nums mt-4 grid grid-cols-3 gap-2 text-center">
                {([[t("Speed"), `${bytes(p.speed)}/s`], [t("Time left"), duration(p.eta)], [t("Connections"), String(p.connections)]] as const).map(([k, v]) => (
                  <div key={k} className="rounded-2xl bg-surface-2 px-1 py-2"><dt className="text-xs text-ink-3">{k}</dt><dd className="font-semibold">{v}</dd></div>
                ))}
              </dl>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {done ? (
            <>
              <Button size="s" kind="primary" icon={ExternalLink} disabled={missing} onClick={() => void attempt(() => api.openFile(d.id))}>{t("Open")}</Button>
              {platform.mobile
                ? <Button size="s" icon={Share2} disabled={missing} onClick={() => void attempt(() => api.shareFile(d.id))}>{t("Share")}</Button>
                : <Button size="s" icon={FolderOpen} disabled={missing} onClick={() => void attempt(() => api.openFolder(d.id))}>{t("Show in folder")}</Button>}
            </>
          ) : running || d.status === "queued" ? (
            <Button size="s" icon={Pause} onClick={() => void attempt(() => api.pause([d.id]))}>{t("Pause")}</Button>
          ) : (
            <Button size="s" kind="primary" icon={Play} onClick={() => void attempt(() => api.start([d.id]))}>{t("Start")}</Button>
          )}
          {!done && extOf(d.name) === "zip" && <Button size="s" icon={FileArchive} busy={inside === "loading"} onClick={() => void look()}>{t("Look inside")}</Button>}
          <Button size="s" kind="quiet" icon={Trash2} onClick={() => useStore.setState({ removing: [d.id] })}>{t("Remove")}</Button>
        </div>

        {Array.isArray(inside) && (
          <ul aria-label={t("Files in this ZIP")} className="mt-4 max-h-56 overflow-y-auto rounded-2xl border border-line text-[13px]">
            {inside.map((e) => (
              <li key={e.name} className="nums flex items-center gap-2 border-b border-line px-4 py-2 last:border-0">
                {e.folder ? <Folder size={14} className="shrink-0 text-ink-3" /> : <span className="w-3.5" />}
                <span className="min-w-0 flex-1 truncate" title={e.name}>{e.name}</span>
                {!e.folder && <span className="text-ink-3">{bytes(e.size)}</span>}
              </li>
            ))}
          </ul>
        )}

        <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-line pt-4 text-[13.5px]">
          {facts.map(([k, v]) => [<dt key={`k${k}`} className="text-ink-3">{k}</dt>, <dd key={k} className="min-w-0">{v}</dd>])}
        </dl>

        {!done && (
          <div className="mt-6 grid gap-4 border-t border-line pt-4">
            <Field label={t("Speed limit for this file")}>{(id) => <SpeedInput id={id} value={d.speedLimit ?? 0} onChange={(v) => v !== (d.speedLimit ?? 0) && void save({ speedLimit: v })} />}</Field>
            <Field label={t("Connections")} hint={running ? t("Used from the next start.") : undefined}>
              {(id) => <Stepper id={id} min={1} max={32} value={d.connections ?? settings.connections} onChange={(v) => void save({ connections: v })} />}
            </Field>
            <Field label={t("Queue")}>{(id) => <Select id={id} value={d.queue} options={queues.map((q) => [q.id, queueName(q)] as const)} onChange={(queue) => void save({ queue })} />}</Field>
          </div>
        )}
        {done && !d.media && (
          <div className="mt-6 grid gap-4 border-t border-line pt-4">
            <Field label={t("Category")}>{(id) => <Select id={id} value={d.category} options={settings.categories.map((c) => [c.id, categoryName(c)] as const)} onChange={(category) => void save({ category })} />}</Field>
            <Field label={t("Keep up to date")} hint={t("Baaz looks at the server and fetches the file again when it changes.")}>
              {(id) => <Select id={id} value={String(d.syncHours ?? 0)} onChange={(v) => void save({ syncHours: +v })} options={[["0", t("Off")], ["1", t("Every hour")], ["24", t("Every day")], ["168", t("Every week")]]} />}
            </Field>
            <div>
              <Button size="s" icon={ShieldCheck} disabled={missing} onClick={() => void attempt(() => api.checksum(d.id, "sha256")).then((h) => h && setHash(h))}>{t("Show checksum")}</Button>
              {hash && <button type="button" onClick={() => void copyText(hash)} title={t("Copy")} className="mt-2 block rounded-lg bg-surface-2 p-2 text-left font-mono text-xs break-all select-text">{hash}</button>}
            </div>
          </div>
        )}
        {d.checksum && !done && <div className="mt-4"><Note icon={ShieldCheck}>{t("Will be checked against its {algo} checksum.", { algo: d.checksum.algo.toUpperCase() })}</Note></div>}
        <Field label={t("Note")} className="mt-6">
          {(id) => <TextArea id={id} rows={2} defaultValue={d.note} onBlur={(e) => e.target.value !== d.note && void save({ note: e.target.value })} />}
        </Field>
      </div>
    </div>
  );
}
