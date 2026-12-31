import clsx from "clsx";
import { AlertTriangle, ChevronDown, Clock, Download as DownloadIcon, FolderOpen, Globe, Loader2, SearchCode, Video } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, header, toFault } from "../lib/bridge";
import { bytes, extOf, host, isLink, linksIn } from "../lib/format";
import { count, faultText, t } from "../lib/i18n";
import { categoryName, openVideo, queueName, useStore } from "../lib/store";
import type { Fault, NewDownload, Probe, Source } from "../lib/types";
import { Button, byTouch, Checkbox, Field, Input, Note, Select, SpeedInput, Stepper, TextArea } from "../ui";
import { FileIcon } from "./FileIcon";

const ALGOS: Record<number, string> = { 32: "md5", 40: "sha1", 64: "sha256" };

/**
 * One box for one link, many links, or a pattern like photo[1-20].jpg.
 * Also used by the small window that opens for downloads from the browser.
 */
export function AddForm({ text: initial, source, given, onDone }: {
  text: string; source: Source;
  /** A download handed over by the browser, already looked at. */
  given?: { download: NewDownload; probe: Probe };
  onDone: (list: NewDownload[] | null) => void;
}) {
  const { settings, queues, platform } = useStore();
  const [text, setText] = useState(initial);
  const [links, setLinks] = useState<string[]>([]);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [probe, setProbe] = useState<Probe | null>(given?.probe ?? null);
  const [fault, setFault] = useState<Fault | null>(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState({ name: "", dir: "", category: "", queue: "main", connections: settings.connections, speedLimit: 0, user: "", password: "", referer: "", checksum: "", note: "" });
  const put = (x: Partial<typeof draft>) => setDraft((d) => ({ ...d, ...x }));
  const ask = useRef(0);

  // An empty box starts with the link the user has just copied.
  useEffect(() => {
    if (!initial && !given) void api.clipboard().then((c) => isLink(c) && setText((now) => now || c.trim()));
  }, [initial, given]);

  const lookAt = async (url: string) => {
    const mine = ++ask.current;
    setBusy(true);
    setFault(null);
    setProbe(null);
    try {
      const p = await api.probe(url, draft.user ? { user: draft.user, password: draft.password } : undefined);
      if (mine === ask.current) setProbe(p);
    } catch (e) {
      if (mine === ask.current) setFault(toFault(e));
    } finally {
      if (mine === ask.current) setBusy(false);
    }
  };

  useEffect(() => {
    if (given) return;
    const raw = linksIn(text);
    ask.current++;
    setProbe(null);
    setFault(null);
    setBusy(false);
    if (!raw) return setLinks([]);
    const wait = setTimeout(async () => {
      const list = await api.expand(raw).catch(() => []);
      setLinks(list);
      setOff(new Set());
      if (list.length === 1) void lookAt(list[0]);
    }, 350);
    return () => clearTimeout(wait);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const many = links.length > 1;
  const url = given?.download.url ?? links[0] ?? "";
  const chosen = links.filter((l) => !off.has(l));
  const category = draft.category || probe?.category || "general";
  const name = draft.name || given?.download.name || probe?.name || "";
  const baseDir = useMemo(() => {
    if (draft.dir) return draft.dir;
    if (!probe) return settings.downloadDir;
    if (!draft.category || draft.category === probe.category) return probe.dir;
    const c = settings.categories.find((x) => x.id === draft.category)!;
    const sep = settings.downloadDir.includes("\\") ? "\\" : "/";
    return c.dir || (settings.categoryDirs && c.id !== "general" ? `${settings.downloadDir}${sep}${c.name}` : settings.downloadDir);
  }, [draft.dir, draft.category, probe, settings]);
  const full = probe?.total != null && probe.free != null && probe.total > probe.free;
  const sum = draft.checksum.trim();
  const badSum = !!sum && !(/^[0-9a-f]+$/i.test(sum) && ALGOS[sum.length]);
  const ready = (given || (many ? chosen.length : links.length === 1)) && !badSum;

  const submit = (paused: boolean) => {
    if (!ready) return;
    const shared: Partial<NewDownload> = {
      ...given?.download,
      queue: draft.queue, paused, source: given?.download.source ?? source,
      dir: draft.dir || undefined, category: draft.category || undefined, note: draft.note || undefined,
      connections: draft.connections !== settings.connections ? draft.connections : undefined,
      speedLimit: draft.speedLimit || undefined,
      auth: draft.user ? { user: draft.user, password: draft.password } : given?.download.auth,
      headers: draft.referer ? [...(given?.download.headers ?? []), header("Referer", draft.referer)] : given?.download.headers,
    };
    if (many) return onDone(chosen.map((l) => ({ ...shared, url: l, source: "batch" })));
    onDone([{
      ...shared, url, name: name || undefined, total: probe?.total ?? undefined, mime: probe?.mime ?? undefined,
      checksum: sum ? { algo: ALGOS[sum.length], value: sum.toLowerCase() } : undefined,
    }]);
  };

  return (
    <form
      className="@container flex shrink-0 grow flex-col" onSubmit={(e) => { e.preventDefault(); submit(false); }}
      onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(false); } }}
    >
      <div className="grid gap-4">
        {!given && (
          <Field label={t("Link")} hint={many ? undefined : t("One link per line. For numbered files write [1-20], like photo[1-20].jpg")}>
            {(id) => (
              <TextArea
                // A phone's keyboard would cover what the link turned out to be.
                id={id} autoFocus={!(initial && byTouch())} rows={many ? 4 : 2} value={text} placeholder="https://" onChange={(e) => setText(e.target.value)} className="break-all"
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !many && !/[\r\n]/.test(text)) { e.preventDefault(); submit(false); } }}
              />
            )}
          </Field>
        )}

        {busy && <p role="status" className="flex items-center gap-2 text-ink-2"><Loader2 size={16} className="animate-spin" /> {t("Looking at the file…")}</p>}
        {fault && (
          <Note tone="bad" icon={AlertTriangle}>
            {faultText(fault)}
            {(fault.http === 401 || fault.code === "forbidden") && <div className="mt-1 text-ink-2">{t("If the site needs a login, open More options and enter it there.")}</div>}
          </Note>
        )}

        {probe && !many && (probe.page ? (
          <Note tone="warn" icon={Globe}>
            <p>{t("This link opens a web page, not a file.")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="s" kind="primary" icon={Video} onClick={() => { onDone(null); openVideo(url); }}>{t("Find the video")}</Button>
              <Button size="s" icon={SearchCode} onClick={() => { onDone(null); useStore.setState({ view: "grabber", videoUrl: url }); }}>{t("Find files on it")}</Button>
            </div>
          </Note>
        ) : (
          <div className="flex items-start gap-4 rounded-2xl bg-surface-2 p-4">
            <FileIcon d={{ category, media: null, name }} />
            <div className="min-w-0 flex-1">
              <Input value={draft.name || name} aria-label={t("Name")} onChange={(e) => put({ name: e.target.value })} className="font-semibold" />
              <p className="nums mt-2 text-[13px] text-ink-2">
                <b className="font-semibold text-ink">{probe.total === null ? t("Size not known") : bytes(probe.total)}</b> · {host(url)}
                {!probe.resumable && <span className="text-accent-ink"> · {t("cannot be resumed after a pause")}</span>}
              </p>
            </div>
          </div>
        ))}
        {probe?.duplicate && !given && <Note tone="warn" icon={AlertTriangle}>{t("This link is already in your list. Downloading it again makes a second copy.")}</Note>}
        {full && <Note tone="bad" icon={AlertTriangle}>{t("Not enough space: {free} is free.", { free: bytes(probe!.free) })}</Note>}

        {many && (
          <div className="overflow-hidden rounded-2xl border border-line">
            <div className="flex items-center gap-2 border-b border-line bg-surface-2 px-2 py-1">
              <Checkbox label={t("Select all")} on={!off.size} some={off.size > 0 && chosen.length > 0} onChange={(v) => setOff(new Set(v ? [] : links))} />
              <b className="font-semibold">{t("{n} of {all} links", { n: chosen.length, all: links.length })}</b>
            </div>
            <ul className="max-h-52 overflow-y-auto">
              {links.slice(0, 500).map((l) => (
                <li key={l} className="flex items-center gap-2 px-2 text-[13px] hover:bg-hover">
                  <Checkbox label={l} on={!off.has(l)} onChange={(v) => setOff((s) => { const n = new Set(s); if (v) n.delete(l); else n.add(l); return n; })} />
                  <span className="min-w-0 flex-1 truncate py-2" title={l}>{decodeName(l)}</span>
                  <span className="shrink-0 text-ink-3">{host(l)}</span>
                </li>
              ))}
              {links.length > 500 && <li className="px-4 py-2 text-ink-3">{t("and {n} more", { n: links.length - 500 })}</li>}
            </ul>
          </div>
        )}

        {(probe && !probe.page || many) && (
          <div className="grid gap-4 @md:grid-cols-2">
            <Field label={t("Category")}>
              {(id) => (
                <Select
                  id={id} value={many && !draft.category ? "" : category} onChange={(c) => put({ category: c, dir: "" })}
                  options={[...(many ? [["", t("By file type")] as const] : []), ...settings.categories.map((c) => [c.id, categoryName(c)] as const)]}
                />
              )}
            </Field>
            <Field label={t("Queue")}>{(id) => <Select id={id} value={draft.queue} options={queues.map((q) => [q.id, queueName(q)] as const)} onChange={(queue) => put({ queue })} />}</Field>
            <Field label={t("Save in")} className="@md:col-span-2" hint={probe?.free ? t("{free} free", { free: bytes(probe.free) }) : undefined}>
              {(id) => (
                <div className="flex gap-2">
                  <Input id={id} value={baseDir} readOnly={platform.mobile} onChange={(e) => put({ dir: e.target.value })} />
                  {!platform.mobile && <Button icon={FolderOpen} onClick={() => void api.pickFolder(baseDir).then((dir) => dir && put({ dir }))}>{t("Change")}</Button>}
                </div>
              )}
            </Field>
          </div>
        )}

        {(probe && !probe.page || many || fault) && (
          <div>
            <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="flex h-10 items-center gap-2 text-[13.5px] font-semibold text-ink-2 hover:text-ink">
              <ChevronDown size={16} className={clsx("transition-transform", more && "rotate-180")} /> {t("More options")}
            </button>
            {more && (
              <div className="mt-2 grid gap-4 @md:grid-cols-2">
                <Field label={t("Connections")}>{(id) => <Stepper id={id} min={1} max={32} value={draft.connections} onChange={(connections) => put({ connections })} />}</Field>
                <Field label={t("Speed limit")}>{(id) => <SpeedInput id={id} value={draft.speedLimit} onChange={(speedLimit) => put({ speedLimit })} />}</Field>
                <Field label={t("Login name")}>{(id) => <Input id={id} value={draft.user} onChange={(e) => put({ user: e.target.value })} />}</Field>
                <Field label={t("Password")}>{(id) => <Input id={id} type="password" value={draft.password} onChange={(e) => put({ password: e.target.value })} onBlur={() => fault && draft.user && links.length === 1 && void lookAt(links[0])} />}</Field>
                <Field label={t("Came from page")} className="@md:col-span-2">{(id) => <Input id={id} value={draft.referer} placeholder="https://" onChange={(e) => put({ referer: e.target.value })} />}</Field>
                {!many && (
                  <Field label={t("Checksum")} className="@md:col-span-2" error={badSum ? t("This is not an MD5, SHA-1 or SHA-256 checksum") : undefined} hint={t("If the site shows one, Baaz checks the finished file against it.")}>
                    {(id) => <Input id={id} value={draft.checksum} onChange={(e) => put({ checksum: e.target.value })} className="font-mono text-[13px]" />}
                  </Field>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Always in sight, however long the form gets. */}
      <div className="sticky -bottom-6 -mx-1 mt-auto -mb-6 flex flex-wrap justify-end gap-2 bg-linear-to-t from-foot from-72% to-transparent px-1 pt-8 pb-6">
        {/* On a phone the cross above does this. */}
        <Button kind="quiet" onClick={() => onDone(null)} className="mr-auto max-sm:hidden">{t("Cancel")}</Button>
        <Button icon={Clock} disabled={!ready} onClick={() => submit(true)}>{t("Later")}</Button>
        <Button type="submit" kind="primary" icon={DownloadIcon} disabled={!ready} className="max-sm:flex-1">{many ? count(chosen.length, "Download 1 file", "Download {n} files") : t("Download")}</Button>
      </div>
    </form>
  );
}

function decodeName(link: string): string {
  try {
    const u = new URL(link);
    const last = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "");
    return extOf(last) ? last : u.pathname + u.search;
  } catch {
    return link;
  }
}
