import { Arrive } from "./motion";

/** Every one of these was really tried with this version. */
const NAMES = ["YouTube", "Facebook", "Instagram", "TikTok", "X", "Vimeo", "Dailymotion", "SoundCloud", "TED", "Internet Archive"];

export const Sites = () => (
  <Arrive className="border-y border-line py-8">
    <p className="text-[15px] leading-6 text-ink-3">Tried with this version</p>
    <ul aria-label="Sites whose videos were tried with Baaz" className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-[clamp(1.125rem,1.7vw,1.375rem)] leading-8 font-medium text-ink-2">
      {NAMES.map((n) => <li key={n}>{n}</li>)}
    </ul>
  </Arrive>
);
