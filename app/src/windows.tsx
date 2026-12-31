import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { AddForm } from "./components/AddForm";
import { SegmentBar } from "./components/charts";
import { api } from "./lib/bridge";
import { bytes } from "./lib/format";
import { t } from "./lib/i18n";
import { progressOf } from "./lib/progress";
import { takeText, useStore } from "./lib/store";
import type { NewDownload, Probe } from "./lib/types";

/** The small window that opens when the browser hands over a download. */
export function Prompt({ id }: { id: string }) {
  const [given, setGiven] = useState<{ download: NewDownload; probe: Probe } | null>(null);
  useEffect(() => {
    void api.promptGet(id).then(setGiven, () => void api.promptAnswer(id, null));
  }, [id]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => e.key === "Escape" && void api.promptAnswer(id, null);
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  }, [id]);
  return (
    <div className="flex h-full flex-col overflow-y-auto [--foot:var(--bg)] [background:radial-gradient(28rem_20rem_at_100%_0,var(--light-1),transparent_72%),var(--bg)] p-6">
      <div className="mb-4 flex items-center gap-2">
        <img src="./mark.svg" alt="" width={26} height={26} />
        <h1 className="text-lg leading-6 font-semibold tracking-tight">{t("Download this file?")}</h1>
      </div>
      {given ? <AddForm text="" source="browser" given={given} onDone={(list) => void api.promptAnswer(id, list?.[0] ?? null)} /> : <Loader2 className="m-auto animate-spin text-ink-3" />}
    </div>
  );
}

/** The floating window: speed at a glance, and a place to drop links on. */
export function Mini() {
  const { speed, live, downloads } = useStore();
  const [over, setOver] = useState(false);
  const items = Object.values(live);
  const p = items[0] && downloads[items[0].id] ? progressOf(downloads[items[0].id], items[0]) : null;
  return (
    <div
      data-tauri-drag-region onDoubleClick={() => void api.showMain()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const text = e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain");
        if (/https?:\/\//i.test(text)) { takeText(text); void api.showMain(); }
      }}
      className={`flex h-full items-center gap-2 px-4 ${over ? "bg-[color-mix(in_srgb,var(--accent)_24%,var(--bg))]" : "[background:radial-gradient(12rem_6rem_at_100%_0,var(--light-1),transparent),var(--bg)]"}`}
    >
      <img src="./mark.svg" alt="" width={26} height={26} className="pointer-events-none" />
      <div className="pointer-events-none min-w-0 flex-1">
        <b className="nums block text-[15px] leading-5 font-semibold">{over ? t("Drop it") : speed ? `${bytes(speed)}/s` : "Baaz"}</b>
        {p ? <SegmentBar p={p} className="h-1! bg-track!" /> : <span className="block text-[11px] leading-3.5 text-ink-2">{t("Drop links here")}</span>}
      </div>
    </div>
  );
}
