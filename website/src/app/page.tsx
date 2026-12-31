import { ArrowRight, Play } from "lucide-react";
import Link from "next/link";
import { Abilities } from "@/components/Abilities";
import { mainOffers } from "@/components/Chrome";
import { Closing } from "@/components/Closing";
import { Compare, Moving } from "@/components/Compare";
import { DemoFrame } from "@/components/DemoFrame";
import { Devices } from "@/components/Devices";
import { DownloadButton } from "@/components/DownloadButton";
import { HowTo } from "@/components/HowTo";
import { LightDark } from "@/components/LightDark";
import { QualityDemo } from "@/components/QualityDemo";
import { Questions } from "@/components/Questions";
import { Race } from "@/components/Race";
import { Sites } from "@/components/Sites";
import { Story } from "@/components/Story";
import { FLYING, WingArt } from "@/components/Wing";
import { Arrive, Part, Title } from "@/components/motion";
import { QUESTIONS } from "@/content/facts";
import { FILM } from "@/lib/film";
import { plain } from "@/lib/looks";
import { faq, JsonLd, page } from "@/lib/seo";
import { DESCRIPTION, NAME, published, SITE, SOURCE } from "@/lib/site";

export const metadata = page({
  title: "Baaz: free download manager for Windows, Mac, Linux and Android",
  description: DESCRIPTION,
  path: "/",
  other: { en: "/", "ur-Latn": "/ur" },
});

/** The one distance between two parts of this page. */
const GAP = "pt-24 lg:pt-40";
const delay = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

