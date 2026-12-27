import { ArrowRight, Pause, Play } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DayBars, SpeedChart } from "../components/charts";
import { DownloadRow } from "../components/DownloadRow";
import { PasteBar } from "../components/PasteBar";
import { FEATHER_COUNT, Wing } from "../components/Wing";
import { api } from "../lib/bridge";
import { bytes, duration, parts } from "../lib/format";
import { count, t } from "../lib/i18n";
import { progressOf, slices } from "../lib/progress";
import { attempt, go, isActive, useStore } from "../lib/store";
import type { Stats } from "../lib/types";
import { Button, card } from "../ui";

export function Home() {
  const { downloads, order, live, missing } = useStore();
  const all = useMemo(() => order.map((id) => downloads[id]), [order, downloads]);
  const active = all.filter(isActive);
  const waiting = all.filter((d) => d.status === "queued" || d.status === "paused" || d.status === "failed");
  const recent = useMemo(
    () => all.filter((d) => d.status === "completed").sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, 5),
    [all],
  );
  const now = [...active, ...waiting].slice(0, 5);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-6xl gap-5 px-8 pt-7 pb-14 max-md:gap-4 max-md:px-4 max-md:pt-4 max-md:pb-28">
        <PasteBar />
        <Hero active={active.length} waiting={waiting.filter((d) => d.status === "queued").length} />
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] max-md:gap-4">
          <div className="grid min-w-0 gap-5 max-md:gap-4">
            {now.length > 0 && (
              <Section title={t("In progress")} more={() => go("downloads", "active")}>
                {now.map((d) => <div key={d.id} className="h-[76px]"><DownloadRow d={d} live={live[d.id]} missing={false} onOpen={() => show(d.id)} /></div>)}
              </Section>
            )}
            {recent.length > 0 && (
              <Section title={t("Just finished")} more={() => go("downloads", "done")}>
                {recent.map((d) => <div key={d.id} className="h-16"><DownloadRow d={d} missing={missing.has(d.id)} onOpen={() => show(d.id)} /></div>)}
              </Section>
            )}
            {!now.length && !recent.length && <FirstSteps />}
          </div>
          <Totals finished={recent[0]?.id} />
        </div>
      </div>
    </div>
  );
}

function show(id: string) {
  go("downloads", "all");
  useStore.setState({ detail: id });
}

function Section({ title, more, children }: { title: string; more: () => void; children: React.ReactNode }) {
  return (
    <section className={`${card} min-w-0 p-2`}>
      <header className="flex items-center justify-between py-1.5 pr-1 pl-3">
        <h2 className="font-display text-[17px] font-bold">{title}</h2>
        <button type="button" onClick={more} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-ink-2 hover:bg-hover hover:text-ink">
          {t("See all")} <ArrowRight size={14} />
        </button>
      </header>
      <div role="table" aria-label={title}>{children}</div>
    </section>
  );
}

