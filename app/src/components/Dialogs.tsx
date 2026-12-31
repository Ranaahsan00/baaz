import { CheckCircle2, Download, Globe2, Link2, Power, Trash2, X, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/bridge";
import { isLink } from "../lib/format";
import { count, language, t } from "../lib/i18n";
import { attempt, dismiss, saveSettings, toast, useStore } from "../lib/store";
import { Button, Dialog, Field, Input, Segmented } from "../ui";
import { AddForm } from "./AddForm";
import { Wing } from "./Wing";

export function Dialogs() {
  const s = useStore();
  if (s.power) return <PowerDialog />;
  if (s.pair) return <PairDialog />;
  if (!s.settings.welcomed) return <Welcome />;
  if (s.removing) return <RemoveDialog ids={s.removing} />;
  if (s.relinking) return <RelinkDialog id={s.relinking} />;
  if (s.adding) {
    return (
      <Dialog title={t("Add download")} onClose={() => useStore.setState({ adding: null })} width={600}>
        <AddForm
          text={s.adding.text} source={s.adding.source}
          onDone={(list) => {
            useStore.setState({ adding: null });
            if (!list) return;
            void attempt(async () => {
              const ids = await api.add(list);
              if (ids.length < list.length) toast(count(list.length - ids.length, "1 link was skipped", "{n} links were skipped"), "bad");
              else if (list.length > 1) toast(t("{n} downloads added", { n: ids.length }), "good");
            });
          }}
        />
      </Dialog>
    );
  }
  return null;
}

function RemoveDialog({ ids }: { ids: string[] }) {
  const { downloads, missing } = useStore();
  const close = () => useStore.setState({ removing: null });
  const list = ids.map((id) => downloads[id]).filter(Boolean);
  const files = list.filter((d) => d.status === "completed" && !missing.has(d.id)).length;
  const remove = (withFiles: boolean) => {
    close();
    void attempt(() => api.remove(ids, withFiles));
  };
  return (
    <Dialog
      title={list.length === 1 ? t("Remove this download?") : t("Remove {n} downloads?", { n: list.length })} onClose={close} width={460}
      footer={
        <>
          <Button kind="quiet" onClick={close} className="mr-auto">{t("Cancel")}</Button>
          {files > 0 && <Button kind="danger" icon={Trash2} onClick={() => remove(true)}>{count(files, "Also delete the file", "Also delete {n} files")}</Button>}
          <Button kind="primary" autoFocus onClick={() => remove(false)}>{t("Remove from list")}</Button>
        </>
      }
    >
      <p className="font-semibold break-words">{list.slice(0, 3).map((d) => d.name).join(", ")}{list.length > 3 && ` ${t("and {n} more", { n: list.length - 3 })}`}</p>
      <p className="mt-2 text-ink-2">
        {files > 0 ? t("Finished files stay on your disk unless you delete them too.") : t("The part already downloaded will be deleted.")}
        {files > 0 && !useStore.getState().platform.mobile && ` ${t("Deleted files go to the recycle bin.")}`}
      </p>
    </Dialog>
  );
}

function RelinkDialog({ id }: { id: string }) {
  const [url, setUrl] = useState("");
  const close = () => useStore.setState({ relinking: null });
  const good = isLink(url);
  return (
    <Dialog
      title={t("Use a new link")} onClose={close}
      footer={
        <>
          <Button kind="quiet" onClick={close} className="mr-auto">{t("Cancel")}</Button>
          <Button kind="primary" icon={Link2} disabled={!good} onClick={() => { close(); void attempt(() => api.relink(id, url.trim())); }}>{t("Continue download")}</Button>
        </>
      }
    >
      <p className="mb-4 text-ink-2">{t("Some links expire. Open the page again, copy the new link to the same file, and Baaz carries on from where it stopped.")}</p>
      <Field label={t("New link")}>{(i) => <Input id={i} autoFocus value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} />}</Field>
    </Dialog>
  );
}

function PairDialog() {
  const pair = useStore((s) => s.pair)!;
  const answer = (allow: boolean) => {
    useStore.setState({ pair: null });
    void attempt(() => api.answerPair(pair.id, allow), allow ? t("{name} is connected", { name: pair.name }) : undefined);
  };
  return (
    <Dialog
      title={t("Connect {name}?", { name: pair.name })} onClose={() => answer(false)} width={440}
      footer={
        <>
          <Button kind="quiet" onClick={() => answer(false)} className="mr-auto">{t("Do not allow")}</Button>
          <Button kind="primary" icon={Globe2} autoFocus onClick={() => answer(true)}>{t("Allow")}</Button>
        </>
      }
    >
      <p className="text-ink-2">{t("The Baaz extension wants to send downloads to this app. The extension shows the same code:")}</p>
      <p className="nums my-6 text-center text-5xl font-semibold tracking-[0.18em]">{pair.code}</p>
      <p className="text-[13px] text-ink-3">{t("If you did not click Connect in your browser just now, do not allow it.")}</p>
    </Dialog>
  );
}

