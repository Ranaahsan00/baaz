export const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export function bytes(n: number | null | undefined): string {
  if (n == null) return "";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1000 && i < 4) {
    n /= 1024;
    i++;
  }
  return `${n < 10 && i ? n.toFixed(1) : Math.round(n)} ${units[i]}`;
}

export const extOf = (name: string) => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? "";

export function nameFromUrl(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
  } catch {
    return "";
  }
}

/** Sites whose own page link gives every quality. */
const VIDEO_SITES =
  /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|facebook\.com|fb\.watch|instagram\.com|tiktok\.com|twitter\.com|x\.com|dailymotion\.com|twitch\.tv|soundcloud\.com|reddit\.com|bilibili\.com|vk\.com|ok\.ru|rumble\.com|odysee\.com|streamable\.com|ted\.com|bandcamp\.com|mixcloud\.com|pinterest\.com|linkedin\.com|9gag\.com|imgur\.com|bbc\.co\.uk|cnn\.com|aljazeera\.com|archive\.org)$/;
export const isVideoSite = (url: string) => VIDEO_SITES.test(host(url));

/** Chrome's store does not allow extensions that save YouTube videos. */
declare const __STORE__: boolean;
export const forbidden = (url: string) => __STORE__ && /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host(url));
