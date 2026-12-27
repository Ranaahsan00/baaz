export const NAME = "Baaz";
export const REPO = process.env.BAAZ_REPO ?? "";
export const SITE = process.env.BAAZ_SITE ?? "";
export const SOURCE = REPO ? `https://github.com/${REPO}` : "";
export const DESCRIPTION =
  "Baaz is a free, open-source download manager for Windows, Mac, Linux and Android. Up to 32 connections per file, resume after a power cut, and video quality up to 4K. A modern alternative to IDM.";

export type Os = "windows" | "mac" | "linux" | "android";

export interface Package {
  /** The name the file has in every release, so links never change. */
  file: string;
  label: string;
  note: string;
  /** Not in every release, so it is offered only when it is known to be there. */
  maybe?: boolean;
  /** Offered only where this better one is missing. */
  instead?: string;
}

export const PACKAGES: Record<Os, Package[]> = {
  windows: [
    { file: "Baaz-Windows-Setup.exe", label: "Installer", note: "Windows 10 and 11, 64-bit" },
    { file: "Baaz-Windows-Portable.exe", label: "Portable", note: "One file, no installation" },
  ],
  mac: [{ file: "Baaz-Mac.dmg", label: "DMG", note: "macOS 12 or newer, Apple and Intel chips" }],
  linux: [
    { file: "Baaz-Linux.AppImage", label: "AppImage", note: "Any distribution, 64-bit" },
    { file: "Baaz-Linux.deb", label: "DEB", note: "Ubuntu, Debian, Mint" },
    { file: "Baaz-Linux.rpm", label: "RPM", note: "Fedora, openSUSE" },
    { file: "Baaz-Linux-ARM.deb", label: "DEB for ARM", note: "Raspberry Pi OS 64-bit, Ubuntu on ARM" },
  ],
  android: [
    { file: "Baaz-Android.apk", label: "APK", note: "Android 7 or newer, 64-bit phones" },
    { file: "Baaz-Android-32bit.apk", label: "APK for older phones", note: "32-bit phones" },
  ],
};

export const EXTENSIONS: Package[] = [
  { file: "Baaz-Extension-Chrome.zip", label: "Chrome, Edge, Brave, Opera", note: "Version 119 or newer" },
  { file: "Baaz-Extension-Firefox.xpi", label: "Firefox", note: "Version 128 or newer", maybe: true },
  { file: "Baaz-Extension-Firefox.zip", label: "Firefox, to try", note: "Version 128 or newer, see below", instead: "Baaz-Extension-Firefox.xpi" },
];

export const OS_NAMES: Record<Os, string> = { windows: "Windows", mac: "Mac", linux: "Linux", android: "Android" };

export interface Release {
  version: string;
  date: string;
  notes: string;
  url: string;
  sizes: Record<string, number>;
}

/** "none": nothing is published yet. "unknown": GitHub did not answer; the
 *  links still work because the names of the files never change. */
export type Published = { state: "none" | "unknown"; list: [] } | { state: "ready"; list: [Release, ...Release[]] };

export async function published(): Promise<Published> {
  if (!REPO) return { state: "none", list: [] };
  try {
    const token = process.env.GITHUB_TOKEN;
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": NAME, ...(token && { Authorization: `Bearer ${token}` }) },
      next: { revalidate: 1800 },
    });
    if (r.status === 404) return { state: "none", list: [] };
    if (!r.ok) return { state: "unknown", list: [] };
    const all = (await r.json()) as {
      tag_name: string; published_at: string; body: string | null; html_url: string; draft: boolean; prerelease: boolean;
      assets: { name: string; size: number }[];
    }[];
    const [first, ...rest] = all.filter((x) => !x.draft && !x.prerelease).map((x): Release => ({
      version: x.tag_name.replace(/^v/, ""),
      date: x.published_at,
      notes: x.body ?? "",
      url: x.html_url,
      sizes: Object.fromEntries(x.assets.map((a) => [a.name, a.size])),
    }));
    return first ? { state: "ready", list: [first, ...rest] } : { state: "none", list: [] };
  } catch {
    return { state: "unknown", list: [] };
  }
}

export interface Offer extends Package {
  href: string;
  size?: string;
}

/** The packages with links, as far as the newest release has them. */
export function offers(list: Package[], p: Published): Offer[] {
  const sizes = p.list[0]?.sizes;
  const there = list.filter((x) => (sizes ? x.file in sizes : !x.maybe));
  return there.filter((x) => !there.some((y) => y.file === x.instead)).map((x) => ({
    ...x,
    href: p.state === "none" ? "/download#soon" : `${SOURCE}/releases/latest/download/${x.file}`,
    size: sizes && megabytes(sizes[x.file]!),
  }));
}

export const megabytes = (n: number) => `${n < 1e7 ? (n / 1e6).toFixed(1) : Math.round(n / 1e6)} MB`;
