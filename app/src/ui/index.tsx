import clsx from "clsx";
import { Check, ChevronDown, Loader2, Minus, Plus, X, type LucideIcon } from "lucide-react";
import {
  useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { t } from "../lib/i18n";

// ------------------------------------------------------------------- buttons

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: "primary" | "plain" | "quiet" | "danger";
  size?: "s" | "m" | "l";
  icon?: LucideIcon;
  busy?: boolean;
};

export function Button({ kind = "plain", size = "m", icon: Icon, busy, className, children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={rest.disabled || busy}
      className={clsx(
        "inline-flex shrink-0 items-center justify-center gap-2 rounded-control font-semibold whitespace-nowrap transition-[background,transform,opacity] active:scale-[0.98] disabled:opacity-45 disabled:active:scale-100",
        { s: "h-8 px-4 text-[13px]", m: "h-10 px-4 max-md:h-12", l: "h-12 px-6 text-[15px]" }[size],
        {
          primary: "bg-primary text-on-primary hover:bg-primary-hover",
          plain: "border border-line bg-control text-ink shadow-[inset_0_1px_0_var(--shine)] hover:border-line-strong",
          quiet: "text-ink-2 hover:bg-hover hover:text-ink",
          danger: "bg-bad text-bg hover:opacity-90",
        }[kind],
        className,
      )}
    >
      {busy ? <Loader2 size={17} className="animate-spin" /> : Icon && <Icon size={size === "s" ? 16 : 18} strokeWidth={2} />}
      {children}
    </button>
  );
}

export function IconButton({
  icon: Icon, label, active, solid, size = 36, className, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; active?: boolean; solid?: boolean; size?: number }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      {...rest}
      style={{ width: size, height: size }}
      className={clsx(
        "inline-grid shrink-0 place-items-center rounded-control transition-colors disabled:opacity-35 pointer-coarse:min-h-12 pointer-coarse:min-w-12",
        active ? "bg-accent-soft text-accent-ink" : "text-ink-2 hover:bg-hover hover:text-ink",
        className,
      )}
    >
      <Icon size={18} fill={solid ? "currentColor" : "none"} />
    </button>
  );
}

// -------------------------------------------------------------------- fields

export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={clsx("min-w-0", className)}>
      <label htmlFor={id} className="mb-2 block text-[13px] font-medium text-ink-2">{label}</label>
      {children(id)}
      {error ? <p role="alert" className="mt-2 text-[13px] text-bad">{error}</p> : hint && <p className="mt-2 text-[13px] text-ink-3">{hint}</p>}
    </div>
  );
}

const box =
  "w-full min-w-0 rounded-control border border-line-strong bg-control px-4 text-ink placeholder:text-ink-3 outline-none transition-[border,box-shadow] focus:border-accent focus:ring-3 focus:ring-accent/25 disabled:opacity-50";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input autoComplete="off" autoCorrect="off" spellCheck={false} {...rest} className={clsx(box, "h-10 max-md:h-12", className)} />;
}

export function TextArea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea autoComplete="off" spellCheck={false} {...rest} className={clsx(box, "resize-none py-2 leading-relaxed", className)} />;
}

