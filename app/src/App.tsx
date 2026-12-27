import clsx from "clsx";
import {
  CalendarClock, ChevronRight, DownloadCloud, Gauge, Home as HomeIcon, Menu as MenuIcon, Plus, SearchCode, Settings as Cog, SquarePlay, type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { categoryIcon } from "./components/FileIcon";
import { Dialogs, Toasts } from "./components/Dialogs";
import { bytes, hasLink } from "./lib/format";
import { t } from "./lib/i18n";
import { categoryName, go, isActive, openAdd, saveSettings, takeText, type View, useStore } from "./lib/store";
import { Dialog, Switch } from "./ui";
import { Downloads } from "./views/Downloads";
import { Grabber } from "./views/Grabber";
import { Home } from "./views/Home";
import { Queues } from "./views/Queues";
import { openSettings, Settings } from "./views/Settings";
import { Video } from "./views/Video";

const VIEWS: Record<View, { title: string; icon: LucideIcon; body: React.ComponentType }> = { /* words */
  home: { title: "Dashboard", icon: HomeIcon, body: Home },
  downloads: { title: "Downloads", icon: DownloadCloud, body: Downloads },
  video: { title: "Video", icon: SquarePlay, body: Video },
  grabber: { title: "Site grabber", icon: SearchCode, body: Grabber },
  queues: { title: "Queues", icon: CalendarClock, body: Queues },
  settings: { title: "Settings", icon: Cog, body: Settings },
  /* end */
};

export function App() {
  const { view, settings } = useStore();
  const Body = VIEWS[view].body;

  useEffect(() => {
    const inField = (e: Event) => !!(e.target as HTMLElement).closest?.("input,textarea,select") || !!document.querySelector("dialog[open]");
    const paste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text") ?? "";
      if (!inField(e) && hasLink(text)) takeText(text);
    };
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "n" && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        openAdd();
      }
    };
    const over = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      const text = e.dataTransfer?.getData("text/uri-list") || e.dataTransfer?.getData("text/plain") || "";
      e.preventDefault();
      if (hasLink(text)) takeText(text);
    };
    addEventListener("paste", paste);
    addEventListener("keydown", keys);
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    return () => {
      removeEventListener("paste", paste);
      removeEventListener("keydown", keys);
      removeEventListener("dragover", over);
      removeEventListener("drop", drop);
    };
  }, []);

  return (
    // A new language means new words everywhere, so draw everything again.
    <div key={settings.language} className="flex h-full max-md:flex-col">
      <Sidebar />
      <TopBar />
      <main className="min-h-0 min-w-0 flex-1"><Body /></main>
      <BottomBar />
      <Dialogs />
      <Toasts />
    </div>
  );
}

function Mark({ size = 30 }: { size?: number }) {
  return <img src="./mark.svg" alt="" width={size} height={size} />;
}

function Sidebar() {
  const { view, filter, downloads, settings, link, platform, speed } = useStore();
  const list = Object.values(downloads);
  const active = list.filter(isActive).length;
  const item = (on: boolean) =>
    clsx("flex h-10 w-full items-center gap-3 rounded-[10px] px-3 text-left font-semibold transition-colors", on ? "bg-accent text-on-accent" : "text-night-ink-2 hover:bg-night-2 hover:text-night-ink");
  return (
    <aside className="flex w-[232px] shrink-0 flex-col bg-night px-3 py-4 text-night-ink max-md:hidden">
      <div className="flex items-center gap-2.5 px-2 pb-4">
        <Mark size={32} />
        <span className="font-display text-[22px] font-bold tracking-tight">Baaz</span>
      </div>
      <nav aria-label={t("Main")} className="grid gap-0.5">
        {(Object.keys(VIEWS) as View[]).map((v) => {
          const { title, icon: Icon } = VIEWS[v];
          const on = view === v && !(v === "downloads" && filter.startsWith("c:"));
          return (
            <button key={v} type="button" aria-current={on ? "page" : undefined} onClick={() => go(v, v === "downloads" ? "all" : undefined)} className={item(on)}>
              <Icon size={18} /> <span className="flex-1">{t(title)}</span>
              {v === "downloads" && active > 0 && <span className={clsx("nums rounded-full px-2 text-xs leading-5", on ? "bg-on-accent/12" : "bg-night-2 text-accent")}>{active}</span>}
            </button>
          );
        })}
      </nav>
      <h2 className="mt-6 mb-1.5 px-3 text-[12.5px] font-semibold text-night-ink-2">{t("Categories")}</h2>
      <nav aria-label={t("Categories")} className="-mr-1 grid min-h-0 content-start gap-0.5 overflow-y-auto pr-1">
        {settings.categories.map((c) => {
          const Icon = categoryIcon(c.id);
          const n = list.filter((d) => d.category === c.id).length;
          const on = view === "downloads" && filter === `c:${c.id}`;
          return (
            <button
              key={c.id} type="button" aria-current={on || undefined} onClick={() => go("downloads", `c:${c.id}`)}
              className={clsx("flex h-9 items-center gap-3 rounded-[10px] px-3 text-left text-[13.5px] font-medium", on ? "bg-night-2 text-night-ink" : "text-night-ink-2 hover:bg-night-2 hover:text-night-ink")}
            >
              <Icon size={16} /> <span className="min-w-0 flex-1 truncate">{categoryName(c)}</span>
              {n > 0 && <span className="nums text-xs opacity-80">{n}</span>}
            </button>
          );
        })}
      </nav>
      <div className="mt-auto grid gap-1 border-t border-night-line pt-3">
        <div className="flex items-center gap-3 px-3 py-1.5">
          <Gauge size={17} className={settings.speedLimitOn ? "text-accent" : "text-night-ink-2"} />
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { openSettings("speed"); go("settings"); }}>
            <span className="block text-[13px] font-semibold">{t("Speed limit")}</span>
            <span className="nums block text-xs text-night-ink-2">{settings.speedLimitOn ? `${bytes(settings.speedLimit)}/s` : speed ? `${t("Off")} · ${bytes(speed)}/s` : t("Off")}</span>
          </button>
          <Switch label={t("Speed limit")} on={settings.speedLimitOn} onChange={(on) => void saveSettings({ speedLimitOn: on })} />
        </div>
        {!platform.mobile && (
          <button type="button" onClick={() => { openSettings("browser"); go("settings"); }} className="flex items-center gap-3 rounded-[10px] px-3 py-2 text-left text-[13px] text-night-ink-2 hover:bg-night-2 hover:text-night-ink">
            <span className="grid w-[17px] place-items-center"><span className={clsx("size-2.5 rounded-full", link.browsers.length ? "bg-[#4cc38a]" : "bg-night-line ring-1 ring-night-ink-2")} /></span>
            {link.browsers.length ? t("{name} connected", { name: link.browsers.map((b) => b.name).join(", ") }) : t("Connect the browser")}
          </button>
        )}
      </div>
    </aside>
  );
}

