import { mainOffers } from "@/components/Chrome";
import { Compare, Moving } from "@/components/Compare";
import { DownloadButton } from "@/components/DownloadButton";
import { Arrive, Part, Title } from "@/components/motion";
import { PageEnd, PageHead } from "@/components/Page";
import { Steps } from "@/components/Steps";
import { page } from "@/lib/seo";
import { published } from "@/lib/site";

export const metadata = page({
  title: "A free IDM alternative for Windows, Mac, Linux and Android: Baaz",
  description: "Baaz and Internet Download Manager compared, point by point: price, systems, speed, video qualities, scheduler, grabber. Where IDM is still ahead, and how to bring your list over.",
  path: "/idm-alternative", card: true,
});

const MOVE = [
  { name: "Export your list in IDM", text: "In IDM open Tasks, Export, To IDM export file. Save the .ef2 file anywhere." },
  { name: "Bring it into Baaz", text: "In Baaz open Settings, Backup and about, Bring in a list, and choose that file. The downloads arrive paused, so you decide what starts." },
  { name: "Change the browser over", text: "Turn the IDM extension off in your browser and connect the Baaz extension. Two managers that both catch downloads get in each other’s way." },
];

export default async function Alternative() {
  const release = await published();
  return (
    <>
      <PageHead title="The free alternative to IDM." trail={[{ name: "Baaz or IDM", path: "/idm-alternative" }]}>
        <p>Internet Download Manager has been good at its job for more than twenty years, on Windows and for a fee. Baaz does the same job on every device, free of charge. Here is an honest comparison.</p>
        <div className="mt-8"><DownloadButton main={mainOffers(release)} /></div>
      </PageHead>
      <div className="wrap pt-16 lg:pt-24">
        <Compare />
        <p className="mt-6 text-[15px] text-ink-2">Facts about IDM come from its own website, looked at in December 2026. If something has changed, tell us and we will correct it.</p>
      </div>

      <Part className="pt-24 lg:pt-32 [--tall:572px] lg:[--tall:270px]">
        <div className="wrap grid gap-4 lg:grid-cols-2 lg:gap-6">
          <Arrive className="glass rounded-3xl p-6 sm:p-8">
            <h2 className="sub">Stay with IDM if</h2>
            <ul className="mt-4 grid gap-2 text-ink-2">
              <li>you use Windows 7 or 8,</li>
              <li>your company’s servers or proxy ask for an NTLM or Kerberos login,</li>
              <li>you save whole websites to read them offline,</li>
              <li>you need its menus in one of thirty languages.</li>
            </ul>
          </Arrive>
          <Arrive className="glass rounded-3xl p-6 sm:p-8">
            <h2 className="sub">Take Baaz if</h2>
            <ul className="mt-4 grid gap-2 text-ink-2">
              <li>you would rather not pay, or not look for a crack that brings a virus along,</li>
              <li>you also have a Mac, a Linux machine or an Android phone,</li>
              <li>you want to see what is going on: speed, parts and statistics on one screen.</li>
            </ul>
          </Arrive>
        </div>
      </Part>

      <Part className="pt-24 lg:pt-32 [--tall:937px] lg:[--tall:530px]">
        <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <Title text="Moving takes three steps." />
            <Moving className="mt-8 max-w-[44ch]" />
          </div>
          <Steps list={MOVE} />
        </div>
      </Part>
      <PageEnd />
    </>
  );
}
