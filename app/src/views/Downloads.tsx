import clsx from "clsx";
import { ArrowDownUp, Inbox, MoreHorizontal, Pause, Play, Plus, Search, SearchX, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DetailPanel } from "../components/DetailPanel";
import { DownloadRow, menuFor } from "../components/DownloadRow";
import { api } from "../lib/bridge";
import { host } from "../lib/format";
import { count, t } from "../lib/i18n";
import { attempt, categoryName, matches, openAdd, queueName, useStore, type Filter } from "../lib/store";
import type { Download } from "../lib/types";
import { Button, Checkbox, Dialog, Empty, IconButton, MenuButton } from "../ui";

const SORTS = { /* words */
  newest: ["Newest first", (a: Download, b: Download) => b.createdAt - a.createdAt],
  oldest: ["Oldest first", (a: Download, b: Download) => a.createdAt - b.createdAt],
  name: ["Name", (a: Download, b: Download) => a.name.localeCompare(b.name, undefined, { numeric: true })],
  size: ["Largest first", (a: Download, b: Download) => (b.total ?? 0) - (a.total ?? 0)],
  /* end */
} as const;
type Sort = keyof typeof SORTS;

function useWide(px: number) {
  const q = useMemo(() => matchMedia(`(min-width: ${px}px)`), [px]);
  const [wide, setWide] = useState(q.matches);
  useEffect(() => {
    const on = () => setWide(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, [q]);
  return wide;
}

export function Downloads() {
  const { downloads, order, filter, query, selected, detail, live, missing, settings, queues } = useStore();
  const [sort, setSort] = useState<Sort>("newest");
  const search = useRef<HTMLInputElement>(null);
  const anchor = useRef<string | null>(null);
  const wide = useWide(1180);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = order.map((id) => downloads[id]).filter((d) =>
      matches(d, filter) && (!q || d.name.toLowerCase().includes(q) || host(d.url).includes(q) || d.note.toLowerCase().includes(q)));
    return sort === "newest" ? list : [...list].sort(SORTS[sort][1]);
  }, [downloads, order, filter, query, sort]);
  const counts = useMemo(() => {
    const all = Object.values(downloads);
    return Object.fromEntries((["all", "active", "waiting", "done", "failed"] as Filter[]).map((f) => [f, all.filter((d) => matches(d, f)).length]));
  }, [downloads]);

  const pick = useCallback((id: string, shift: boolean) => {
    const s = useStore.getState();
    const next = new Set(s.selected);
    if (shift && anchor.current) {
      const ids = shown.map((d) => d.id);
      const [a, b] = [ids.indexOf(anchor.current), ids.indexOf(id)].sort((x, y) => x - y);
      if (a >= 0) ids.slice(a, b + 1).forEach((x) => next.add(x));
    } else if (!next.delete(id)) next.add(id);
    anchor.current = id;
    useStore.setState({ selected: next });
  }, [shown]);

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || (e.target as HTMLElement).closest("input,textarea,select")) return;
      const ids = [...useStore.getState().selected];
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "a") useStore.setState({ selected: new Set(shown.map((d) => d.id)) });
      else if ((mod && e.key === "f") || e.key === "/") search.current?.focus();
      else if (e.key === "Delete" && (ids.length || detail)) useStore.setState({ removing: ids.length ? ids : [detail!] });
      else if (e.key === "Escape") useStore.setState({ selected: new Set(), detail: null });
      else return;
      e.preventDefault();
    };
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, [shown, detail]);

  const chosen = [...selected].filter((id) => downloads[id]);
  const open = detail ? downloads[detail] : undefined;
  const closeDetail = () => useStore.setState({ detail: null });
  const tabs: [Filter, string][] = [["all", t("All")], ["active", t("In progress")], ["waiting", t("Waiting")], ["done", t("Finished")], ["failed", t("Failed")]];
  const special = filter.startsWith("c:")
    ? categoryName(settings.categories.find((c) => c.id === filter.slice(2)) ?? { name: "" })
    : filter.startsWith("q:") ? queueName(queues.find((q) => q.id === filter.slice(2)) ?? queues[0]) : null;

  return (
    <div className="flex h-full min-w-0">
      <div className="flex min-w-0 flex-1 flex-col bg-surface px-5 pt-6 max-md:px-2 max-md:pt-3">
        <header className="flex flex-wrap items-center gap-2 px-3 max-md:px-1">
          <h1 className="mr-auto font-display text-[26px] font-bold tracking-tight max-md:hidden">{special ?? t("Downloads")}</h1>
          <label className="flex h-10 max-w-64 min-w-40 grow basis-40 items-center gap-2 rounded-[10px] border border-line-strong bg-surface px-3 focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/25 max-md:h-11 max-md:max-w-none max-md:min-w-32 max-md:flex-1">
            <Search size={16} className="text-ink-3" />
            <input
              ref={search} value={query} onChange={(e) => useStore.setState({ query: e.target.value })} placeholder={t("Search")} aria-label={t("Search downloads")}
              onKeyDown={(e) => e.key === "Escape" && (useStore.setState({ query: "" }), e.currentTarget.blur())}
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-3"
            />
            {query && <button type="button" aria-label={t("Clear")} onClick={() => useStore.setState({ query: "" })} className="text-ink-3 hover:text-ink"><X size={15} /></button>}
          </label>
          <MenuButton
            icon={ArrowDownUp} label={t("Sort")}
            items={() => (Object.keys(SORTS) as Sort[]).map((k) => ({ label: t(SORTS[k][0]), checked: k === sort, run: () => setSort(k) }))}
          />
          <MenuButton
            icon={MoreHorizontal} label={t("All downloads")}
            items={() => [
              { label: t("Resume all"), icon: Play, run: () => void attempt(api.resumeAll) },
              { label: t("Pause all"), icon: Pause, run: () => void attempt(api.pauseAll) },
              "line",
              { label: t("Clear finished from the list"), icon: Trash2, off: !counts.done, run: () => useStore.setState({ removing: order.filter((id) => downloads[id].status === "completed") }) },
            ]}
          />
          <Button kind="primary" icon={Plus} onClick={() => openAdd()} className="max-md:hidden">{t("Add")}</Button>
        </header>

        <nav aria-label={t("Filter")} className="mt-4 flex gap-1 overflow-x-auto border-b border-line px-3 [scrollbar-width:none] max-md:mt-2 max-md:px-1">
          {tabs.map(([f, label]) => (
            <button
              key={f} type="button" aria-current={filter === f || undefined} onClick={() => useStore.setState({ filter: f, selected: new Set() })}
              className={clsx("-mb-px flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-[13.5px] font-semibold transition-colors max-md:h-11", filter === f ? "border-accent text-ink" : "border-transparent text-ink-2 hover:text-ink")}
            >
              {label}
              {counts[f] > 0 && <span className={clsx("nums rounded-full px-1.5 text-[11.5px]", f === "failed" ? "bg-bad-soft text-bad" : "bg-track text-ink-2")}>{counts[f]}</span>}
            </button>
          ))}
          {special && <span className="-mb-px flex h-10 shrink-0 items-center gap-1.5 border-b-2 border-accent px-2.5 text-[13.5px] font-semibold">{special}<button type="button" aria-label={t("Clear")} onClick={() => useStore.setState({ filter: "all" })}><X size={14} /></button></span>}
        </nav>

        {chosen.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-accent-soft py-1.5 pr-1.5 pl-3 text-accent-ink animate-fade">
            <Checkbox label={t("Select all")} on={chosen.length === shown.length} some={chosen.length < shown.length} onChange={(v) => useStore.setState({ selected: new Set(v ? shown.map((d) => d.id) : []) })} />
            <b className="mr-auto font-semibold">{t("{n} selected", { n: chosen.length })}</b>
            <IconButton icon={Play} label={t("Start")} onClick={() => void attempt(() => api.start(chosen))} />
            <IconButton icon={Pause} label={t("Pause")} onClick={() => void attempt(() => api.pause(chosen))} />
            <IconButton icon={Trash2} label={t("Remove")} onClick={() => useStore.setState({ removing: chosen })} />
            <MenuButton icon={MoreHorizontal} label={t("More")} items={() => menuFor(chosen)} />
            <IconButton icon={X} label={t("Clear selection")} onClick={() => useStore.setState({ selected: new Set() })} />
          </div>
        )}

        {shown.length ? (
          <List
            rows={shown}
            render={(d) => (
              <DownloadRow
                d={d} live={live[d.id]} missing={missing.has(d.id)} selected={selected.has(d.id)} choosing={chosen.length > 0} open={d.id === detail}
                onPick={(e) => pick(d.id, e.shiftKey)} onOpen={() => useStore.setState({ detail: d.id === detail ? null : d.id })}
              />
            )}
          />
        ) : query || filter !== "all" ? (
          <Empty icon={SearchX} title={t("Nothing here")} text={query ? t("No download matches “{query}”.", { query }) : t("No downloads in this list right now.")}>
            <Button onClick={() => useStore.setState({ query: "", filter: "all" })}>{t("Show all downloads")}</Button>
          </Empty>
        ) : (
          <Empty icon={Inbox} title={t("No downloads yet")} text={t("Paste a link to a file or a video and it will show up here.")}>
            <Button kind="primary" icon={Plus} onClick={() => openAdd()}>{t("Add download")}</Button>
          </Empty>
        )}
      </div>
      {open && (wide ? (
        <aside className="w-[372px] shrink-0 border-l border-line bg-surface animate-fade">
          <DetailPanel key={open.id} d={open} live={live[open.id]} missing={missing.has(open.id)} onClose={closeDetail} />
        </aside>
      ) : (
        <Dialog title={t("Details")} onClose={closeDetail} width={460}>
          <DetailPanel key={open.id} d={open} live={live[open.id]} missing={missing.has(open.id)} />
        </Dialog>
      ))}
    </div>
  );
}

/** Draws only the rows on screen, so ten thousand downloads scroll like ten. */
function List({ rows, render }: { rows: Download[]; render: (d: Download) => React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 900 });
  const H = 76;
  useEffect(() => {
    const el = box.current!;
    const read = () => setView({ top: el.scrollTop, height: el.clientHeight });
    const size = new ResizeObserver(read);
    size.observe(el);
    el.addEventListener("scroll", read, { passive: true });
    return () => { size.disconnect(); el.removeEventListener("scroll", read); };
  }, []);
  const from = Math.max(0, Math.floor(view.top / H) - 4);
  const to = Math.min(rows.length, Math.ceil((view.top + view.height) / H) + 4);
  return (
    <div ref={box} role="table" aria-rowcount={rows.length} aria-label={count(rows.length, "1 download", "{n} downloads")} className="min-h-0 flex-1 overflow-y-auto pt-1.5">
      <div className="relative max-md:mb-24" style={{ height: rows.length * H + 12 }}>
        {rows.slice(from, to).map((d, i) => (
          <div key={d.id} className="absolute inset-x-0 border-b border-line/70 py-0.5 last:border-0" style={{ top: (from + i) * H, height: H }}>{render(d)}</div>
        ))}
      </div>
    </div>
  );
}
