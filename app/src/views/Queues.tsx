import clsx from "clsx";
import { ArrowDown, ArrowUp, CalendarClock, ListOrdered, Play, Plus, Square, Trash2, X } from "lucide-react";
import { useState } from "react";
import { FileIcon } from "../components/FileIcon";
import { api } from "../lib/bridge";
import { bytes } from "../lib/format";
import { count, t } from "../lib/i18n";
import { attempt, isActive, queueName, reorder, useStore } from "../lib/store";
import type { Queue, WhenDone } from "../lib/types";
import { Button, Field, IconButton, Input, Page, Segmented, Select, Stepper, Switch, card } from "../ui";

const DAYS = /* words */ ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]; /* end */

export function Queues() {
  const { queues } = useStore();
  const [name, setName] = useState<string | null>(null);
  const create = () => {
    const n = name?.trim();
    setName(null);
    if (n) void attempt(() => api.saveQueue({
      id: "", name: n, running: false, maxActive: 3, whenDone: "nothing",
      schedule: { on: false, start: "22:00", stop: "", days: Array(7).fill(true), once: false },
    }));
  };
  return (
    <Page title={t("Queues and schedule")} actions={<Button icon={Plus} onClick={() => setName("")}>{t("New queue")}</Button>}>
      <p className="-mt-2 mb-6 text-ink-2 max-md:mt-0">{t("A queue downloads its files one after another. Give it a time and Baaz does the work while you sleep.")}</p>
      {name !== null && (
        <form onSubmit={(e) => { e.preventDefault(); create(); }} className={`${card} mb-4 flex gap-2 p-4`}>
          <Input autoFocus value={name} aria-label={t("Queue name")} placeholder={t("Queue name")} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" kind="primary" disabled={!name.trim()}>{t("Create")}</Button>
          <IconButton icon={X} label={t("Cancel")} onClick={() => setName(null)} />
        </form>
      )}
      <div className="grid gap-4">{queues.map((q) => <QueueCard key={q.id} q={q} />)}</div>
    </Page>
  );
}