export default async function Home() {
  const release = await published();
  const main = mainOffers(release);
  const home = QUESTIONS.filter((x) => x.home);
  const version = release.list[0]?.version;

  return (
    <>
      <JsonLd
        data={{
          "@graph": [
            {
              "@type": "SoftwareApplication",
              "@id": `${SITE}/#app`,
              name: NAME,
              alternateName: "Baaz Download Manager",
              description: DESCRIPTION,
              url: SITE,
              image: `${SITE}/shots/home.webp`,
              screenshot: [`${SITE}/shots/home.webp`, `${SITE}/shots/phone-home.webp`],
              applicationCategory: "UtilitiesApplication",
              operatingSystem: "Windows 10, Windows 11, macOS 12, Linux, Android 7",
              offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
              license: "https://www.gnu.org/licenses/gpl-3.0.html",
              downloadUrl: `${SITE}/download`,
              ...(version && { softwareVersion: version }),
              ...(SOURCE && { sameAs: SOURCE }),
            },
            { "@type": "WebSite", "@id": `${SITE}/#website`, name: NAME, url: SITE, inLanguage: ["en", "ur-Latn"] },
            faq(home),
          ],
        }}
      />

      <section className="relative overflow-x-clip pt-32 lg:pt-40">
        <div className="wrap relative grid items-center gap-x-8 lg:min-h-[480px] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="relative z-10">
            <h1 className="big lift">The download manager that flies.</h1>
            <p className="lead lift mt-6 max-w-[48ch] text-ink-2">
              Baaz cuts a file into parts and fetches them all at once. It picks up where it stopped after a power cut, and lets you choose the quality of a video.
            </p>
            <div className="rise mt-8 flex flex-wrap items-center gap-2" style={delay(80)}>
              <DownloadButton main={main} />
              <Link href="#how" className={`${plain} h-14 rounded-2xl px-6 text-[17px] max-sm:w-full`}><Play size={16} fill="currentColor" /> See how it works</Link>
            </div>
            <p className="rise mt-6 text-[15px] leading-6 text-ink-3" style={delay(160)}>
              Free and open source. No ads, no trial, no account.
              {version && <> Version <span className="nums">{version}</span>.</>}
            </p>
          </div>
          <div aria-hidden="true" className="max-lg:mx-auto max-lg:mt-12 max-lg:w-full max-lg:max-w-[360px] lg:-mr-24 lg:w-[580px] lg:justify-self-end"><WingArt fill={FLYING} className="w-full" /></div>
        </div>
      </section>

      <section aria-labelledby="demo" className="wrap relative mt-16 lg:mt-8">
        <DemoFrame title="The Baaz app, running on pretend downloads" />
        <div className="mt-16 grid gap-x-16 gap-y-4 md:grid-cols-2">
          <Title id="demo" text="This is the real app. Click around." className="head max-w-[14ch]" />
          <Arrive><p className="lead text-ink-2">Same screens, same buttons, pretend downloads. Paste a link, pause something, open the queues. Nothing is saved on your device until you install it.</p></Arrive>
        </div>
      </section>

      <Part aria-labelledby="speed" className="mt-16 [--tall:calc(280svh+960px)] lg:[--tall:calc(280svh+720px)]">
        <Story id="speed" />
        <div className="wrap">
          <div className="mb-8 grid gap-x-16 gap-y-4 md:grid-cols-2">
            <Title as="h3" text="Measure it on your own line." className="head max-w-[14ch]" />
            <Arrive><p className="lead text-ink-2">Servers often hold every connection down to a fixed speed. That is when more of them help, and only until your line is full.</p></Arrive>
          </div>
          <Race />
        </div>
      </Part>

      <Part id="video-quality" aria-labelledby="quality" className={`${GAP} [--tall:1200px] lg:[--tall:760px]`}>
        <div className="wrap">
          <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
            <div>
              <Title id="quality" text="Pick the quality first." />
              <p className="lead mt-6 text-ink-2">A small Download button sits on the video. Press it and you see every quality the site offers, with its size, before a single byte is fetched.</p>
              <ul className="mt-8 grid border-t border-line text-[16px] leading-6">
                {["Up to 4K and 8K, picture and sound joined for you", "MP3 or M4A when you only want the sound", "Subtitles, whole playlists and live streams", "On the phone, tap Share and choose Baaz"].map((x) => <li key={x} className="border-b border-line py-3">{x}</li>)}
              </ul>
              <More href="/extension" className="mt-6">Get the browser extension</More>
            </div>
            <Arrive from="grow"><QualityDemo /></Arrive>
          </div>
          <div className="mt-16 lg:mt-24"><Sites /></div>
        </div>
      </Part>

      <Part id="how" aria-labelledby="how-title" className={`${GAP} [--tall:1080px] lg:[--tall:704px]`}>
        <div className="wrap">
          <div className="mb-12 grid gap-x-16 gap-y-4 md:grid-cols-2">
            <Title id="how-title" text="Learn it in under two minutes." className="head max-w-[14ch]" />
            <p className="lead text-ink-2">From the first link to a queue that shuts the computer down at night. The words are Roman Urdu with English subtitles. <Link href="/video" className="link">Read them all</Link>, or take <Link href="/guide" className="link">the guide with pictures</Link>.</p>
          </div>
          <HowTo film={FILM} label="How to use Baaz" />
        </div>
      </Part>

      <Part aria-labelledby="abilities" className={`${GAP} [--tall:2200px] md:[--tall:1200px]`}>
        <div className="wrap">
          <Title id="abilities" text="What it does when you are not looking." className="head mb-12 max-w-[18ch]" />
          <Abilities />
        </div>
      </Part>

      <Part aria-labelledby="idm" className={`${GAP} [--tall:1200px] lg:[--tall:760px]`}>
        <div className="wrap grid gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.6fr]">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Title id="idm" text="Coming from IDM?" />
            <p className="lead mt-6 text-ink-2">Then you know most of Baaz already. It is a new program written from nothing for the same work, on more devices, and without a bill.</p>
            <Moving className="mt-8" />
            <More href="/idm-alternative" className="mt-6">The full comparison, and how to move</More>
          </div>
          <Compare short />
        </div>
      </Part>

      <Part id="devices" aria-labelledby="devices-title" className={`${GAP} [--tall:1400px] lg:[--tall:960px]`}>
        <div className="wrap">
          <div className="grid items-center gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.6fr]">
            <div>
              <Title id="devices-title" text="Every device you download on." />
              <p className="lead mt-6 max-w-[40ch] text-ink-2">The same app everywhere, light or dark, in English or Roman Urdu. On the phone it fits your thumb.</p>
            </div>
            <LightDark />
          </div>
          <div className="mt-16"><Devices release={release} /></div>
        </div>
      </Part>

      <Part aria-labelledby="questions" className={`${GAP} [--tall:760px]`}>
        <div className="wrap grid gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.6fr]">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Title id="questions" text="Questions people ask." />
            <More href="/faq" className="mt-6">All questions</More>
          </div>
          <Questions list={home} />
        </div>
      </Part>

      <div className={GAP} />
      <Closing><DownloadButton main={main} /></Closing>
    </>
  );
}

function More({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={`group inline-flex min-h-10 items-center gap-2 font-semibold ${className}`}>
      {children}
      <ArrowRight size={16} className="text-blue transition-transform duration-300 ease-wing group-hover:translate-x-1" />
    </Link>
  );
}
