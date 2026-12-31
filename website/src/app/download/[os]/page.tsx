import { ArrowDownToLine } from "lucide-react";
import { notFound } from "next/navigation";
import { Arrive, InParts, Title } from "@/components/motion";
import { PageEnd, PageHead } from "@/components/Page";
import { Steps } from "@/components/Steps";
import { INSTALL } from "@/content/install";
import { plain, primary } from "@/lib/looks";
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
       
        title={`Baaz for ${name}`}
        trail={[{ name: "Download", path: "/download" }, { name, path: `/download/${os}` }]}
        extra={[{
          "@type": "SoftwareApplication", name: `${NAME} for ${name}`, description: x.description, operatingSystem: name, applicationCategory: "UtilitiesApplication",
          url: `${SITE}/download/${os}`, offers: { "@type": "Offer", price: 0, priceCurrency: "USD" }, ...(release.list[0] && { softwareVersion: release.list[0].version }),
        }]}
      >
        <p>{x.intro}</p>
        <div className="mt-8 flex flex-wrap items-center gap-2">
          {list.map((o, i) => (
            <a key={o.file} href={o.href} title={o.note} className={i === 0 ? `${primary} h-14 rounded-2xl px-6 text-[17px]` : `${plain} h-14 rounded-2xl px-6 text-[17px]`}>
              {i === 0 && <ArrowDownToLine size={20} />} {o.label}
              {o.size && <span className="nums text-[15px] font-medium opacity-70">{o.size}</span>}
            </a>
          ))}
        </div>
        <p className="mt-4 text-[15px] leading-6 text-ink-3">{x.needs}</p>
      </PageHead>

      <div className="wrap grid gap-x-16 gap-y-16 pt-16 lg:grid-cols-[1.15fr_1fr] lg:pt-24">
        <div>
          <Title id="install" text="Installing it" className="head mb-8" />
          <Steps list={x.steps} />
          {x.extra && (
            <div className="mt-14">
              <h2 className="sub">{x.extra.title}</h2>
              <ul className="mt-4 grid max-w-[62ch] gap-2 text-ink-2">{x.extra.points.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
        </div>
        <aside className="grid content-start gap-8">
          <Arrive from="right" className="glass rounded-3xl p-6 sm:p-8">
            <h2 className="sub">{x.warning.title}</h2>
            <p className="mt-2 text-[16px] leading-6 text-ink-2">{x.warning.text}</p>
            <ol className="mt-4 grid list-decimal gap-2 pl-6 text-[16px] leading-6 font-semibold marker:text-ink-3">{x.warning.steps.map((s) => <li key={s} className="pl-1">{s}</li>)}</ol>
          </Arrive>
          <InParts>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={x.shot.src} alt={x.shot.alt} width={x.shot.phone ? 760 : 2480} height={1440} loading="lazy"
            className={x.shot.phone ? "mx-auto h-auto w-[270px] rounded-[40px] border-8 border-sheet shadow-window ring-1 ring-line-2" : "h-auto w-full rounded-3xl shadow-window ring-1 ring-line-2"}
          />
          </InParts>
        </aside>
      </div>
      <PageEnd />
    </>
  );
}
