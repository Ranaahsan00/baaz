import { AlertTriangle, Download, Loader2, Search, SearchCode } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { categoryIcon } from "../components/FileIcon";
import { api, toFault } from "../lib/bridge";
import { extOf, isLink } from "../lib/format";
import { count, faultText, t } from "../lib/i18n";
import { attempt, categoryName, go, toast, useStore } from "../lib/store";
import type { Fault, Found } from "../lib/types";
import { Button, Checkbox, Empty, Field, Input, Note, Page, Select, Switch, card } from "../ui";

const words = (s: string) => s.split(/[\s,]+/).filter(Boolean);

export function Grabber() {
  const { settings, videoUrl } = useStore();
  const [url, setUrl] = useState(videoUrl);
  const [depth, setDepth] = useState("1");
  const [sameSite, setSameSite] = useState(true);
  const [kinds, setKinds] = useState<Set<string>>(new Set(["images", "video", "music", "documents"]));
  const [extra, setExtra] = useState("");
  const [include, setInclude] = useState("");
  const [exclude, setExclude] = useState("");
  const [seen, setSeen] = useState<{ pages: number; files: number } | null>(null);
  const [found, setFound] = useState<Found[] | null>(null);
  const [fault, setFault] = useState<Fault | null>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState("");
  const busy = seen !== null;

  useEffect(() => {
    if (videoUrl) useStore.setState({ videoUrl: "" });
    const stop = api.listen((e) => e.type === "grab" && setSeen((s) => s && { pages: e.pages, files: e.files }));
    return () => {
      void stop.then((f) => f());
      void api.cancelLookup();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    setSeen({ pages: 0, files: 0 });
    setFound(null);
    setFault(null);
    setOff(new Set());
    const exts = [...settings.categories.filter((c) => kinds.has(c.id)).flatMap((c) => c.exts), ...words(extra).map((x) => x.replace(/^\./, "").toLowerCase())];
    try {
      setFound(await api.grab({ url: url.trim(), depth: +depth, sameSite, exts, include: words(include), exclude: words(exclude), maxPages: 300 }));
    } catch (e) {
      const f = toFault(e);
      if (f.code !== "cancelled") setFault(f);
    } finally {
      setSeen(null);
    }
  };

  const shown = useMemo(() => (found ?? []).filter((f) => !filter || f.name.toLowerCase().includes(filter.toLowerCase())), [found, filter]);
  const chosen = (found ?? []).filter((f) => !off.has(f.url));
  const add = async () => {
    const ids = await attempt(() => api.add(chosen.map((f) => ({ url: f.url, page: f.page, headers: [{ name: "Referer", value: f.page }], source: "grabber" as const }))));
    if (ids?.length) {
      toast(t("{n} downloads added", { n: ids.length }), "good");
      go("downloads", "all");
    }
  };
  const kindOf = (name: string) => settings.categories.find((c) => c.exts.includes(extOf(name)))?.id ?? "general";

  return (
    <Page title={t("Site grabber")}>
      <form onSubmit={(e) => { e.preventDefault(); void run(); }} className={`${card} grid gap-5 p-5`}>
        <Field label={t("Page or website")} hint={t("Baaz opens the page, follows its links and lists every file it finds.")}>
          {(id) => <Input id={id} autoFocus value={url} placeholder="https://" inputMode="url" onChange={(e) => setUrl(e.target.value)} />}
        </Field>
        <div>
          <p className="mb-2 text-[13px] font-semibold text-ink-2">{t("Look for")}</p>
          <div className="flex flex-wrap gap-2">
            {settings.categories.filter((c) => c.exts.length).map((c) => {
              const on = kinds.has(c.id);
              const Icon = categoryIcon(c.id);
              return (
                <button
                  key={c.id} type="button" aria-pressed={on} onClick={() => setKinds((k) => { const n = new Set(k); if (on) n.delete(c.id); else n.add(c.id); return n; })}
                  className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13.5px] font-semibold pointer-coarse:h-11 ${on ? "border-accent bg-accent-soft text-accent-ink" : "border-line-strong text-ink-2 hover:bg-hover"}`}
                >
                  <Icon size={15} /> {categoryName(c)}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("How far to follow links")}>
            {(id) => <Select id={id} value={depth} onChange={setDepth} options={[["0", t("Only this page")], ["1", t("One click away")], ["2", t("Two clicks away")], ["3", t("Three clicks away")]]} />}
          </Field>
          <Field label={t("Other file types")}>{(id) => <Input id={id} value={extra} placeholder="psd, srt" onChange={(e) => setExtra(e.target.value)} />}</Field>
          <Field label={t("Only links with")}>{(id) => <Input id={id} value={include} placeholder={t("any word")} onChange={(e) => setInclude(e.target.value)} />}</Field>
          <Field label={t("Skip links with")}>{(id) => <Input id={id} value={exclude} placeholder="thumb, small" onChange={(e) => setExclude(e.target.value)} />}</Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Switch label={t("Stay on this website")} on={sameSite} onChange={setSameSite} />
          <span className="mr-auto font-medium">{t("Stay on this website")}</span>
          {busy
            ? <Button onClick={() => void api.cancelLookup()}>{t("Stop")}</Button>
            : <Button type="submit" kind="primary" icon={Search} disabled={!isLink(url)}>{t("Find files")}</Button>}
        </div>
      </form>

      <div className="mt-5">
        {busy && <div role="status" className={`${card} nums flex items-center gap-3 p-5`}><Loader2 size={20} className="animate-spin text-accent-ink" /> <b className="font-semibold">{t("{pages} pages read, {files} files found", seen!)}</b></div>}
        {fault && <Note tone="bad" icon={AlertTriangle}>{faultText(fault)}</Note>}
        {found && !found.length && <Empty icon={SearchCode} title={t("No files found")} text={t("Try following links further, or choose more file types.")} />}
        {!!found?.length && (
          <div className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center gap-2 border-b border-line bg-surface-2 py-2 pr-3 pl-3">
              <Checkbox label={t("Select all")} on={!off.size} some={off.size > 0 && chosen.length > 0} onChange={(v) => setOff(new Set(v ? [] : found.map((f) => f.url)))} />
              <b className="mr-auto font-semibold">{t("{n} of {all} files", { n: chosen.length, all: found.length })}</b>
              <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Search")} aria-label={t("Search")} className="h-9! w-44!" />
              <Button kind="primary" size="s" icon={Download} disabled={!chosen.length} onClick={() => void add()}>{count(chosen.length, "Download 1 file", "Download {n} files")}</Button>
            </div>
            <ul className="max-h-[56dvh] overflow-y-auto">
              {shown.slice(0, 1000).map((f) => {
                const Icon = categoryIcon(kindOf(f.name));
                return (
                  <li key={f.url} className="flex items-center gap-2.5 border-b border-line px-3 py-1.5 last:border-0 hover:bg-hover">
                    <Checkbox label={f.name} on={!off.has(f.url)} onChange={(v) => setOff((o) => { const n = new Set(o); if (v) n.delete(f.url); else n.add(f.url); return n; })} />
                    <Icon size={16} className="shrink-0 text-ink-3" />
                    <span className="min-w-0 flex-1 truncate font-medium" title={f.url}>{f.name}</span>
                    <span className="w-14 text-right text-xs font-semibold text-ink-3 uppercase">{extOf(f.name)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Page>
  );
}