function TopBar() {
  const { view, speed } = useStore();
  return (
    <header className="safe-top bg-night text-night-ink md:hidden">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <Mark size={28} />
        <b className="flex-1 font-display text-lg font-bold">{view === "home" ? "Baaz" : t(VIEWS[view].title)}</b>
        {speed > 0 && <span className="nums rounded-full bg-night-2 px-2.5 py-1 text-xs font-semibold text-accent">{bytes(speed)}/s</span>}
      </div>
    </header>
  );
}

function BottomBar() {
  const { view, downloads } = useStore();
  const [more, setMore] = useState(false);
  const active = Object.values(downloads).filter(isActive).length;
  const tab = (v: View, label: string) => {
    const Icon = VIEWS[v].icon;
    const on = view === v;
    return (
      <button type="button" aria-current={on ? "page" : undefined} onClick={() => go(v, v === "downloads" ? "all" : undefined)} className={clsx("relative grid h-16 place-items-center content-center gap-1 text-[11.5px] font-semibold", on ? "text-ink" : "text-ink-3")}>
        <span className={clsx("grid h-7 w-14 place-items-center rounded-full", on && "bg-accent text-on-accent")}><Icon size={20} /></span>
        {label}
        {v === "downloads" && active > 0 && <span className="nums absolute top-1.5 right-[calc(50%-26px)] grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] leading-none text-white">{active}</span>}
      </button>
    );
  };
  const inMore = view === "grabber" || view === "queues" || view === "settings";
  return (
    <nav aria-label={t("Main")} className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface md:hidden">
      <div className="grid grid-cols-5 items-center">
        {tab("home", t("Home"))}
        {tab("downloads", t("Downloads"))}
        <button type="button" aria-label={t("Add download")} onClick={() => openAdd()} className="mx-auto -mt-7 grid size-15 place-items-center rounded-full bg-accent text-on-accent shadow-high ring-4 ring-surface active:scale-95"><Plus size={28} strokeWidth={2.4} /></button>
        {tab("video", t("Video"))}
        <button type="button" aria-expanded={more} onClick={() => setMore(true)} className={clsx("grid h-16 place-items-center content-center gap-1 text-[11.5px] font-semibold", inMore ? "text-ink" : "text-ink-3")}>
          <span className={clsx("grid h-7 w-14 place-items-center rounded-full", inMore && "bg-accent text-on-accent")}><MenuIcon size={20} /></span>
          {t("More")}
        </button>
      </div>
      {more && (
        <Dialog title={t("More")} onClose={() => setMore(false)}>
          <div className="-mx-2 grid pb-3">
            {(["queues", "grabber", "settings"] as View[]).map((v) => {
              const { title, icon: Icon } = VIEWS[v];
              return (
                <button key={v} type="button" onClick={() => { setMore(false); go(v); }} className="flex h-14 items-center gap-4 rounded-xl px-3 text-left text-base font-semibold hover:bg-hover">
                  <span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent-ink"><Icon size={20} /></span>
                  <span className="flex-1">{t(title)}</span> <ChevronRight size={18} className="text-ink-3" />
                </button>
              );
            })}
          </div>
        </Dialog>
      )}
    </nav>
  );
}
