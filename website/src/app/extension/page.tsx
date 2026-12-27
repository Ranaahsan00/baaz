import { ExtensionFiles } from "@/components/ExtensionFiles";
import { Arrive, Flock, Item, Part, Title } from "@/components/motion";
import { PageEnd, PageHead } from "@/components/Page";
import { QualityDemo } from "@/components/QualityDemo";
import { Steps } from "@/components/Steps";
import { page } from "@/lib/seo";
import { EXTENSIONS, NAME, offers, published, SITE } from "@/lib/site";

const description = "The free Baaz extension for Chrome, Edge, Brave, Opera and Firefox: takes over downloads, adds a Download button with every quality to videos, and grabs all links of a page.";
export const metadata = page({ title: "Baaz browser extension: downloads and video qualities in one click", description, path: "/extension", card: true });

const STEPS = [
  { name: "Save the extension from the app", text: "In Baaz on your computer open Settings, Browser, and press Save extension folder. Or take the file above and unpack it." },
  { name: "Open the extensions page of the browser", text: "Type chrome://extensions into the address bar (edge://extensions in Edge) and turn on Developer mode at the top right." },
  { name: "Press Load unpacked", text: "Choose the folder from the first step. The falcon appears next to the address bar; pin it there." },
  { name: "Click the falcon and press Connect", text: "Baaz shows the same code as the browser. Press Allow, and they know each other from then on." },
];

const DOES = [
  ["Takes over downloads", "Click a download as always. Baaz asks where to save it, or starts right away if you prefer. Hold Alt while you click, and the browser keeps that one."],
  ["Shows every quality", "A small Download button sits on videos, with 4K, 1080p, 720p and MP3 behind it, each with its size."],
  ["Passes your login along", "Files that only you may see arrive too, because Baaz gets what the site gave to your browser."],
  ["Collects links", "Right-click a page and send one link, the marked ones or all of them."],
];

export default async function Extension() {
  const release = await published();
  const signed = offers(EXTENSIONS, release).some((o) => o.file.endsWith(".xpi"));
  return (
    <>
      <PageHead
        pose="browser"
        title="Your browser finds it. Baaz fetches it."
        trail={[{ name: "Browser extension", path: "/extension" }]}
        extra={[{
          "@type": "SoftwareApplication", name: `${NAME} browser extension`, description, applicationCategory: "BrowserApplication", operatingSystem: "Chrome 119, Edge 119, Firefox 128",
          url: `${SITE}/extension`, offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
        }]}
      >
        <p>A free extension for Chrome, Edge, Brave, Opera, Vivaldi and Firefox. It works together with the Baaz app on the same computer.</p>
      </PageHead>
      <div className="wrap pt-16 lg:pt-24">
        <ExtensionFiles release={release} />
      </div>
      <Part className="pt-24 pb-36 [--tall:1100px] lg:[--tall:560px]">
        <div className="wrap grid items-center gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.35fr]">
          <Flock as="dl" className="grid gap-7">
            {DOES.map(([name, text]) => (
              <Item from="left" key={name}>
                <dt className="font-display text-[1.45rem] font-bold tracking-tight">{name}</dt>
                <dd className="mt-1 max-w-[52ch] text-ink-2">{text}</dd>
              </Item>
            ))}
          </Flock>
          <Arrive from="grow"><QualityDemo /></Arrive>
        </div>
      </Part>
      <Part className="-mt-12 pt-4 [--tall:1100px] lg:[--tall:760px]">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.4fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <Title text="Connected in a minute." />
            <p className="lead mt-6 text-ink-2">
              {signed
                ? "In Firefox it is shorter: open the Firefox file above and confirm, then continue with the last step."
                : "In Firefox, type about:debugging into the address bar, choose This Firefox, press Load Temporary Add-on and pick the Firefox file above. Then continue with the last step. Firefox only keeps extensions signed by Mozilla, so this one stays until Firefox closes."}
            </p>
          </div>
          <Steps list={STEPS} />
        </div>
        <div className="wrap pt-20"><p className="max-w-[70ch] text-ink-2">
          Why not from the Chrome Web Store? Google asks a fee from every author and does not allow extensions there that save YouTube videos. Loading it yourself costs nothing and does more.
        </p></div>
      </Part>
      <PageEnd />
    </>
  );
}
