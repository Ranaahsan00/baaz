import clsx from "clsx";
import {
  CheckCircle2, Copy, Download, FolderOpen, Globe2, HardDriveDownload, Info, KeyRound, Loader2, Network, Plus, Puzzle, RefreshCw, SlidersHorizontal, Trash2, Upload, Video, Gauge,
} from "lucide-react";
import { useEffect, useState } from "react";
import { copyText } from "../components/DownloadRow";
import { api } from "../lib/bridge";
import { count, language, t } from "../lib/i18n";
import { attempt, categoryName, saveSettings, toast, useStore } from "../lib/store";
import type { Category, Settings as S } from "../lib/types";
import { Button, Dialog, Field, IconButton, Input, Note, Page, Segmented, Select, SpeedInput, Stepper, Switch, TextArea, card } from "../ui";

type Tab = "general" | "downloads" | "speed" | "browser" | "video" | "network" | "about";
let last: Tab = "general";
export const openSettings = (tab: Tab) => { last = tab; };

export function Settings() {
  const { settings: s, platform } = useStore();
  const [tab, setTab] = useState<Tab>(last);
  useEffect(() => { last = tab; }, [tab]);
  const tabs: [Tab, string, typeof Info][] = [
    ["general", t("General"), SlidersHorizontal],
    ["downloads", t("Downloads"), HardDriveDownload],
    ["speed", t("Speed and data"), Gauge],
    ...(platform.mobile ? [] : [["browser", t("Browser"), Puzzle] as [Tab, string, typeof Info]]),
    ["video", t("Video"), Video],
    ["network", t("Network"), Network],
    ["about", t("Backup and about"), Info],
  ];
  return (
    <Page title={t("Settings")} wide>
      <div className="grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label={t("Settings")} className="flex gap-1 overflow-x-auto [scrollbar-width:none] max-lg:-mx-4 max-lg:px-4 lg:sticky lg:top-0 lg:flex-col lg:self-start">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id} type="button" aria-current={tab === id || undefined} onClick={() => setTab(id)}
              className={clsx("flex h-10 shrink-0 items-center gap-2 rounded-control px-4 text-left font-semibold pointer-coarse:h-12", tab === id ? "bg-control text-ink shadow-[inset_0_1px_0_var(--shine),0_0_0_1px_var(--line)]" : "text-ink-2 hover:bg-hover hover:text-ink")}
            >
              <Icon size={17} /> {label}
            </button>
          ))}
        </nav>
        <div className="grid min-w-0 content-start gap-4">
          {{ general: <General s={s} />, downloads: <Files s={s} />, speed: <Speed s={s} />, browser: <Browser s={s} />, video: <VideoTab s={s} />, network: <Net s={s} />, about: <About /> }[tab]}
        </div>
      </div>
    </Page>
  );
}

