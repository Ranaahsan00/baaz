import clsx from "clsx";
import { AlertTriangle, ArrowRight, Captions, ClipboardPaste, Download, FileVideo2, ListVideo, Loader2, Music, Radio, Video as VideoIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, toFault } from "../lib/bridge";
import { bytes, clock, host, isLink } from "../lib/format";
import { count, faultText, t } from "../lib/i18n";
import { attempt, go, openAdd, toast, useStore, videoSelector } from "../lib/store";
import type { Choice, Fault, MediaInfo, MediaOutput, NewDownload } from "../lib/types";
import { Button, Checkbox, Empty, Field, Input, Note, Page, Segmented, Select, card } from "../ui";

export function Video() {
  const { videoUrl, tools } = useStore();
  const [url, setUrl] = useState(videoUrl);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<MediaInfo | null>(null);
  const [fault, setFault] = useState<Fault | null>(null);
  const ask = useRef(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!busy) return;
    const timer = setTimeout(() => setSlow(true), 12_000);
    return () => clearTimeout(timer);
  }, [busy, url]);

  const look = async (link: string, playlist = false) => {
    const mine = ++ask.current;
    setBusy(true);
    setInfo(null);
    setFault(null);
    try {
      const m = await api.media(link, playlist);
      if (mine === ask.current) setInfo(m);
    } catch (e) {
      const f = toFault(e);
      if (mine === ask.current && f.code !== "cancelled") setFault(f);
    } finally {
      if (mine === ask.current) setBusy(false);
    }
  };
  useEffect(() => {
    if (!videoUrl) return;
    setUrl(videoUrl);
    void look(videoUrl);
    useStore.setState({ videoUrl: "" });
  }, [videoUrl]);
  useEffect(() => () => {
    ask.current++;
    void api.cancelLookup();
  }, []);

  const submit = async () => {
    const link = url.trim() || (await api.clipboard()).trim();
    if (!isLink(link)) return toast(t("Copy the link of a video first."), "bad");
    setUrl(link);
    void look(link);
  };
  const installing = tools.filter((x) => x.progress !== null);
  const progress = tools.length ? tools.reduce((a, x) => a + (x.progress ?? (x.version ? 1 : 0)), 0) / tools.length : 0;

  return (
    <Page title={t("Video and music")}>
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="flex gap-2 max-sm:flex-col">
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={t("Paste the link of a video, song or playlist")} aria-label={t("Video link")} inputMode="url" className="h-12! rounded-xl! text-[15px]" />
        <Button type="submit" kind="primary" size="l" icon={url.trim() ? ArrowRight : ClipboardPaste} disabled={busy} className="rounded-xl">{url.trim() ? t("Show qualities") : t("Paste")}</Button>
      </form>

      <div className="mt-5">
        {busy && (
          <div className={`${card} p-5`} role="status">
            <div className="flex items-center gap-3">
              <Loader2 size={20} className="shrink-0 animate-spin text-accent-ink" />
              <div className="min-w-0 flex-1">
                <b className="font-semibold">{installing.length ? t("Getting the free video tools, only needed once") : t("Asking {site} for the qualities", { site: host(url) })}</b>
                <p className="text-[13px] text-ink-2">{installing.length ? `${Math.round(progress * 100)}%` : slow ? t("Still working on it. Some videos need up to a minute.") : t("This takes a few seconds.")}</p>
              </div>
              <Button size="s" onClick={() => { ask.current++; setBusy(false); void api.cancelLookup(); }}>{t("Stop")}</Button>
            </div>
            {installing.length > 0 && <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-track"><span className="block h-full rounded-full bg-chart transition-[width]" style={{ width: `${progress * 100}%` }} /></div>}
          </div>
        )}
        {fault && (
          <Note tone="bad" icon={AlertTriangle}>
            <b className="font-semibold">{t("The video could not be read")}</b>
            <p>{faultText(fault)}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button size="s" onClick={() => void look(url.trim())}>{t("Try again")}</Button>
              <Button size="s" onClick={() => openAdd(url.trim())}>{t("Download as a normal file")}</Button>
            </div>
          </Note>
        )}
        {info?.playlist ? <PlaylistCard key={info.url} info={info} /> : info && <VideoCard key={info.url} info={info} onList={/[?&]list=/.test(info.url) ? () => void look(info.url, true) : undefined} />}
        {!busy && !fault && !info && (
          <Empty icon={FileVideo2} title={t("Every quality, one list")} text={t("Paste a link and choose 4K, 1080p, 720p or just the sound as MP3. Works with YouTube, Facebook, Instagram, TikTok, Vimeo and over a thousand other sites.")} />
        )}
      </div>
      {!busy && !info && <p className="mt-6 text-center text-[13px] text-ink-3">{t("Only download what you are allowed to keep: your own videos, free licences, or with the owner’s permission.")}</p>}
    </Page>
  );
}

