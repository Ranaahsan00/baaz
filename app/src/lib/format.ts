const UNITS = ["B", "KB", "MB", "GB", "TB"];

export function bytes(n: number | null | undefined, digits?: number): string {
  if (n == null) return "–";
  let i = 0;
  let v = n;
  while (v >= 1000 && i < UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  const d = digits ?? (i < 2 ? 0 : v < 10 ? 2 : v < 100 ? 1 : 0);
  return `${v.toFixed(d)} ${UNITS[i]}`;
}

/** Number and unit apart, for large readouts. */
export function parts(n: number): [string, string] {
  const [a, b] = bytes(n).split(" ");
  return [a, b];
}

export function duration(seconds: number | null | undefined): string {
  if (seconds == null || !isFinite(seconds)) return "–";
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function clock(seconds: number | null | undefined): string {
  if (!seconds) return "";
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60));
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm.padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
}

export function percent(done: number, total: number | null | undefined): number | null {
  if (!total) return null;
  return Math.min(100, (done / total) * 100);
}

export function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function when(ms: number, lang: string): string {
  const d = new Date(ms);
  const locale = lang === "ur" ? "en-PK" : undefined;
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(ms).setHours(0, 0, 0, 0)) / 86_400_000);
  const time = d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  if (days <= 0) return time;
  if (days === 1) return `${lang === "ur" ? "Kal" : "Yesterday"} ${time}`;
  return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: days > 300 ? "numeric" : undefined });
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i > 0 && name.length - i <= 9 ? name.slice(i + 1).toLowerCase() : "";
}

const LINK = /^(https?|ftp):\/\/\S+$/i;
export const isLink = (s: string) => LINK.test(s.trim());

export const hasLink = (text: string) => /\b(https?|ftp):\/\//i.test(text);

/** Links and patterns stay as they are; from any other text only its links. */
export function linksIn(text: string): string {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.every(isLink)) return lines.join("\n");
  const found = [...text.matchAll(/\b(?:https?|ftp):\/\/[^\s<>"'`|\\^{}]+/gi)].map(([link]) => {
    const l = link.replace(/[.,;!?،۔]+$/, "");
    return l.endsWith(")") && !l.includes("(") ? l.slice(0, -1) : l;
  });
  return found.length ? [...new Set(found)].join("\n") : text.trim();
}

/** Sites whose links are pages with a player, so look for qualities at once. */
const VIDEO_SITES =
  /(^|\.)(youtube\.com|youtu\.be|facebook\.com|fb\.watch|instagram\.com|tiktok\.com|x\.com|twitter\.com|vimeo\.com|dailymotion\.com|dai\.ly|twitch\.tv|reddit\.com|soundcloud\.com|bilibili\.com|rumble\.com|pinterest\.com|linkedin\.com|streamable\.com|ted\.com)$/i;
export function isVideoSite(url: string): boolean {
  try {
    const u = new URL(url);
    return VIDEO_SITES.test(u.hostname) && u.pathname.length > 1;
  } catch {
    return false;
  }
}