function QueueCard({ q }: { q: Queue }) {
  const { downloads, line, platform } = useStore();
  const items = line.map((id) => downloads[id]).filter((d) => d && d.queue === q.id && d.status !== "completed");
  const s = q.schedule;
  const save = (x: Partial<Queue>) => void attempt(() => api.saveQueue({ ...q, ...x }));
  const plan = (x: Partial<Queue["schedule"]>) => save({ schedule: { ...s, ...x } });
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 5);
  const done: [WhenDone, string][] = [["nothing", t("Do nothing")], ["quit", t("Close Baaz")], ["sleep", t("Put the computer to sleep")], ["shutdown", t("Shut the computer down")]];
  return (
    <section className={`${card} p-6 max-sm:p-4`}>
      <header className="flex flex-wrap items-center gap-4">
        <span className={clsx("grid size-12 place-items-center rounded-2xl", q.running ? "bg-accent-soft text-accent-ink" : "bg-track text-ink-2")}>{s.on ? <CalendarClock size={21} /> : <ListOrdered size={21} />}</span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base leading-6 font-semibold">{queueName(q)}</h2>
          <p className="text-[13px] text-ink-2">
            {[q.running ? t("Running") : t("Stopped"), count(items.length, "1 file", "{n} files"), s.on ? (s.stop ? t("from {a} to {b}", { a: s.start, b: s.stop }) : t("starts at {a}", { a: s.start })) : ""].filter(Boolean).join(" · ")}
          </p>
        </div>
        {q.id !== "main" && q.id !== "night" && <IconButton icon={Trash2} label={t("Delete queue")} onClick={() => void attempt(() => api.deleteQueue(q.id))} />}
        {q.running
          ? <Button icon={Square} onClick={() => void attempt(() => api.runQueue(q.id, false))}>{t("Stop")}</Button>
          : <Button kind="primary" icon={Play} onClick={() => void attempt(() => api.runQueue(q.id, true))}>{t("Start")}</Button>}
      </header>

      {items.length > 0 && (
        <ul className="mt-4 overflow-hidden rounded-2xl border border-line">
          {shown.map((d, i) => (
            <li key={d.id} className="flex items-center gap-4 border-b border-line py-2 pr-2 pl-4 last:border-0 max-sm:gap-2 max-sm:pr-1 max-sm:pl-2">
              <FileIcon d={{ ...d, media: null }} size={30} />
              <span className="flex min-w-0 flex-1 items-center gap-4 max-sm:block">
                <span className="block min-w-0 flex-1 truncate font-medium" title={d.name}>{d.name}</span>
                <span className="nums block truncate text-[13px] text-ink-3">{isActive(d) ? t("Downloading") : bytes(d.total)}</span>
              </span>
              <span className="flex shrink-0 gap-4 max-sm:gap-0">
                <IconButton size={32} icon={ArrowUp} label={t("Earlier")} disabled={!i} onClick={() => void reorder(d.id, items[i - 1].id)} />
                <IconButton size={32} icon={ArrowDown} label={t("Later")} disabled={i === items.length - 1} onClick={() => void reorder(d.id, items[i + 2]?.id ?? null)} />
              </span>
            </li>
          ))}
          {items.length > 5 && <li><button type="button" className="h-10 w-full font-semibold text-ink-2 hover:bg-hover" onClick={() => setAll(!all)}>{all ? t("Show less") : t("Show all {n}", { n: items.length })}</button></li>}
        </ul>
      )}

      <div className="mt-6 grid gap-6 border-t border-line pt-6 sm:grid-cols-2">
        <Field label={t("Files at the same time")}>{(id) => <Stepper id={id} min={1} max={16} value={q.maxActive} onChange={(maxActive) => save({ maxActive })} />}</Field>
        {!platform.mobile && <Field label={t("When everything is finished")}>{(id) => <Select id={id} value={q.whenDone} options={done} onChange={(whenDone) => save({ whenDone })} />}</Field>}
      </div>
      <div className="mt-6 flex items-center gap-4">
        <Switch label={t("Run by the clock")} on={s.on} onChange={(on) => plan({ on })} />
        <b className="font-semibold">{t("Run by the clock")}</b>
      </div>
      {s.on && (
        <div className="mt-4 grid gap-4 animate-fade">
          <div className="flex flex-wrap items-end gap-4">
            <Field label={t("Start at")}>{(id) => <Input id={id} type="time" value={s.start} onChange={(e) => e.target.value && plan({ start: e.target.value })} className="w-35!" />}</Field>
            <Field label={t("Stop at")}>{(id) => <Input id={id} type="time" value={s.stop} onChange={(e) => plan({ stop: e.target.value })} className="w-35!" />}</Field>
            {s.stop && <Button kind="quiet" size="s" className="mb-1" onClick={() => plan({ stop: "" })}>{t("Run until finished")}</Button>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {DAYS.map((d, i) => (
              <button
                key={d} type="button" aria-pressed={s.days[i]} onClick={() => plan({ days: s.days.map((x, j) => (j === i ? !x : x)) })}
                className={clsx("h-10 min-w-12 rounded-lg px-2 text-[13px] font-semibold pointer-coarse:h-12", s.days[i] ? "bg-accent-soft text-accent-ink" : "bg-track/60 text-ink-3")}
              >
                {t(d)}
              </button>
            ))}
          </div>
          <Segmented label={t("Repeat")} className="justify-self-start" value={s.once ? "once" : "daily"} onChange={(v) => plan({ once: v === "once" })} options={[["daily", t("Every chosen day")], ["once", t("Only once")]]} />
          {platform.mobile && <p className="text-[13px] text-ink-3">{t("Keep Baaz open in the background so the clock can start it.")}</p>}
        </div>
      )}
    </section>
  );
}
