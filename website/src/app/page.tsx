import { ArrowRight, Play } from "lucide-react";
import Link from "next/link";
import { Abilities } from "@/components/Abilities";
import { mainOffers } from "@/components/Chrome";
import { Closing } from "@/components/Closing";
import { Compare, Moving } from "@/components/Compare";
import { DemoFrame } from "@/components/DemoFrame";
import { Devices } from "@/components/Devices";
import { DownloadButton } from "@/components/DownloadButton";
import { HeroFalcon } from "@/components/HeroFalcon";
import { HowTo } from "@/components/HowTo";
import { LightDark } from "@/components/LightDark";
import { QualityDemo } from "@/components/QualityDemo";
import { Questions } from "@/components/Questions";
import { Race } from "@/components/Race";
import { Sites } from "@/components/Sites";
import { Stars } from "@/components/Stars";
import { Story } from "@/components/Story";
import { Arrive, Flock, Item, Part, Title } from "@/components/motion";
import { QUESTIONS } from "@/content/facts";
import { FILM } from "@/lib/film";
import { faq, JsonLd, page } from "@/lib/seo";
import { DESCRIPTION, NAME, published, SITE, SOURCE } from "@/lib/site";

export const metadata = page({
  title: "Baaz: free download manager for Windows, Mac, Linux and Android",
  description: DESCRIPTION,
  path: "/",
  other: { en: "/", "ur-Latn": "/ur" },
});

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

      <section className="relative overflow-clip bg-night text-moon">
        <Stars />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[80%] bg-[radial-gradient(46%_60%_at_74%_62%,rgb(255_176_32/17%),transparent)]" />
        <div className="wrap relative grid items-center gap-x-4 gap-y-8 pt-28 pb-60 sm:pt-32 lg:min-h-[min(900px,100svh)] lg:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] lg:pt-24 lg:pb-64">
          <div className="relative z-10">
            <h1 className="big lift">The download manager that flies.</h1>
            <p className="lead lift mt-7 max-w-[46ch] text-moon-2">
              Baaz cuts a file into parts and fetches them all at once. It picks up where it stopped after a power cut, and lets you choose the quality of a video.
            </p>
            <div className="rise mt-9 flex flex-wrap items-center gap-x-6 gap-y-3" style={delay(120)}>
              <DownloadButton main={main} />
              <a href="#how" className="group inline-flex h-14 items-center gap-3 rounded-xl font-semibold text-moon">
                <span className="grid size-10 place-items-center rounded-full bg-night-3 text-amber transition-[background-color,color,transform] duration-300 ease-wing group-hover:scale-110 group-hover:bg-amber group-hover:text-ink"><Play size={16} fill="currentColor" className="translate-x-px" /></span> See how it works
              </a>
            </div>
            <p className="rise mt-6 text-[15.5px] text-moon-2" style={delay(200)}>
              Free and open source. No ads, no trial, no account.
              {version && <> Version <span className="nums">{version}</span>.</>}
            </p>
          </div>
          <HeroFalcon className="mx-auto w-full max-w-[600px] max-lg:mt-4 lg:max-w-[640px]" />
        </div>
      </section>

      <section aria-labelledby="demo" className="wrap relative -mt-44 lg:-mt-52">
        <DemoFrame title="The Baaz app, running on pretend downloads" />
        <div className="mx-auto mt-16 grid max-w-[1000px] items-end gap-x-12 gap-y-4 md:grid-cols-[1fr_1.15fr]">
          <Title id="demo" text="This is the real app. Click around." />
          <Arrive from="right"><p className="lead text-ink-2">Same screens, same buttons, pretend downloads. Paste a link, pause something, open the queues. Nothing is saved on your device until you install it.</p></Arrive>
        </div>
      </section>

      <Part aria-labelledby="speed" className="mt-24 bg-night pb-24 text-moon [--tall:calc(310svh+1242px)] lg:mt-32 lg:pb-32 lg:[--tall:calc(310svh+910px)]">
        <Story id="speed" />
        <div className="wrap">
          <div className="mb-9 grid items-end gap-x-14 gap-y-4 lg:grid-cols-2">
            <Title as="h3" text="Race it on your own line." />
            <Arrive from="right"><p className="lead max-w-[52ch] text-moon-2">Servers often hold every connection down to a fixed speed. That is when more of them help, and only until your line is full.</p></Arrive>
          </div>
          <Race />
        </div>
      </Part>

      <Part id="video-quality" aria-labelledby="quality" className="py-24 [--tall:1200px] lg:pt-32 lg:pb-36 lg:[--tall:850px]">
        <Sites />
        <div className="wrap mt-16 grid items-center gap-12 lg:mt-20 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
          <div>
            <Title id="quality" text="Pick the quality first." />
            <p className="lead mt-6 text-ink-2">A small Download button sits on the video. Press it and you see every quality the site offers, with its size, before a single byte is fetched.</p>
            <Flock as="ul" className="mt-7 grid gap-3">
              {["Up to 4K and 8K, picture and sound joined for you", "MP3 or M4A when you only want the sound", "Subtitles, whole playlists and live streams", "On the phone, tap Share and choose Baaz"].map((x) => (
                <Item as="li" from="left" key={x} className="flex gap-3.5"><span aria-hidden="true" className="mt-[.62em] h-1.5 w-5 shrink-0 rounded-full bg-amber" />{x}</Item>
              ))}
            </Flock>
            <More href="/extension" className="mt-8">Get the browser extension</More>
          </div>
          <Arrive from="grow"><QualityDemo /></Arrive>
        </div>
      </Part>

      <Part id="how" aria-labelledby="how-title" className="overflow-clip bg-sand py-20 [--tall:1010px] md:[--tall:1200px] lg:py-28 lg:[--tall:693px]">
        <div className="wrap">
          <div className="mb-32 grid items-start gap-x-14 gap-y-4 lg:mb-20 lg:grid-cols-[1.1fr_190px_1fr] lg:items-end">
            <Title id="how-title" text="How to use it, told by a falcon." />
            <p className="lead max-w-[52ch] text-ink-2 lg:col-start-3">From the first link to a queue that shuts the computer down at night. The words are Roman Urdu with English subtitles. <Link href="/video" className="font-semibold text-ember underline underline-offset-4">Read them all</Link>, or take <Link href="/guide" className="font-semibold text-ember underline underline-offset-4">the guide with pictures</Link>.</p>
          </div>
          <HowTo film={FILM} label="How to use Baaz" peek />
        </div>
      </Part>

      <Part aria-labelledby="abilities" className="mt-24 [--tall:2700px] md:[--tall:1500px] lg:mt-36 lg:[--tall:1420px]">
        <div className="wrap">
          <Title id="abilities" text="What it does when you are not looking." className="head mb-10 max-w-[16ch] lg:mb-14" />
          <Abilities />
        </div>
      </Part>

      <Part aria-labelledby="idm" className="mt-24 [--tall:1560px] lg:mt-36 lg:[--tall:824px]">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.5fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Title id="idm" text="Coming from IDM?" />
            <p className="lead mt-6 text-ink-2">Then you know most of Baaz already. It is a new program written from nothing for the same work, on more devices, and without a bill.</p>
            <Moving className="mt-10 max-w-[460px]" />
            <More href="/idm-alternative" className="mt-6">The full comparison, and how to move</More>
          </div>
          <Compare short />
        </div>
      </Part>

      <Part id="devices" aria-labelledby="devices-title" className="mt-24 [--tall:1454px] lg:mt-36 lg:[--tall:931px]">
        <div className="wrap">
          <div className="grid items-center gap-x-10 gap-y-8 lg:grid-cols-[1fr_1.45fr]">
            <div>
              <Title id="devices-title" text="Every device you download on." />
              <p className="lead mt-6 max-w-[40ch] text-ink-2">The same app everywhere, light or dark, in English or Roman Urdu. On the phone it fits your thumb.</p>
            </div>
            <LightDark />
          </div>
          <div className="mt-14"><Devices release={release} /></div>
        </div>
      </Part>

      <Part aria-labelledby="questions" className="mt-24 mb-24 [--tall:700px] lg:mt-36 lg:mb-36 lg:[--tall:521px]">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.7fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Title id="questions" text="Fair questions." />
            <More href="/faq" className="mt-6">All questions</More>
          </div>
          <Questions list={home} />
        </div>
      </Part>

      <Closing><DownloadButton main={main} /></Closing>
    </>
  );
}

function More({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={`group inline-flex min-h-11 items-center gap-2 font-semibold text-ember ${className}`}>
      <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[size:0_2px] bg-[position:0_100%] bg-no-repeat pb-0.5 transition-[background-size] duration-500 ease-wing group-hover:bg-[size:100%_2px]">{children}</span>
      <ArrowRight size={18} className="transition-transform duration-500 ease-wing group-hover:translate-x-1.5" />
    </Link>
  );
}