export function Select<T extends string>({ value, options, onChange, className, ...rest }: {
  value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; className?: string; id?: string; "aria-label"?: string; disabled?: boolean;
}) {
  return (
    <div className={clsx("relative", className)}>
      <select {...rest} value={value} onChange={(e) => onChange(e.target.value as T)} className={clsx(box, "h-10 appearance-none pr-9 max-md:h-12")}>
        {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-3" />
    </div>
  );
}

/** A number with − and + buttons; typing commits on blur or Enter. */
export function Stepper({ value, min, max, step = 1, onChange, unit, label, id }: {
  value: number; min: number; max: number; step?: number; onChange: (n: number) => void; unit?: string; label?: string; id?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const put = (n: number) => {
    const v = Math.min(max, Math.max(min, Number.isFinite(n) ? n : value));
    setText(String(v));
    if (v !== value) onChange(v);
  };
  const side = "grid h-full w-9 shrink-0 place-items-center text-ink-2 hover:bg-hover disabled:opacity-35 pointer-coarse:w-12";
  return (
    <div className="inline-flex h-10 items-center overflow-hidden rounded-control border border-line-strong bg-control focus-within:border-accent max-md:h-12">
      <button type="button" className={side} aria-label={t("Less")} disabled={value <= min} onClick={() => put(value - step)}><Minus size={15} /></button>
      <input
        id={id} aria-label={label} inputMode="numeric" value={text}
        onChange={(e) => setText(e.target.value.replace(/[^\d]/g, ""))}
        onBlur={() => put(parseInt(text, 10))}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="nums h-full w-12 bg-transparent text-center font-semibold outline-none"
      />
      {unit && <span className="pr-1 text-[13px] text-ink-3">{unit}</span>}
      <button type="button" className={side} aria-label={t("More")} disabled={value >= max} onClick={() => put(value + step)}><Plus size={15} /></button>
    </div>
  );
}

/** Speeds are typed in the unit people see everywhere else. */
export function SpeedInput({ value, onChange, id, label }: { value: number; onChange: (bytes: number) => void; id?: string; label?: string }) {
  const big = value >= 1024 * 1024;
  const [unit, setUnit] = useState(big || !value ? 1024 * 1024 : 1024);
  const [text, setText] = useState(value ? String(+(value / unit).toFixed(2)) : "");
  useEffect(() => setText(value ? String(+(value / unit).toFixed(2)) : ""), [value, unit]);
  const commit = () => onChange(Math.round((parseFloat(text) || 0) * unit));
  return (
    <div className="flex w-60 max-w-full gap-2">
      <Input id={id} aria-label={label} inputMode="decimal" className="nums" value={text} placeholder={t("No limit")}
        onChange={(e) => setText(e.target.value.replace(/[^\d.]/g, ""))} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />
      <Select className="w-24 shrink-0" aria-label={t("Unit")} value={String(unit)} onChange={(u) => setUnit(+u)} options={[["1024", "KB/s"], [String(1024 * 1024), "MB/s"]]} />
    </div>
  );
}

export function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className="group inline-grid shrink-0 place-items-center disabled:opacity-40 pointer-coarse:min-h-12 pointer-coarse:min-w-12"
    >
      <span className={clsx("flex h-6 w-10 items-center rounded-full p-0.5 transition-colors", on ? "bg-accent" : "bg-line-strong")}>
        <span className={clsx("grid size-5 place-items-center rounded-full transition-transform", on ? "translate-x-4 bg-on-accent text-accent" : "bg-white")}>
          {on && <Check size={12} strokeWidth={3.5} />}
        </span>
      </span>
    </button>
  );
}

