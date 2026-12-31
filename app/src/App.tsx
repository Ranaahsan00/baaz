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
    clsx("flex h-10 w-full items-center gap-4 rounded-control px-4 text-left font-semibold transition-colors", on ? "bg-control text-ink shadow-[inset_0_1px_0_var(--shine),0_0_0_1px_var(--line)] [&>svg]:text-accent" : "text-ink-2 hover:bg-hover hover:text-ink");
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-line bg-surface-2 px-4 py-6 max-md:hidden">
      <div className="flex items-center gap-2 px-2 pb-6">
        <Mark size={32} />
        <span className="text-xl font-semibold tracking-tight">Baaz</span>
      </div>
      <nav aria-label={t("Main")} className="grid gap-1">
        {(Object.keys(VIEWS) as View[]).map((v) => {
          const { title, icon: Icon } = VIEWS[v];
          const on = view === v && !(v === "downloads" && filter.startsWith("c:"));
          return (
            <button key={v} type="button" aria-current={on ? "page" : undefined} onClick={() => go(v, v === "downloads" ? "all" : undefined)} className={item(on)}>
              <Icon size={18} /> <span className="flex-1">{t(title)}</span>
              {v === "downloads" && active > 0 && <span className={clsx("nums rounded-full px-2 text-xs leading-5", "bg-accent-soft font-semibold text-accent-ink")}>{active}</span>}
            </button>
          );
        })}
      </nav>
      <h2 className="mt-6 mb-2 px-4 text-xs leading-4 font-medium text-ink-3">{t("Categories")}</h2>
      <nav aria-label={t("Categories")} className="-mr-1 grid min-h-0 content-start gap-1 overflow-y-auto pr-1">
        {settings.categories.map((c) => {
          const Icon = categoryIcon(c.id);
          const n = list.filter((d) => d.category === c.id).length;
          const on = view === "downloads" && filter === `c:${c.id}`;
          return (
            <button
              key={c.id} type="button" aria-current={on || undefined} onClick={() => go("downloads", `c:${c.id}`)}
              className={clsx("flex h-10 items-center gap-4 rounded-control px-4 text-left text-[13px] font-medium", on ? "bg-control text-ink" : "text-ink-2 hover:bg-hover hover:text-ink")}
            >
              <span className="grid w-[18px] place-items-center"><Icon size={16} /></span> <span className="min-w-0 flex-1 truncate">{categoryName(c)}</span>
              {n > 0 && <span className="nums text-xs text-ink-3">{n}</span>}
            </button>
          );
        })}
      </nav>
      <div className="mt-auto grid gap-1 border-t border-line pt-4">
        <div className="flex items-center gap-4 px-4 py-2">
          <Gauge size={17} className={settings.speedLimitOn ? "text-accent" : "text-ink-2"} />
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => { openSettings("speed"); go("settings"); }}>
            <span className="block text-[13px] font-semibold">{t("Speed limit")}</span>
            <span className="nums block text-xs text-ink-2">{settings.speedLimitOn ? `${bytes(settings.speedLimit)}/s` : speed ? `${t("Off")} · ${bytes(speed)}/s` : t("Off")}</span>
          </button>
          <Switch label={t("Speed limit")} on={settings.speedLimitOn} onChange={(on) => void saveSettings({ speedLimitOn: on })} />
        </div>
        {!platform.mobile && (
          <button type="button" onClick={() => { openSettings("browser"); go("settings"); }} className="flex items-center gap-4 rounded-control px-4 py-2 text-left text-[13px] text-ink-2 hover:bg-hover hover:text-ink">
            <span className="grid w-[17px] place-items-center"><span className={clsx("size-2 rounded-full", link.browsers.length ? "bg-accent shadow-[0_0_0_4px_var(--accent-soft)]" : "bg-ink-3")} /></span>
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
    <header className="safe-top md:hidden">
      <div className="flex h-14 items-center gap-2 px-4">
        <Mark size={28} />
        <b className="flex-1 text-lg font-semibold tracking-tight">{view === "home" ? "Baaz" : t(VIEWS[view].title)}</b>
        {speed > 0 && <span className="nums rounded-full bg-accent-soft px-2 py-1 text-xs leading-4 font-semibold text-accent-ink">{bytes(speed)}/s</span>}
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
      <button type="button" aria-current={on ? "page" : undefined} onClick={() => go(v, v === "downloads" ? "all" : undefined)} className={clsx("relative grid h-18 place-items-center content-center text-[11px] leading-4 font-medium", on ? "text-ink" : "text-ink-3")}>
        <span className={clsx("grid h-8 w-14 place-items-center rounded-full", on && "bg-accent-soft text-accent-ink")}><Icon size={20} /></span>
        {label}
        {v === "downloads" && active > 0 && <span className="nums absolute top-2 right-[calc(50%-28px)] grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] leading-none font-semibold text-on-accent">{active}</span>}
      </button>
    );
  };
  const inMore = view === "grabber" || view === "queues" || view === "settings";
  return (
    <nav aria-label={t("Main")} className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-sheet/80 backdrop-blur-2xl backdrop-saturate-150 md:hidden">
      <div className="grid grid-cols-5 items-center">
        {tab("home", t("Home"))}
        {tab("downloads", t("Downloads"))}
        <button type="button" aria-label={t("Add download")} onClick={() => openAdd()} className="mx-auto grid size-14 place-items-center rounded-full bg-primary text-on-primary shadow-card transition-transform active:scale-95"><Plus size={24} strokeWidth={2} /></button>
        {tab("video", t("Video"))}
        <button type="button" aria-expanded={more} onClick={() => setMore(true)} className={clsx("grid h-18 place-items-center content-center text-[11px] leading-4 font-medium", inMore ? "text-ink" : "text-ink-3")}>
          <span className={clsx("grid h-8 w-14 place-items-center rounded-full", inMore && "bg-accent-soft text-accent-ink")}><MenuIcon size={20} /></span>
          {t("More")}
        </button>
      </div>
      {more && (
        <Dialog title={t("More")} onClose={() => setMore(false)}>
          <div className="-mx-2 grid pb-4">
            {(["queues", "grabber", "settings"] as View[]).map((v) => {
              const { title, icon: Icon } = VIEWS[v];
              return (
                <button key={v} type="button" onClick={() => { setMore(false); go(v); }} className="flex h-14 items-center gap-4 rounded-2xl px-4 text-left text-base font-semibold hover:bg-hover">
                  <span className="grid size-10 place-items-center rounded-control bg-track text-ink"><Icon size={20} /></span>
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