function Hero({ active, waiting }: { active: number; waiting: number }) {
  const { speed, speedLog, live, downloads, quotaWait } = useStore();
  const [value, unit] = parts(speed);
  const running = Object.values(live);
  const stopped = useMemo(() => Object.values(downloads).some((d) => d.status === "paused" || d.status === "failed"), [downloads]);
  // The wing shows everything in progress as if it were one file.
  const { fill, part, left } = useMemo(() => {
    const items = running.map((l) => progressOf(downloads[l.id], l)).filter((p) => p.total);
    const total = items.reduce((a, p) => a + p.total!, 0);
    if (!total) return { fill: null, part: null, left: null };
    const fill = Array<number>(FEATHER_COUNT).fill(0);
    for (const p of items) slices(p.segments, p.total!, FEATHER_COUNT).forEach((x, i) => (fill[i] += (x * p.total!) / total));
    const done = items.reduce((a, p) => a + p.done, 0);
    return { fill, part: done / total, left: speed > 0 ? (total - done) / speed : null };
  }, [live, downloads, speed]);

  const line = active
    ? [
        count(active, "1 file coming in", "{n} files coming in"),
        waiting ? t("{n} waiting", { n: waiting }) : "",
        left !== null ? t("{time} left", { time: duration(left) }) : "",
      ].filter(Boolean).join(" · ")
    : waiting ? count(waiting, "1 file is waiting for its turn", "{n} files are waiting for their turn") : t("Nothing is downloading. Paste a link above to start.");

  return (
    <section aria-label={t("Right now")} className="@container relative isolate overflow-hidden rounded-[22px] bg-night text-night-ink shadow-card">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(90%_140%_at_85%_20%,#27324b_0%,#1a2132_42%,#121723_78%)]" />
      <div className="grid items-center gap-x-8 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-x-0 @min-[760px]:grid-cols-[minmax(0,1fr)_minmax(0,410px)] @min-[760px]:gap-x-8">
        <div className="min-w-0 p-7 max-md:p-5 max-md:pb-4">
          <p className="nums flex items-baseline gap-2 font-display leading-none font-bold tracking-tight">
            <span className="text-[64px] max-md:text-[52px]">{active ? value : "0"}</span>
            <span className="text-2xl text-night-ink-2">{active ? unit : "KB"}/s</span>
          </p>
          <p className="mt-2 min-h-5 text-night-ink-2">{quotaWait ? t("Data limit reached. Continues in {time}.", { time: duration(quotaWait) }) : line}</p>
          <SpeedChart log={speedLog} className="mt-6 h-20 max-md:mt-4 max-md:h-16" />
          <div className="mt-6 flex flex-wrap gap-2 max-md:mt-4">
            {active || waiting ? (
              <Button size="s" icon={Pause} kind="night" onClick={() => void attempt(api.pauseAll)}>{t("Pause all")}</Button>
            ) : null}
            {stopped && <Button size="s" icon={Play} kind="night" onClick={() => void attempt(api.resumeAll)}>{t("Resume all")}</Button>}
          </div>
        </div>
        <div className="relative py-5 pr-6 @min-[760px]:px-8 max-md:order-first max-md:px-8 max-md:pt-4 max-md:pb-0">
          <Wing fill={fill} className="mx-auto w-full max-w-[318px] max-md:max-w-[230px]" label={part === null ? t("No download in progress") : t("{n}% of everything in progress has arrived", { n: Math.floor(part * 100) })} />
          {part !== null && <span className="nums absolute right-7 bottom-6 font-display text-[34px] leading-none font-bold max-md:right-6 max-md:bottom-1 max-md:text-2xl">{Math.floor(part * 100)}%</span>}
        </div>
      </div>
    </section>
  );
}

function Totals({ finished }: { finished?: string }) {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    void api.stats(14).then(setStats, () => {});
  }, [finished]);
  if (!stats) return null;
  const recent = stats.days.reduce((a, d) => a + d.bytes, 0);
  return (
    <section className={`${card} p-5`}>
      <h2 className="font-display text-[17px] font-bold">{t("Last 14 days")}</h2>
      <p className="nums mt-1 mb-7 text-ink-2"><b className="font-display text-2xl font-bold text-ink">{bytes(recent)}</b></p>
      <DayBars days={stats.days} />
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
        {([[t("Since the start"), bytes(stats.totalBytes)], [t("Files"), stats.totalFiles.toLocaleString("en")], [t("Fastest"), `${bytes(stats.topSpeed)}/s`]] as const).map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="truncate text-[12.5px] text-ink-3">{k}</dt>
            <dd className="nums mt-0.5 truncate font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function FirstSteps() {
  const mobile = useStore((s) => s.platform.mobile);
  const steps = [
    [t("Paste a link"), t("Any file, or a video page like YouTube.")],
    [t("Choose quality and folder"), t("For videos you pick 4K, 1080p, MP3 and so on.")],
    mobile
      ? [t("Or share it to Baaz"), t("In any app tap Share, then choose Baaz.")]
      : [t("Or let the browser do it"), t("With the extension, downloads in Chrome, Edge or Firefox come here by themselves.")],
  ];
  return (
    <section className={`${card} p-6`}>
      <h2 className="font-display text-[17px] font-bold">{t("How it works")}</h2>
      <ol className="mt-4 grid gap-4">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft font-display font-bold text-accent-ink">{i + 1}</span>
            <span><b className="font-semibold">{title}</b><br /><span className="text-ink-2">{text}</span></span>
          </li>
        ))}
      </ol>
      {!mobile && <Button className="mt-5" onClick={() => go("settings")}>{t("Connect the browser")}</Button>}
    </section>
  );
}