function Group({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className={`${card} min-w-0 px-6 py-2`}>
      {title && <h2 className="pt-6 pb-2 text-base leading-6 font-semibold">{title}</h2>}
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}

function Line({ label, hint, children, tall }: { label: string; hint?: string; children?: React.ReactNode; tall?: boolean }) {
  return (
    <div className={clsx("py-4", tall ? "grid gap-2" : "flex flex-wrap items-center justify-between gap-x-5 gap-y-2")}>
      <div className="min-w-0 flex-1 basis-52"><b className="font-semibold">{label}</b>{hint && <p className="text-[13px] text-ink-3">{hint}</p>}</div>
      {children}
    </div>
  );
}

type Bool = { [K in keyof S]: S[K] extends boolean ? K : never }[keyof S];
function Toggle({ s, k, label, hint }: { s: S; k: Bool; label: string; hint?: string }) {
  return <Line label={label} hint={hint}><Switch label={label} on={s[k]} onChange={(v) => void saveSettings({ [k]: v })} /></Line>;
}

function General({ s }: { s: S }) {
  const mobile = useStore((x) => x.platform.mobile);
  return (
    <>
      <Group>
        <Line label={t("Language")}><Segmented label={t("Language")} value={language()} onChange={(v) => void saveSettings({ language: v })} options={[["en", "English"], ["ur", "Roman Urdu"]]} /></Line>
        <Line label={t("Look")}><Segmented label={t("Look")} value={s.theme} onChange={(theme) => void saveSettings({ theme })} options={[["system", t("Automatic")], ["light", t("Light")], ["dark", t("Dark")]]} /></Line>
      </Group>
      <Group>
        <Toggle s={s} k="notify" label={t("Tell me when a download is finished")} />
        <Toggle s={s} k="sound" label={t("Play a short sound")} />
        <Toggle s={s} k="watchClipboard" label={t("Notice copied links")} hint={mobile ? t("When you open Baaz, a link you copied is offered for download.") : t("When you copy a link to a file, Baaz asks if you want it.")} />
      </Group>
      {!mobile && (
        <Group>
          <Toggle s={s} k="autostart" label={t("Start with the computer")} hint={t("Unfinished downloads and schedules continue by themselves.")} />
          <Toggle s={s} k="startHidden" label={t("Start in the background")} />
          <Toggle s={s} k="closeToTray" label={t("Keep running when the window is closed")} />
          <Toggle s={s} k="miniWindow" label={t("Small floating window")} hint={t("Shows the speed and takes links you drop on it.")} />
        </Group>
      )}
    </>
  );
}

function Files({ s }: { s: S }) {
  const { mobile, os } = useStore((x) => x.platform);
  const [editing, setEditing] = useState<Category | null>(null);
  const pick = () => void api.pickFolder(s.downloadDir).then((dir) => { if (dir) void saveSettings({ downloadDir: dir }); });
  return (
    <>
      <Group>
        <Line label={t("Save files in")} tall>
          <div className="flex gap-2"><Input readOnly value={s.downloadDir} aria-label={t("Save files in")} />{!mobile && <Button icon={FolderOpen} onClick={pick}>{t("Change")}</Button>}</div>
        </Line>
        <Toggle s={s} k="categoryDirs" label={t("Sort files into folders")} hint={t("Videos go to Video, songs to Music and so on.")} />
        <Line label={t("If the file already exists")}>
          <Select className="w-56" aria-label={t("If the file already exists")} value={s.onDuplicate} onChange={(onDuplicate) => void saveSettings({ onDuplicate })} options={[["rename", t("Keep both")], ["overwrite", t("Replace the old one")], ["skip", t("Do not download")]]} />
        </Line>
        {(os === "windows" || os === "linux") && <Toggle s={s} k="scanFiles" label={t("Scan finished files for viruses")} hint={t("Uses the protection already on this computer.")} />}
      </Group>
      <Group>
        <Line label={t("Connections per file")} hint={t("8 is right for most. More can be faster on busy servers.")}><Stepper label={t("Connections per file")} min={1} max={32} value={s.connections} onChange={(connections) => void saveSettings({ connections })} /></Line>
        <Line label={t("Files at the same time")}><Stepper label={t("Files at the same time")} min={1} max={32} value={s.maxActive} onChange={(maxActive) => void saveSettings({ maxActive })} /></Line>
        <Line label={t("Tries after a dropped connection")}><Stepper label={t("Tries after a dropped connection")} min={0} max={100} value={s.retries} onChange={(retries) => void saveSettings({ retries })} /></Line>
        <Line label={t("Wait for a silent server")}><Stepper label={t("Wait for a silent server")} min={5} max={300} step={5} unit="s" value={s.timeoutSecs} onChange={(timeoutSecs) => void saveSettings({ timeoutSecs })} /></Line>
      </Group>
      <Group title={t("Categories")}>
        {s.categories.map((c) => (
          <Line key={c.id} label={categoryName(c)} hint={c.exts.length ? c.exts.join(", ") : t("Everything else")}>
            <Button size="s" onClick={() => setEditing(c)}>{t("Edit")}</Button>
          </Line>
        ))}
        <div className="py-4"><Button size="s" icon={Plus} onClick={() => setEditing({ id: "", name: "", exts: [], dir: "", hosts: [] })}>{t("New category")}</Button></div>
      </Group>
      {editing && <CategoryDialog c={editing} s={s} onClose={() => setEditing(null)} />}
    </>
  );
}

function CategoryDialog({ c, s, onClose }: { c: Category; s: S; onClose: () => void }) {
  const mobile = useStore((x) => x.platform.mobile);
  const [name, setName] = useState(c.name);
  const [exts, setExts] = useState(c.exts.join(" "));
  const [hosts, setHosts] = useState(c.hosts.join(" "));
  const [dir, setDir] = useState(c.dir);
  const words = (x: string) => x.split(/[\s,]+/).filter(Boolean);
  const save = () => {
    const next = { ...c, id: c.id || `c${Date.now().toString(36)}`, name: name.trim(), exts: words(exts), hosts: words(hosts), dir };
    const others = s.categories.filter((x) => x.id !== "general");
    const general = s.categories.filter((x) => x.id === "general");
    void saveSettings({ categories: c.id ? s.categories.map((x) => (x.id === c.id ? next : x)) : [...others, next, ...general] });
    onClose();
  };
  return (
    <Dialog
      title={c.id ? categoryName(c) : t("New category")} onClose={onClose} width={480}
      footer={
        <>
          {c.id && c.id !== "general" && <Button kind="quiet" icon={Trash2} className="mr-auto" onClick={() => { void saveSettings({ categories: s.categories.filter((x) => x.id !== c.id) }); onClose(); }}>{t("Delete")}</Button>}
          <Button kind="quiet" onClick={onClose}>{t("Cancel")}</Button>
          <Button kind="primary" disabled={!name.trim()} onClick={save}>{t("Save")}</Button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label={t("Name")}>{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        {c.id !== "general" && <Field label={t("File types")}>{(id) => <TextArea id={id} rows={2} value={exts} placeholder="mp4 mkv webm" onChange={(e) => setExts(e.target.value)} />}</Field>}
        <Field label={t("Always for these websites")}>{(id) => <Input id={id} value={hosts} placeholder="example.com" onChange={(e) => setHosts(e.target.value)} />}</Field>
        {!mobile && (
          <Field label={t("Its own folder")}>
            {(id) => (
              <div className="flex gap-2">
                <Input id={id} value={dir} placeholder={t("Inside the main folder")} onChange={(e) => setDir(e.target.value)} />
                <Button onClick={() => void api.pickFolder(dir || s.downloadDir).then((d) => d && setDir(d))}>{t("Change")}</Button>
              </div>
            )}
          </Field>
        )}
      </div>
    </Dialog>
  );
}

function Speed({ s }: { s: S }) {
  return (
    <>
      <Group>
        <Toggle s={s} k="speedLimitOn" label={t("Limit the speed")} hint={t("Leaves room for calls, games and other people.")} />
        {s.speedLimitOn && <Line label={t("All downloads together")}><SpeedInput label={t("All downloads together")} value={s.speedLimit} onChange={(v) => v && void saveSettings({ speedLimit: v })} /></Line>}
      </Group>
      <Group>
        <Toggle s={s} k="quotaOn" label={t("Limit the data")} hint={t("For internet packages that slow down or charge after some amount.")} />
        {s.quotaOn && (
          <>
            <Line label={t("No more than")}><Stepper label={t("No more than")} min={50} max={1000000} step={100} unit="MB" value={s.quotaMb} onChange={(quotaMb) => void saveSettings({ quotaMb })} /></Line>
            <Line label={t("Within")}><Stepper label={t("Within")} min={1} max={744} unit={t("hours")} value={s.quotaHours} onChange={(quotaHours) => void saveSettings({ quotaHours })} /></Line>
          </>
        )}
      </Group>
    </>
  );
}

function Browser({ s }: { s: S }) {
  const { link, links } = useStore();
  const [kind, setKind] = useState<"chrome" | "firefox">("chrome");
  const [saved, setSaved] = useState<string | null>(null);
  const b = s.browser;
  const save = (x: Partial<S["browser"]>) => void saveSettings({ browser: { ...b, ...x } });
  const step = (n: number, title: string, body: React.ReactNode) => (
    <li key={n} className="flex gap-4 py-4">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-track text-[13px] font-semibold text-ink">{n}</span>
      <div className="min-w-0 flex-1"><b className="font-semibold">{title}</b><div className="mt-1 text-ink-2">{body}</div></div>
    </li>
  );
  const code = (text: string) => <button type="button" onClick={() => void copyText(text)} title={t("Copy")} className="inline-flex items-center gap-2 rounded-md bg-track px-2 py-1 font-mono text-[13px] text-ink select-text">{text} <Copy size={12} /></button>;
  return (
    <>
      <Group title={t("Connected browsers")}>
        {link.browsers.length ? link.browsers.map((x) => (
          <Line key={x.id} label={x.name}>
            <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-accent-ink"><CheckCircle2 size={16} /> {t("Connected")}</span>
            <Button size="s" onClick={() => void attempt(() => api.unpair(x.id))}>{t("Disconnect")}</Button>
          </Line>
        )) : <p className="py-4 text-ink-2">{t("No browser is connected yet. It takes about a minute:")}</p>}
      </Group>
      <Group title={t("Add the extension")}>
        <div className="py-4">
          <Segmented label={t("Browser")} value={kind} onChange={setKind} options={[["chrome", "Chrome, Edge, Brave, Opera"], ["firefox", "Firefox"]]} />
          <ol className="mt-4 divide-y divide-line">
            {kind === "chrome" ? [
              step(1, t("Save the extension on this computer"), <><Button size="s" icon={Puzzle} onClick={() => void attempt(() => api.saveExtension()).then((p) => p && setSaved(p))}>{t("Save extension folder")}</Button>{saved && <p className="mt-2 break-all select-text">{saved}</p>}</>),
              step(2, t("Open the extensions page"), <>{t("Copy this address into the browser:")} {code("chrome://extensions")}</>),
              step(3, t("Turn on Developer mode"), t("The switch is at the top right of that page.")),
              step(4, t("Press “Load unpacked” and choose the folder"), t("It is the folder from step 1.")),
              step(5, t("Click the Baaz icon and press Connect"), t("Allow it here in the app, and you are done.")),
            ] : [
              step(1, t("Get the Firefox extension"), <Button size="s" icon={Download} onClick={() => void api.openUrl(links.site ? `${links.site}/extension` : `https://github.com/${links.repo}/releases/latest`)}>{t("Open the download page")}</Button>),
              step(2, t("Click the Baaz icon and press Connect"), t("Allow it here in the app, and you are done.")),
            ]}
          </ol>
        </div>
      </Group>
      <Group title={t("What Baaz takes over")}>
        <Line label={t("Take downloads from the browser")}><Switch label={t("Take downloads from the browser")} on={b.on} onChange={(on) => save({ on })} /></Line>
        <Line label={t("Ask before each download")} hint={t("Off: files start at once with your usual settings.")}><Switch label={t("Ask before each download")} on={b.ask} onChange={(ask) => save({ ask })} /></Line>
        <Line label={t("Leave small files to the browser")} hint={t("0 takes files of every size.")}><Stepper label={t("Leave small files to the browser")} min={0} max={1000000} step={100} unit="KB" value={b.minKb} onChange={(minKb) => save({ minKb })} /></Line>
        <Line label={t("File types")} hint={t("Downloads with other endings stay in the browser. Empty means everything.")} tall>
          <TextArea aria-label={t("File types")} rows={3} defaultValue={b.exts.join(" ")} onBlur={(e) => save({ exts: e.target.value.split(/[\s,]+/).filter(Boolean) })} />
        </Line>
        <Line label={t("Never on these websites")} tall>
          <Input aria-label={t("Never on these websites")} defaultValue={b.skipHosts.join(" ")} placeholder="bank.example.com" onBlur={(e) => save({ skipHosts: e.target.value.split(/[\s,]+/).filter(Boolean) })} />
        </Line>
      </Group>
    </>
  );
}

const TOOL_NAMES = {
  ytdlp: ["yt-dlp", /* words */ "Finds the qualities" /* end */],
  js: ["Deno", /* words */ "Runs the site’s player code" /* end */],
  ffmpeg: ["FFmpeg", /* words */ "Joins and converts" /* end */],
} as const;

function VideoTab({ s }: { s: S }) {
  const { tools, platform } = useStore();
  const busy = tools.some((x) => x.progress !== null);
  const ready = tools.every((x) => x.version);
  return (
    <>
      <Group>
        <Line label={t("Usual quality")} hint={t("Already chosen when a video opens. You can change it each time.")}>
          <Select className="w-40" aria-label={t("Usual quality")} value={String(s.videoHeight)} onChange={(v) => void saveSettings({ videoHeight: +v })} options={[["2160", "4K"], ["1440", "1440p"], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"]]} />
        </Line>
        <Line label={t("File type")} hint={t("MP4 plays everywhere. MKV can hold every kind of sound and picture.")}>
          <Segmented label={t("File type")} value={s.videoContainer} onChange={(videoContainer) => void saveSettings({ videoContainer })} options={[["mp4", "MP4"], ["mkv", "MKV"]]} />
        </Line>
        <Line label={t("Usual MP3 quality")}>
          <Select className="w-40" aria-label={t("Usual MP3 quality")} value={String(s.audioKbps)} onChange={(v) => void saveSettings({ audioKbps: +v })} options={[["320", "320 kbps"], ["192", "192 kbps"], ["128", "128 kbps"]]} />
        </Line>
      </Group>
      <Group title={t("Free video tools")}>
        {tools.map((x) => (
          <Line key={x.id} label={x.id === "js" && platform.mobile ? "QuickJS" : TOOL_NAMES[x.id][0]} hint={t(TOOL_NAMES[x.id][1])}>
            <span className="nums inline-flex items-center gap-2 text-[13px] text-ink-2">
              {x.progress !== null ? <><Loader2 size={15} className="animate-spin" /> {Math.round(x.progress * 100)}%</> : x.version ? <><CheckCircle2 size={15} className="text-accent-ink" /> {t(x.version)}</> : t("Not installed")}
            </span>
          </Line>
        ))}
        <div className="py-4">
          <Button size="s" icon={ready ? RefreshCw : Download} busy={busy} onClick={() => void attempt(() => api.installTools(), t("The video tools are up to date"))}>{ready ? t("Look for updates") : t("Install now")}</Button>
        </div>
      </Group>
    </>
  );
}

function Net({ s }: { s: S }) {
  const mobile = useStore((x) => x.platform.mobile);
  const [login, setLogin] = useState<{ host: string; user: string; password: string } | null>(null);
  const p = s.proxy;
  const save = (x: Partial<S["proxy"]>) => void saveSettings({ proxy: { ...p, ...x } });
  return (
    <>
      <Group title={t("Website logins")}>
        <p className="py-4 text-[13px] text-ink-3">{mobile ? t("Kept in the app’s private storage.") : t("Passwords are kept in the password store of your computer.")}</p>
        {s.logins.map((l) => (
          <Line key={l.host} label={l.host} hint={l.user}><IconButton icon={Trash2} label={t("Delete")} onClick={() => void attempt(() => api.removeLogin(l.host))} /></Line>
        ))}
        <div className="py-4"><Button size="s" icon={KeyRound} onClick={() => setLogin({ host: "", user: "", password: "" })}>{t("Add login")}</Button></div>
      </Group>
      <Group title={t("Proxy")}>
        <Line label={t("Connect through")}>
          <Select className="w-56" aria-label={t("Proxy")} value={p.mode} onChange={(mode) => save({ mode })} options={[["system", t("Same as the system")], ["none", t("No proxy")], ["manual", t("My own proxy")]]} />
        </Line>
        {p.mode === "manual" && (
          <div className="grid gap-4 py-4 sm:grid-cols-2">
            <Field label={t("Address")} className="sm:col-span-2" hint="http://host:port, socks5://host:port">{(id) => <Input id={id} defaultValue={p.url} onBlur={(e) => save({ url: e.target.value })} />}</Field>
            <Field label={t("Login name")}>{(id) => <Input id={id} defaultValue={p.user} onBlur={(e) => save({ user: e.target.value })} />}</Field>
            <Field label={t("Password")}>{(id) => <Input id={id} type="password" defaultValue={p.password} onBlur={(e) => save({ password: e.target.value })} />}</Field>
            <Field label={t("Not for these addresses")} className="sm:col-span-2">{(id) => <Input id={id} defaultValue={p.bypass} placeholder="localhost, 192.168.0.0/16" onBlur={(e) => save({ bypass: e.target.value })} />}</Field>
          </div>
        )}
      </Group>
      <Group>
        <Line label={t("Browser name sent to servers")} hint={t("Leave empty unless a site asks for a certain browser.")} tall>
          <Input aria-label={t("Browser name sent to servers")} defaultValue={s.userAgent} onBlur={(e) => e.target.value !== s.userAgent && void saveSettings({ userAgent: e.target.value })} />
        </Line>
      </Group>
      {login && (
        <Dialog
          title={t("Add login")} onClose={() => setLogin(null)} width={440}
          footer={
            <>
              <Button kind="quiet" onClick={() => setLogin(null)}>{t("Cancel")}</Button>
              <Button kind="primary" disabled={!login.host.trim() || !login.user.trim()} onClick={() => { const l = login; setLogin(null); void attempt(() => api.saveLogin(l.host.trim(), l.user.trim(), l.password)); }}>{t("Save")}</Button>
            </>
          }
        >
          <div className="grid gap-4">
            <Field label={t("Website")}>{(id) => <Input id={id} autoFocus value={login.host} placeholder="files.example.com" onChange={(e) => setLogin({ ...login, host: e.target.value })} />}</Field>
            <Field label={t("Login name")}>{(id) => <Input id={id} value={login.user} onChange={(e) => setLogin({ ...login, user: e.target.value })} />}</Field>
            <Field label={t("Password")}>{(id) => <Input id={id} type="password" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} />}</Field>
          </div>
        </Dialog>
      )}
    </>
  );
}

function About() {
  const { platform, links, settings: s } = useStore();
  const repo = links.repo && `https://github.com/${links.repo}`;
  const [update, setUpdate] = useState<{ version: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const bring = () => attempt(async () => {
    const text = await api.pickTextFile();
    if (!text) return;
    const list = await api.readList(text);
    if (!list.length) return toast(t("No links were found in that file."), "bad");
    const ids = await api.add(list.map((x) => ({ ...x, paused: true, source: "import" as const })));
    toast(count(ids.length, "1 download added, paused", "{n} downloads added, paused"), "good");
  });
  const check = async () => {
    setBusy(true);
    const u = await attempt(() => api.checkUpdate());
    setBusy(false);
    if (u) setUpdate(u);
    else if (u === null) toast(t("You have the newest version."), "good");
  };
  return (
    <>
      <Group title={t("Backup")}>
        <Line label={t("Bring in a list")} hint={t("From IDM (.ef2), a text file with links, or a Baaz backup.")}><Button size="s" icon={Upload} onClick={() => void bring()}>{t("Choose file")}</Button></Line>
        <Line label={t("Save my list")} hint={t("Without passwords and cookies.")}><Button size="s" icon={Download} onClick={() => void attempt(async () => { if (await api.saveTextFile("baaz-list.json", await api.exportList())) toast(t("Saved"), "good"); })}>{t("Save")}</Button></Line>
      </Group>
      <Group>
        <Line label={`Baaz ${platform.version}`} hint={t("Free and open source, for ever.")}>
          <Button size="s" icon={RefreshCw} busy={busy} onClick={() => void check()}>{t("Look for updates")}</Button>
        </Line>
        {update && <div className="py-4"><Note tone="good" icon={Download}>{t("Version {v} is ready.", { v: update.version })} <Button size="s" className="ml-2" onClick={() => void api.openUrl(update.url)}>{t("Get it")}</Button></Note></div>}
        <Toggle s={s} k="checkUpdates" label={t("Tell me about new versions")} />
        {(links.site || repo) && (
          <div className="flex flex-wrap gap-2 py-4">
            {links.site && <Button size="s" icon={Globe2} onClick={() => void api.openUrl(links.site)}>{t("Website")}</Button>}
            {links.site && <Button size="s" onClick={() => void api.openUrl(`${links.site}/guide`)}>{t("How to use it")}</Button>}
            {repo && <Button size="s" onClick={() => void api.openUrl(repo)}>{t("Source code")}</Button>}
            {repo && <Button size="s" onClick={() => void api.openUrl(`${repo}/issues`)}>{t("Report a problem")}</Button>}
          </div>
        )}
      </Group>
      <p className="px-1 text-[13px] text-ink-3">{t("Baaz uses yt-dlp, FFmpeg, Deno and QuickJS, which are free software by their own authors. Baaz is not connected to Internet Download Manager or Tonec.")}</p>
    </>
  );
}
