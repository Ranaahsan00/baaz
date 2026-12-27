"use client";

import { ArrowRight } from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { amber } from "@/lib/looks";
import type { Offer, Os } from "@/lib/site";
import { DropIcon } from "./DropIcon";
import { snap } from "./motion";

type Visitor = Os | "ios";

function detect(): Visitor {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  if (/mac/i.test(ua)) return "mac";
  if (/linux|cros/i.test(ua)) return "linux";
  return "windows";
}

const never = () => () => {};
export const useOs = (): Visitor => useSyncExternalStore(never, detect, () => "windows");

const NAMES: Record<Os, string> = { windows: "Windows", mac: "Mac", linux: "Linux", android: "Android" };

/** Fetches the right file for this visitor, then shows how to install it. */
export function DownloadButton({ main, small, words = { get: "Download for", ios: "See where Baaz runs" } }: {
  main: Record<Os, Offer>; small?: boolean; words?: { get: string; ios: string };
}) {
  const os = useOs();
  const router = useRouter();
  const look = `${amber} ${small ? "h-11 px-5 text-[15px]" : "h-16 px-7 text-lg max-sm:w-full max-sm:px-4 max-[339px]:gap-2 max-[339px]:text-[16px] max-[299px]:text-[15px]"}`;
  if (os === "ios") return <Link href="/#devices" data-dive className={look}>{words.ios} <ArrowRight size={small ? 17 : 20} /></Link>;
  const { href, size } = main[os];
  const direct = href.startsWith("http");
  return (
    <m.a href={href} data-dive className={look} whileHover="drop" whileFocus="drop" whileTap={{ scale: 0.96 }} transition={snap} onClick={() => direct && setTimeout(() => router.push(`/download/${os}#install`), 900)}>
      <DropIcon size={small ? 17 : 21} />
      <span>{words.get} {NAMES[os]}</span>
      {size && !small && <span className="nums text-[15px] font-medium opacity-70 max-[339px]:hidden">{size}</span>}
    </m.a>
  );
}
