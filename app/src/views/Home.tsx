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
      <div className="mx-auto grid max-w-6xl gap-6 px-8 pt-8 pb-16 max-md:gap-4 max-md:px-4 max-md:pt-4 max-md:pb-32">
        <PasteBar />
        <Hero active={active.length} waiting={waiting.filter((d) => d.status === "queued").length} />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] max-md:gap-4">
          <div className="grid min-w-0 gap-6 max-md:gap-4">
            {now.length > 0 && (
              <Section title={t("In progress")} more={() => go("downloads", "active")}>
                {now.map((d) => <div key={d.id} className="h-20"><DownloadRow d={d} live={live[d.id]} missing={false} onOpen={() => show(d.id)} /></div>)}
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
      <header className="flex items-center justify-between py-2 pr-2 pl-4">
        <h2 className="text-base leading-6 font-semibold">{title}</h2>
        <button type="button" onClick={more} className="inline-flex h-10 items-center gap-2 rounded-control px-4 text-[13px] font-medium text-ink-2 hover:bg-hover hover:text-ink">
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
    <section aria-label={t("Right now")} className="@container relative isolate overflow-hidden rounded-card glass">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(60%_110%_at_84%_48%,var(--light-1),transparent_72%)]" />
      <div className="grid items-center gap-x-8 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-x-0 @min-[760px]:grid-cols-[minmax(0,1fr)_minmax(0,410px)] @min-[760px]:gap-x-8">
        <div className="min-w-0 p-8 max-md:p-6">
          <p className="figure flex items-baseline gap-2 font-semibold tracking-[-0.04em]">
            <span className="text-[64px] leading-16 max-md:text-[56px] max-md:leading-14">{active ? value : "0"}</span>
            <span className="text-xl font-medium tracking-tight text-ink-3">{active ? unit : "KB"}/s</span>
          </p>
          <p className="mt-2 min-h-5 text-ink-2">{quotaWait ? t("Data limit reached. Continues in {time}.", { time: duration(quotaWait) }) : line}</p>
          <SpeedChart log={speedLog} className="mt-6 h-20 max-md:mt-4 max-md:h-16" />
          <div className="mt-6 flex flex-wrap gap-2 max-md:mt-4">
            {active || waiting ? (
              <Button size="s" icon={Pause} onClick={() => void attempt(api.pauseAll)}>{t("Pause all")}</Button>
            ) : null}
            {stopped && <Button size="s" icon={Play} onClick={() => void attempt(api.resumeAll)}>{t("Resume all")}</Button>}
          </div>
        </div>
        <div className="relative py-6 pr-6 @min-[760px]:px-8 max-md:order-first max-md:px-8 max-md:pt-4 max-md:pb-0">
          <Wing fill={fill} className="mx-auto w-full max-w-[318px] max-md:max-w-[230px]" label={part === null ? t("No download in progress") : t("{n}% of everything in progress has arrived", { n: Math.floor(part * 100) })} />
          {part !== null && <span className="figure absolute right-8 bottom-8 text-[32px] leading-8 font-semibold tracking-tight max-md:right-6 max-md:bottom-0 max-md:text-2xl">{Math.floor(part * 100)}%</span>}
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
    <section className={`${card} p-6`}>
      <h2 className="text-base leading-6 font-semibold">{t("Last 14 days")}</h2>
      <p className="figure mt-2 mb-8 text-ink-2"><b className="text-[32px] leading-8 font-semibold tracking-tight text-ink">{bytes(recent)}</b></p>
      <DayBars days={stats.days} />
      <dl className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-6">
        {([[t("Since the start"), bytes(stats.totalBytes)], [t("Files"), stats.totalFiles.toLocaleString("en")], [t("Fastest"), `${bytes(stats.topSpeed)}/s`]] as const).map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="truncate text-xs leading-4 text-ink-3">{k}</dt>
            <dd className="nums mt-1 truncate font-semibold">{v}</dd>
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
      <h2 className="text-base leading-6 font-semibold">{t("How it works")}</h2>
      <ol className="mt-4 grid gap-4">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-4">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-track text-[13px] font-semibold text-ink">{i + 1}</span>
            <span><b className="font-semibold">{title}</b><br /><span className="text-ink-2">{text}</span></span>
          </li>
        ))}
      </ol>
      {!mobile && <Button className="mt-6" onClick={() => go("settings")}>{t("Connect the browser")}</Button>}
    </section>
  );
}