const spec = (info: MediaInfo, c: { selector: string; label: string; output: MediaOutput }, subtitles: string[] = []): NewDownload["media"] => ({
  selector: c.selector, quality: c.label, output: c.output, thumbnail: info.thumbnail, duration: info.duration, site: info.site, artist: info.author, subtitles,
});

function VideoCard({ info, onList }: { info: MediaInfo; onList?: () => void }) {
  const { settings } = useStore();
  const [kind, setKind] = useState<"video" | "audio">(info.videos.length ? "video" : "audio");
  const start = useMemo(() => info.videos.find((c) => (c.height ?? 0) <= settings.videoHeight) ?? info.videos.at(-1), [info, settings.videoHeight]);
  const [video, setVideo] = useState(start?.id);
  const [audio, setAudio] = useState((info.audios.find((a) => a.id === `mp3-${settings.audioKbps}`) ?? info.audios[0])?.id);
  const [title, setTitle] = useState(info.title);
  const [subs, setSubs] = useState<Set<string>>(new Set());
  const list = kind === "video" ? info.videos : info.audios;
  const picked = list.find((c) => c.id === (kind === "video" ? video : audio)) ?? list[0];

  const add = async (paused: boolean) => {
    if (!picked) return;
    const ids = await attempt(() => api.add([{
      url: info.url, page: info.url, name: `${title.trim() || info.title}.${picked.ext}`, total: picked.size, paused, source: "manual",
      media: spec(info, picked, kind === "video" ? [...subs] : []),
    }]));
    if (ids?.length) toast(t("{quality} is on its way", { quality: picked.label }), "good", { label: t("Show"), run: () => go("downloads", "all") });
  };

  if (info.direct && !info.videos.length && !info.audios.length) {
    return <Note icon={VideoIcon}>{t("This link is the video file itself.")} <Button size="s" className="ml-2" onClick={() => openAdd(info.url)}>{t("Download")}</Button></Note>;
  }
  return (
    <div className={`${card} overflow-hidden animate-rise`}>
      <div className="flex gap-4 p-5 max-sm:flex-col">
        <div className="relative aspect-video w-60 shrink-0 self-start overflow-hidden rounded-xl bg-night max-sm:w-full">
          {info.thumbnail && <img src={info.thumbnail} alt="" referrerPolicy="no-referrer" className="size-full object-cover" />}
          {!!info.duration && <span className="nums absolute right-2 bottom-2 rounded-md bg-night/90 px-1.5 text-xs leading-5 font-semibold text-night-ink">{clock(info.duration)}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <Field label={t("Save as")}>{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} className="font-semibold" />}</Field>
          <p className="mt-2 truncate text-[13px] text-ink-2">{[info.author, info.site].filter(Boolean).join(" · ")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {info.live && <span className="inline-flex items-center gap-1.5 rounded-full bg-bad-soft px-2.5 py-1 text-xs font-semibold text-bad"><Radio size={13} /> {t("Live: records from now on")}</span>}
            {onList && <Button size="s" icon={ListVideo} onClick={onList}>{t("Get the whole playlist")}</Button>}
          </div>
        </div>
      </div>

      {info.videos.length > 0 && info.audios.length > 0 && (
        <div className="px-5 pb-3">
          <Segmented label={t("Type")} value={kind} onChange={setKind} options={[["video", <><VideoIcon size={15} /> {t("Video")}</>], ["audio", <><Music size={15} /> {t("Only sound")}</>]]} />
        </div>
      )}
      <ul role="radiogroup" aria-label={t("Quality")} className="border-y border-line">
        {list.map((c) => <Quality key={c.id} c={c} on={c === picked} pick={() => (kind === "video" ? setVideo(c.id) : setAudio(c.id))} />)}
      </ul>
      {kind === "video" && info.subtitles.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-5 py-3">
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-2"><Captions size={16} /> {t("Subtitles")}</span>
          {info.subtitles.slice(0, 12).map((s) => (
            <label key={s.lang} className="flex items-center text-[13px]">
              <Checkbox label={s.name} on={subs.has(s.lang)} onChange={(v) => setSubs((o) => { const n = new Set(o); if (v) n.add(s.lang); else n.delete(s.lang); return n; })} />
              {s.name}{s.auto && <span className="text-ink-3">&nbsp;({t("automatic")})</span>}
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2 bg-surface-2 p-4">
        <Button onClick={() => void add(true)}>{t("Later")}</Button>
        <Button kind="primary" size="l" icon={Download} disabled={!picked} onClick={() => void add(false)} className="max-sm:flex-1">
          {t("Download {quality}", { quality: picked?.label ?? "" })}{picked?.size ? ` · ${bytes(picked.size)}` : ""}
        </Button>
      </div>
    </div>
  );
}

function Quality({ c, on, pick }: { c: Choice; on: boolean; pick: () => void }) {
  return (
    <li>
      <button
        type="button" role="radio" aria-checked={on} onClick={pick}
        className={clsx("nums flex h-12 w-full items-center gap-3 border-b border-line px-5 text-left last:border-0 focus-visible:outline-offset-[-3px]", on ? "bg-accent-soft" : "hover:bg-hover")}
      >
        <span className={clsx("grid size-5 shrink-0 place-items-center rounded-full border-[1.5px]", on ? "border-accent bg-accent" : "border-line-strong")}>{on && <span className="size-2 rounded-full bg-on-accent" />}</span>
        <b className="w-20 font-display text-[16px] font-bold">{c.label}</b>
        <span className="flex-1 truncate text-[13px] text-ink-2">{t(c.note)}</span>
        <span className="text-[12.5px] text-ink-3 max-sm:hidden">{c.codec} · {c.ext.toUpperCase()}</span>
        <span className="w-24 text-right font-semibold">{c.size ? `${c.approx ? "≈ " : ""}${bytes(c.size)}` : "–"}</span>
      </button>
    </li>
  );
}

const HEIGHTS = ["2160", "1440", "1080", "720", "480", "360"] as const;

function PlaylistCard({ info }: { info: MediaInfo }) {
  const { settings } = useStore();
  const list = info.playlist!;
  const [off, setOff] = useState<Set<number>>(new Set());
  const [quality, setQuality] = useState<string>(String(settings.videoHeight));
  const chosen = list.items.filter((_, i) => !off.has(i));
  const options = [
    ...HEIGHTS.map((h) => [h, t("Up to {n}p", { n: h })] as const),
    ...["320", "192", "128"].map((k) => [`mp3-${k}`, `MP3 ${k} kbps`] as const),
  ];
  const add = async () => {
    const kbps = quality.startsWith("mp3-") ? +quality.slice(4) : null;
    const container = settings.videoContainer;
    const output: MediaOutput = kbps ? { kind: "audio", format: "mp3", kbps } : { kind: "video", container };
    const ids = await attempt(() => api.add(chosen.map((v) => ({
      url: v.url, page: info.url, name: `${v.title}.${kbps ? "mp3" : container}`, source: "batch" as const,
      media: {
        selector: kbps ? "ba/b" : videoSelector(+quality), quality: kbps ? `MP3 ${kbps}` : `${quality}p`, output,
        thumbnail: v.thumbnail, duration: v.duration, site: info.site, artist: info.author,
      },
    }))));
    if (ids?.length) {
      toast(t("{n} downloads added", { n: ids.length }), "good");
      go("downloads", "all");
    }
  };
  return (
    <div className={`${card} overflow-hidden animate-rise`}>
      <div className="flex flex-wrap items-center gap-3 p-5 pb-4">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-lg font-bold">{list.title}</h2>
          <p className="text-[13px] text-ink-2">{[count(list.count, "1 video", "{n} videos"), info.site].filter(Boolean).join(" · ")}</p>
        </div>
        <Select className="w-44" aria-label={t("Quality")} value={quality} options={options} onChange={setQuality} />
      </div>
      <div className="flex items-center gap-2 border-y border-line bg-surface-2 px-4 py-1">
        <Checkbox label={t("Select all")} on={!off.size} some={off.size > 0 && chosen.length > 0} onChange={(v) => setOff(new Set(v ? [] : list.items.map((_, i) => i)))} />
        <b className="font-semibold">{t("{n} selected", { n: chosen.length })}</b>
      </div>
      <ul className="max-h-[52dvh] overflow-y-auto">
        {list.items.map((v, i) => (
          <li key={i} className="flex items-center gap-3 border-b border-line px-4 py-2 last:border-0">
            <Checkbox label={v.title} on={!off.has(i)} onChange={(on) => setOff((o) => { const n = new Set(o); if (on) n.delete(i); else n.add(i); return n; })} />
            <span className="nums w-6 text-right text-[13px] text-ink-3">{i + 1}</span>
            <span className="h-10 w-18 shrink-0 overflow-hidden rounded-md bg-track">{v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-full object-cover" />}</span>
            <span className="min-w-0 flex-1 truncate font-medium" title={v.title}>{v.title}</span>
            <span className="nums text-[13px] text-ink-3">{clock(v.duration)}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-end border-t border-line bg-surface-2 p-4">
        <Button kind="primary" size="l" icon={Download} disabled={!chosen.length} onClick={() => void add()}>{count(chosen.length, "Download 1 video", "Download {n} videos")}</Button>
      </div>
    </div>
  );
}