function PowerDialog() {
  const power = useStore((s) => s.power)!;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(i);
  }, []);
  const left = Math.max(0, Math.ceil((power.until - now) / 1000));
  const stop = () => { useStore.setState({ power: null }); void attempt(() => api.power("cancel")); };
  const text = { shutdown: t("The computer shuts down"), sleep: t("The computer goes to sleep"), quit: t("Baaz closes"), nothing: "" }[power.action];
  return (
    <Dialog title={t("The queue has finished")} onClose={stop} width={420} footer={<Button kind="primary" size="l" autoFocus icon={X} onClick={stop} className="w-full">{t("Cancel")}</Button>}>
      <div className="flex items-center gap-4 py-2">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-track text-ink"><Power size={26} /></span>
        <p className="text-[15px]">{text}<br /><b className="figure text-2xl font-semibold">{t("in {n} seconds", { n: left })}</b></p>
      </div>
    </Dialog>
  );
}

function Welcome() {
  const { settings, platform } = useStore();
  const finish = () => void saveSettings({ welcomed: true });
  return (
    <Dialog title={t("Welcome to Baaz")} onClose={finish} width={560} footer={<Button kind="primary" size="l" onClick={finish} className="w-full">{t("Start downloading")}</Button>}>
      <div className="grid place-items-center rounded-2xl bg-[radial-gradient(70%_120%_at_50%_100%,var(--light-1),transparent)] px-6 pt-8 pb-6 shadow-[inset_0_0_0_1px_var(--line)]"><Wing className="h-36" fill={Array.from({ length: 16 }, (_, i) => Math.max(0.12, 1 - i * 0.055))} label="" /></div>
      <p className="mt-4 text-ink-2">{t("Baaz fetches files over many connections at once, keeps going after a power cut, and lets you pick the quality of a video.")}</p>
      <div className="mt-6 grid gap-6">
        <Row label={t("Language")}>
          <Segmented label={t("Language")} value={language()} onChange={(v) => void saveSettings({ language: v })} options={[["en", "English"], ["ur", "Roman Urdu"]]} />
        </Row>
        <Row label={t("Look")}>
          <Segmented label={t("Look")} value={settings.theme} onChange={(theme) => void saveSettings({ theme })} options={[["system", t("Automatic")], ["light", t("Light")], ["dark", t("Dark")]]} />
        </Row>
        {!platform.mobile && (
          <Field label={t("Save files in")}>
            {(id) => (
              <div className="flex gap-2">
                <Input id={id} readOnly value={settings.downloadDir} />
                <Button onClick={() => void api.pickFolder(settings.downloadDir).then((dir) => { if (dir) void saveSettings({ downloadDir: dir }); })}>{t("Change")}</Button>
              </div>
            )}
          </Field>
        )}
      </div>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{label}</span>{children}</div>;
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const Icon = { good: CheckCircle2, bad: XCircle, plain: Download };
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed right-6 bottom-6 z-40 grid w-[min(400px,calc(100vw-2rem))] gap-2 max-md:right-4 max-md:bottom-28">
      {toasts.map((x) => {
        const I = Icon[x.tone];
        return (
          <div key={x.id} className="pointer-events-auto flex items-center gap-4 rounded-2xl glass-high py-2 pr-2 pl-4 animate-rise">
            <I size={18} className={{ good: "text-accent", bad: "text-bad", plain: "text-ink-2" }[x.tone]} />
            <span className="min-w-0 flex-1 text-[13.5px] break-words">{x.text}</span>
            {x.action && <button type="button" className="h-10 rounded-lg px-4 font-semibold text-accent hover:bg-hover" onClick={() => { x.action!.run(); dismiss(x.id); }}>{x.action.label}</button>}
            <button type="button" aria-label={t("Close")} className="grid size-10 place-items-center rounded-lg text-ink-2 hover:bg-hover" onClick={() => dismiss(x.id)}><X size={16} /></button>
          </div>
        );
      })}
    </div>
  );
}