export function Checkbox({ on, onChange, label, some }: { on: boolean; onChange: (v: boolean) => void; label: string; some?: boolean }) {
  return (
    <button
      type="button" role="checkbox" aria-checked={some ? "mixed" : on} aria-label={label}
      onClick={(e) => { e.stopPropagation(); onChange(!on); }}
      className="inline-grid shrink-0 place-items-center p-1 pointer-coarse:min-h-12 pointer-coarse:min-w-12"
    >
      <span className={clsx("grid size-5 place-items-center rounded-md border-[1.5px] transition-colors", on || some ? "border-accent bg-accent text-on-accent" : "border-line-strong bg-control")}>
        {some ? <Minus size={13} strokeWidth={3.5} /> : on && <Check size={13} strokeWidth={3.5} />}
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, className }: {
  value: T; options: readonly (readonly [T, ReactNode])[]; onChange: (v: T) => void; label: string; className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx("inline-flex rounded-control bg-track p-1", className)}>
      {options.map(([v, text]) => (
        <button
          key={v} type="button" role="radio" aria-checked={v === value} onClick={() => onChange(v)}
          className={clsx(
            "inline-flex h-8 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-[13px] font-semibold whitespace-nowrap transition-colors pointer-coarse:h-10",
            v === value ? "bg-segment text-ink shadow-[0_1px_3px_rgb(0_0_0/14%)]" : "text-ink-2 hover:text-ink",
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------- dialogs

/** Is this used with a finger, so that a text field would open a keyboard? */
export const byTouch = () => document.documentElement.hasAttribute("data-touch") || matchMedia("(pointer: coarse)").matches;

/** A centred window on desktops and a sheet from the bottom on phones. */
export function Dialog({ title, onClose, children, footer, width = 520 }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // Straight to the first field, but do not pop up a phone's keyboard.
    if (!byTouch()) d.querySelector<HTMLElement>("input:not([type=checkbox]),textarea")?.focus();
    return () => d.close();
  }, []);
  return createPortal(
    <dialog
      ref={ref} aria-labelledby={heading}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
      style={{ maxWidth: `min(${width}px, calc(100vw - 2rem))` }}
      className="m-auto max-h-[min(88dvh,820px)] w-full flex-col overflow-hidden rounded-3xl glass-high animate-rise open:flex max-md:mt-auto max-md:mb-0 max-md:max-w-none! max-md:rounded-b-none max-md:animate-sheet"
    >
      <header className="flex items-center gap-4 pt-6 pr-4 pb-4 pl-6">
        <h2 id={heading} className="min-w-0 flex-1 truncate text-xl leading-6 font-semibold tracking-tight">{title}</h2>
        <IconButton icon={X} label={t("Close")} onClick={onClose} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{children}</div>
      {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-6 py-4 max-md:pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</footer>}
    </dialog>,
    document.body,
  );
}

// --------------------------------------------------------------------- menus

export type MenuItem = { label: string; icon?: LucideIcon; run: () => void; danger?: boolean; off?: boolean; checked?: boolean } | "line";

export function Menu({ at, items, onClose }: { at: { x: number; y: number }; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y, ready: false });
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(at.x, innerWidth - r.width - 8)),
      top: Math.max(8, at.y + r.height > innerHeight - 8 ? at.y - r.height : at.y),
      ready: true,
    });
    ref.current!.querySelector<HTMLElement>("[role^=menuitem]:not(:disabled)")?.focus({ preventScroll: true });
  }, [at.x, at.y]);
  useEffect(() => {
    const away = (e: Event) => !ref.current?.contains(e.target as Node) && onClose();
    addEventListener("pointerdown", away, true);
    addEventListener("resize", onClose);
    addEventListener("wheel", away, { capture: true, passive: true });
    return () => {
      removeEventListener("pointerdown", away, true);
      removeEventListener("resize", onClose);
      removeEventListener("wheel", away, true);
    };
  }, [onClose]);
  const keys = (e: React.KeyboardEvent) => {
    const all = [...ref.current!.querySelectorAll<HTMLElement>("[role^=menuitem]:not(:disabled)")];
    const i = all.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") all[(i + 1) % all.length]?.focus();
    else if (e.key === "ArrowUp") all[(i - 1 + all.length) % all.length]?.focus();
    else if (e.key === "Escape" || e.key === "Tab") onClose();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  // Inside an open dialog the menu must live in it, or it would sit behind.
  const host = document.querySelector("dialog[open]") ?? document.body;
  return createPortal(
    <div
      ref={ref} role="menu" onKeyDown={keys} style={{ left: pos.left, top: pos.top, opacity: pos.ready ? 1 : 0 }}
      className="fixed z-50 max-h-[70dvh] min-w-52 overflow-y-auto rounded-2xl glass-high p-2"
    >
      {items.map((m, i) =>
        m === "line" ? <div key={i} role="separator" className="my-2 h-px bg-line" /> : (
          <button
            key={i} type="button" role={m.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={m.checked} disabled={m.off}
            onClick={(e) => { e.stopPropagation(); onClose(); m.run(); }}
            className={clsx("flex h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] font-medium outline-none focus-visible:bg-hover hover:bg-hover disabled:opacity-40 pointer-coarse:h-12", m.danger ? "text-bad" : "text-ink")}
          >
            {m.icon ? <m.icon size={16} className={m.danger ? "" : "text-ink-3"} /> : <span className="w-4">{m.checked && <Check size={16} />}</span>}
            <span className="flex-1">{m.label}</span>
            {m.icon && m.checked && <Check size={15} />}
          </button>
        ),
      )}
    </div>,
    host,
  );
}

export function MenuButton({ icon, label, items, className, size }: { icon: LucideIcon; label: string; items: () => MenuItem[]; className?: string; size?: number }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <IconButton
        icon={icon} label={label} size={size} className={className} aria-haspopup="menu" aria-expanded={!!at}
        onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.right - 208, y: r.bottom + 4 }); }}
      />
      {at && <Menu at={at} items={items()} onClose={() => setAt(null)} />}
    </>
  );
}

// ---------------------------------------------------------------------- bits

export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center px-6 py-16 text-center">
      <span className="mb-6 grid size-16 place-items-center rounded-2xl glass text-ink-2"><Icon size={24} strokeWidth={1.75} /></span>
      <h3 className="text-lg leading-6 font-semibold">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-ink-2">{text}</p>}
      {children && <div className="mt-6 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

export function Note({ tone = "plain", icon: Icon, children }: { tone?: "plain" | "warn" | "bad" | "good"; icon?: LucideIcon; children: ReactNode }) {
  return (
    <div className={clsx("flex items-start gap-2 rounded-2xl px-4 py-4 text-[13px]", {
      plain: "bg-surface-2 text-ink-2", warn: "bg-accent-soft text-accent-ink", bad: "bg-bad-soft text-bad", good: "bg-accent-soft text-accent-ink",
    }[tone])}>
      {Icon && <Icon size={17} className="mt-1 shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function Page({ title, actions, children, wide }: { title: string; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="h-full overflow-y-auto">
      <div className={clsx("mx-auto px-8 pt-8 pb-16 max-md:px-4 max-md:pt-4 max-md:pb-32", wide ? "max-w-6xl" : "max-w-4xl")}>
        <header className={clsx("mb-6 flex min-h-10 flex-wrap items-center gap-4", !actions && "max-md:contents")}>
          <h1 className="min-w-0 flex-1 text-[28px] leading-8 font-semibold tracking-tight max-md:sr-only">{title}</h1>
          {actions}
        </header>
        {children}
      </div>
    </div>
  );
}

export const card = "rounded-card glass";
