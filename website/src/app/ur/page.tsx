import { mainOffers } from "@/components/Chrome";
import { DownloadButton } from "@/components/DownloadButton";
import { HowTo } from "@/components/HowTo";
import { Flock, Item, Part, Title } from "@/components/motion";
import { PageEnd, PageHead } from "@/components/Page";
import { Questions } from "@/components/Questions";
import { Steps } from "@/components/Steps";
import { UR_MORE, UR_QUESTIONS, UR_STEPS } from "@/content/urdu";
import { FILM } from "@/lib/film";
import { faq, page } from "@/lib/seo";
import { published, SITE } from "@/lib/site";

const description = "Baaz free download manager ki mukammal guide Roman Urdu mein: install karna, video ki quality chunna, YouTube se MP3, browser jorna, raat ko download aur data bachana.";
export const metadata = page({
  title: "Baaz Roman Urdu mein: free download manager, IDM ka alternative", description, path: "/ur", card: true, lang: "ur-Latn", other: { en: "/guide", "ur-Latn": "/ur" },
});

export default async function Urdu() {
  const release = await published();
  return (
    <div lang="ur-Latn">
      <PageHead
        pose="salam" title="Baaz se download karna seekhein."
        trail={[{ name: "Roman Urdu", path: "/ur" }]}
        extra={[{ "@type": "HowTo", name: "Baaz se file ya video download karna", inLanguage: "ur-Latn", url: `${SITE}/ur`, step: UR_STEPS.map((s, i) => ({ "@type": "HowToStep", position: i + 1, name: s.name, text: s.text })) }, faq(UR_QUESTIONS)]}
      >
        <p>Baaz ek free download manager hai: Windows, Mac, Linux aur Android ke liye. Tez download, bijli jane ke baad wahin se shuru, aur video ki quality aap ki marzi ki.</p>
        <div className="mt-8"><DownloadButton main={mainOffers(release)} words={{ get: "Download karein:", ios: "Dekhein Baaz kahan chalta hai" }} /></div>
      </PageHead>

      <div className="wrap pt-16 lg:pt-24">
        <HowTo film={FILM} urdu label="Baaz istemal karne ka tareeqa" />
      </div>

      <Part className="pt-28 [--tall:800px] lg:[--tall:480px]">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.4fr]">
          <Title text="Chaar qadam, bas." />
          <Steps list={UR_STEPS} />
        </div>
      </Part>

      <Part className="pt-28 [--tall:2200px] md:[--tall:1300px]">
        <Title text="Is se aage." className="wrap head mb-10" />
        <Flock className="wrap grid gap-5 md:grid-cols-2">
          {UR_MORE.map((m) => (
            <Item as="article" key={m.title} className="rounded-[26px] bg-sheet p-7 sm:p-8">
              <h3 className="text-[1.45rem] leading-tight font-bold tracking-tight">{m.title}</h3>
              <ol className="mt-4 grid list-decimal gap-2.5 pl-5 text-ink-2 marker:font-bold marker:text-ember">{m.points.map((p) => <li key={p} className="pl-1.5">{p}</li>)}</ol>
            </Item>
          ))}
        </Flock>
      </Part>

      <Part className="pt-28 [--tall:718px] lg:[--tall:534px]">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.7fr]">
          <Title text="Aksar poochhe jane wale sawal." />
          <Questions list={UR_QUESTIONS} open />
        </div>
      </Part>
      <PageEnd />
    </div>
  );
}
