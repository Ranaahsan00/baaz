import { ArrowDownToLine } from "lucide-react";
import { notFound } from "next/navigation";
import { Arrive, InParts, Title } from "@/components/motion";
import { PageEnd, PageHead } from "@/components/Page";
import { Steps } from "@/components/Steps";
import { INSTALL } from "@/content/install";
import { amber } from "@/lib/looks";
import { page } from "@/lib/seo";
import { NAME, offers, OS_NAMES, PACKAGES, published, SITE, type Os } from "@/lib/site";

export const dynamicParams = false;
export const generateStaticParams = () => (Object.keys(PACKAGES) as Os[]).map((os) => ({ os }));

type Props = { params: Promise<{ os: string }> };

export async function generateMetadata({ params }: Props) {
  const { os } = await params;
  const x = INSTALL[os as Os];
  return x ? page({ title: x.title, description: x.description, path: `/download/${os}` }) : {};
}

export default async function DownloadFor({ params }: Props) {
  const os = (await params).os as Os;
  const x = INSTALL[os];
  if (!x) notFound();
  const release = await published();
  const list = offers(PACKAGES[os], release);
  const name = OS_NAMES[os];
  return (
    <>
      <PageHead
        pose={os}
        title={`Baaz for ${name}`}
        trail={[{ name: "Download", path: "/download" }, { name, path: `/download/${os}` }]}
        extra={[{
          "@type": "SoftwareApplication", name: `${NAME} for ${name}`, description: x.description, operatingSystem: name, applicationCategory: "UtilitiesApplication",
          url: `${SITE}/download/${os}`, offers: { "@type": "Offer", price: 0, priceCurrency: "USD" }, ...(release.list[0] && { softwareVersion: release.list[0].version }),
        }]}
      >
        <p>{x.intro}</p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {list.map((o, i) => (
            <a key={o.file} href={o.href} title={o.note} className={i === 0 ? `${amber} h-15 px-7 text-lg` : "inline-flex h-15 items-center gap-2 rounded-2xl border border-night-3 px-6 text-[17px] font-semibold text-moon hover:border-moon-2"}>
              {i === 0 && <ArrowDownToLine size={21} strokeWidth={2.4} />} {o.label}
              {o.size && <span className="nums text-[15px] font-medium opacity-70">{o.size}</span>}
            </a>
          ))}
        </div>
        <p className="mt-5 text-[15.5px]">{x.needs}</p>
      </PageHead>

      <div className="wrap grid gap-x-16 gap-y-16 pt-16 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
        <div>
          <Title id="install" text="Installing it" className="head mb-10" />
          <Steps list={x.steps} />
          {x.extra && (
            <div className="mt-14">
              <h2 className="text-[1.6rem] font-bold tracking-tight">{x.extra.title}</h2>
              <ul className="mt-4 grid max-w-[62ch] gap-3 text-ink-2">{x.extra.points.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
        </div>
        <aside className="grid content-start gap-10">
          <Arrive from="right" className="rounded-[26px] bg-sand p-7 sm:p-8">
            <h2 className="text-[1.45rem] leading-tight font-bold tracking-tight">{x.warning.title}</h2>
            <p className="mt-3 text-ink-2">{x.warning.text}</p>
            <ol className="mt-4 grid list-decimal gap-2 pl-5 font-semibold marker:text-ember">{x.warning.steps.map((s) => <li key={s} className="pl-1">{s}</li>)}</ol>
          </Arrive>
          <InParts>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={x.shot.src} alt={x.shot.alt} width={x.shot.phone ? 760 : 2480} height={1440} loading="lazy"
            className={x.shot.phone ? "mx-auto h-auto w-[270px] rounded-[34px] border-8 border-night shadow-window" : "h-auto w-full rounded-[14px] shadow-window ring-1 ring-night-3"}
          />
          </InParts>
        </aside>
      </div>
      <PageEnd />
    </>
  );
}
