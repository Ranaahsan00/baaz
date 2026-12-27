import { PageEnd, PageHead } from "@/components/Page";
import { page } from "@/lib/seo";

export const metadata = page({
  title: "Terms and licence of Baaz",
  description: "Baaz is free software under the GNU General Public License 3. What you may do with it, what you should not do with it, and the software it builds on.",
  path: "/terms",
});

export default function Terms() {
  return (
    <>
      <PageHead pose="paper" title="Terms and licence." trail={[{ name: "Terms and licence", path: "/terms" }]}>
        <p>In one sentence: use it, share it, change it, and only download what you are allowed to keep.</p>
      </PageHead>
      <div className="wrap prose pt-12 lg:pt-16">
        <h2>The licence</h2>
        <p>Baaz is free software under the <a href="https://www.gnu.org/licenses/gpl-3.0.html">GNU General Public License</a>, version 3 or later. You may use it for any purpose, at home or at work, study how it works, change it and pass it on. If you pass on a changed version, it must be under the same licence, with its source code.</p>
        <p>There is no warranty. Baaz is given to you as it is, by people who do it for free.</p>
        <h2>What you download</h2>
        <p>Baaz is a tool, like a browser. You decide what to download and you are responsible for it. Download only:</p>
        <ul>
          <li>what is yours,</li>
          <li>what is in the public domain or under a licence that allows it,</li>
          <li>what its owner has allowed you to keep, or what the law where you live allows.</li>
        </ul>
        <p>Some websites, YouTube among them, do not allow downloads in their terms of use unless they offer a download button. Baaz does not break copy protection (DRM) and never will.</p>
        <h2>Names</h2>
        <p>Internet Download Manager and IDM are names of Tonec Inc. Baaz is an independent program, not connected to Tonec and not based on its code. Other names on this website belong to their owners and are used only to say what Baaz works with.</p>
        <h2>Software Baaz builds on</h2>
        <p>Baaz stands on the work of others, above all <a href="https://github.com/yt-dlp/yt-dlp">yt-dlp</a> (Unlicense), <a href="https://ffmpeg.org">FFmpeg</a> (GPL), <a href="https://deno.com">Deno</a> (MIT), <a href="https://tauri.app">Tauri</a> (MIT or Apache 2.0), <a href="https://react.dev">React</a> and <a href="https://motion.dev">Motion</a> (MIT), and on Android <a href="https://github.com/yausername/youtubedl-android">youtubedl-android</a> (GPL) with Python and QuickJS. The fonts are Bricolage Grotesque, Instrument Sans and Noto Nastaliq Urdu under the SIL Open Font License.</p>
      </div>
      <PageEnd />
    </>
  );
}
