"use client";

import { FileInput } from "lucide-react";
import { COMPARISON, type Mark } from "@/content/facts";
import { Arrive } from "./motion";

const SIGNS = ["M7 12h10", "M5 13l4.5 4.5L19 7.5"];

function Cell({ value, strong }: { value: Mark; strong?: boolean }) {
  if (typeof value === "string") return <span className={strong ? "font-semibold" : ""}>{value}</span>;
  return (
    <>
      <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={value ? (strong ? "text-blue" : "text-ink-2") : "text-ink-3"}><path d={SIGNS[+value]} /></svg>
      <span className="sr-only">{value ? "Yes" : "No"}</span>
    </>
  );
}

export function Compare({ short }: { short?: boolean }) {
  return (
    <Arrive amount={0.05} className="glass overflow-hidden rounded-3xl">
      <table className="w-full border-collapse text-left text-[clamp(15px,1.3vw,16px)] leading-6">
        <caption className="sr-only">Baaz and Internet Download Manager compared</caption>
        <thead>
          <tr className="text-[clamp(1.125rem,1.6vw,1.375rem)]">
            <th scope="col" className="w-[44%] p-4 sm:px-8 sm:py-6"><span className="sr-only">Feature</span></th>
            <th scope="col" className="bg-control p-4 font-semibold sm:px-8 sm:py-6">Baaz</th>
            <th scope="col" className="p-4 font-semibold text-ink-3 sm:px-8 sm:py-6">IDM</th>
          </tr>
        </thead>
        <tbody>
          {COMPARISON.filter((r) => !short || r.short).map((r) => (
            <tr key={r.name} className="border-t border-line">
              <th scope="row" className="px-4 py-3 font-medium sm:px-8">{r.name}</th>
              <td className="bg-control px-4 py-3 sm:px-8"><Cell value={r.baaz} strong /></td>
              <td className="px-4 py-3 text-ink-2 sm:px-8"><Cell value={r.idm} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Arrive>
  );
}

/** The list of downloads comes over from IDM. */
export const Moving = ({ className = "" }: { className?: string }) => (
  <p className={`flex items-start gap-4 text-[16px] leading-6 text-ink-2 ${className}`}><FileInput size={24} strokeWidth={1.75} className="shrink-0 text-ink" />Your list comes along: export it in IDM as an .ef2 file and open it in Baaz.</p>
);
