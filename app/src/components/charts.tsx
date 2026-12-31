import clsx from "clsx";
import { memo, useMemo, useRef, useState } from "react";
import { bytes } from "../lib/format";
import { count, language, t } from "../lib/i18n";
import type { Progress } from "../lib/progress";
import type { Stats } from "../lib/types";

/** Where in the file the bytes already are, drawn as one thin bar. */
export function SegmentBar({ p, tone = "live", className }: { p: Progress; tone?: "live" | "idle" | "bad"; className?: string }) {
  const colour = tone === "bad" ? "var(--bad)" : tone === "idle" ? "var(--ink-3)" : "var(--chart)";
  const image = useMemo(() => {
    if (!p.total) return "none";
    const stops: string[] = [];
    const at = (n: number) => `${((n / p.total!) * 100).toFixed(2)}%`;
    let last = 0;
    for (const [from, to] of [...p.segments].sort((a, b) => a[0] - b[0])) {
      if (to <= from) continue;
      stops.push(`transparent ${at(last)} ${at(from)}`, `${colour} ${at(from)} ${at(to)}`);
      last = to;
    }
    stops.push(`transparent ${at(last)} 100%`);
    return `linear-gradient(to right, ${stops.join(",")})`;
  }, [p.segments, p.total, colour]);
  const unknown = p.part === null && tone === "live";
  return (
    <div
      role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.part === null ? undefined : Math.round(p.part * 100)}
      className={clsx("relative h-1 overflow-hidden rounded-full bg-track", className)}
      style={{ backgroundImage: image }}
    >
      {unknown && <span className="absolute inset-y-0 w-1/3 animate-sweep rounded-full bg-chart" />}
    </div>
  );
}

const nice = (max: number) => {
  const MB = 1024 * 1024;
  for (const n of [0.25, 0.5, 1, 2, 4, 8, 12, 16, 24, 32, 48, 64, 96, 128, 256, 512, 1024]) if (n * MB >= max) return n * MB;
  return max;
};

/** Speed over the last minute. */
export const SpeedChart = memo(function SpeedChart({ log, className }: { log: number[]; className?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const top = nice(Math.max(...log) * 1.08);
  const n = log.length - 1;
  const y = (v: number) => 100 - (v / top) * 100;
  const line = log.map((v, i) => `${i ? "L" : "M"}${((i / n) * 1000).toFixed(1)} ${y(v).toFixed(2)}`).join("");
  const move = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n, Math.round(((x - r.left) / r.width) * n))));
  };
  return (
    <div className={clsx("flex gap-4", className)}>
      <div
        ref={ref} className="relative min-w-0 flex-1" onPointerMove={(e) => move(e.clientX)} onPointerLeave={() => setAt(null)}
        role="img" aria-label={t("Speed over the last minute, now {speed} per second", { speed: bytes(log[n]) })}
      >
        {[0, 50, 100].map((g) => <span key={g} className="absolute inset-x-0 h-px bg-track" style={{ top: `${g}%` }} />)}
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <defs><linearGradient id="speed" x2="0" y2="1"><stop stopColor="var(--chart)" stopOpacity={0.32} /><stop offset="1" stopColor="var(--chart)" stopOpacity={0} /></linearGradient></defs>
          <path d={`${line}L1000 100L0 100Z`} fill="url(#speed)" />
          <path d={line} fill="none" stroke="var(--chart)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {at !== null && (
          <>
            <span className="absolute inset-y-0 w-px bg-line-strong" style={{ left: `${(at / n) * 100}%` }} />
            <span className="absolute size-3 -translate-1/2 rounded-full bg-chart ring-2 ring-sheet" style={{ left: `${(at / n) * 100}%`, top: `${y(log[at])}%` }} />
            <span
              className="nums pointer-events-none absolute bottom-full z-10 mb-2 rounded-lg bg-ink px-2 py-1 text-xs font-semibold whitespace-nowrap text-bg"
              style={{ left: `${(at / n) * 100}%`, transform: `translateX(${at > n / 2 ? "-100%" : "0"})` }}
            >
              {bytes(log[at])}/s <span className="font-normal opacity-65">{at === n ? t("now") : t("{n} s ago", { n: Math.round((n - at) / 2) })}</span>
            </span>
          </>
        )}
      </div>
      <div className="nums flex w-14 shrink-0 flex-col justify-between text-[11px] leading-none text-ink-3">
        <span>{bytes(top, 0)}/s</span>
        <span>0</span>
      </div>
    </div>
  );
});

/** Data received per day: one hue, thin bars, values on hover. */
export function DayBars({ days, className }: { days: Stats["days"]; className?: string }) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(...days.map((d) => d.bytes), 1);
  const name = (date: string, long = false) =>
    new Date(`${date}T12:00`).toLocaleDateString(language() === "ur" ? "en-PK" : undefined, long ? { weekday: "short", day: "numeric", month: "short" } : { day: "numeric", month: "short" });
  return (
    <figure className={className}>
      <div className="relative flex h-32 items-end gap-1 border-b border-line" onPointerLeave={() => setAt(null)}>
        {days.map((d, i) => (
          <div
            key={d.date} tabIndex={0} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onPointerEnter={() => setAt(i)}
            aria-label={`${name(d.date, true)}: ${bytes(d.bytes)}`} role="img" className="group flex h-full flex-1 items-end justify-center rounded-t-md outline-offset-0"
          >
            <span
              className={clsx("w-full max-w-6 rounded-t transition-opacity", d.bytes ? "bg-chart" : "bg-track", at !== null && at !== i && "opacity-45")}
              style={{ height: d.bytes ? `${Math.max(3, (d.bytes / top) * 100)}%` : 2 }}
            />
          </div>
        ))}
        {at !== null && (
          <div
            className="nums pointer-events-none absolute bottom-full z-10 mb-1 rounded-lg bg-ink px-2 py-2 text-xs whitespace-nowrap text-bg"
            style={{ left: `${((at + 0.5) / days.length) * 100}%`, transform: `translateX(-${(at / (days.length - 1)) * 100}%)` }}
          >
            <b>{bytes(days[at].bytes)}</b> · {count(days[at].files, "1 file", "{n} files")}
            <div className="opacity-70">{name(days[at].date, true)}</div>
          </div>
        )}
      </div>
      <figcaption className="mt-2 flex justify-between text-xs text-ink-3">
        <span>{name(days[0].date)}</span>
        <span>{t("Today")}</span>
      </figcaption>
    </figure>
  );
}
