import { crumbs, JsonLd, type Crumb } from "@/lib/seo";
import { Cameo, type Pose } from "./Cameo";
import { Stars } from "./Stars";

/** The dark top of every page below the home page. Baaz sits on its lower edge. */
export function PageHead({ title, children, trail, extra, pose }: { title: string; children?: React.ReactNode; trail: Crumb[]; extra?: object[]; pose: Pose }) {
  return (
    <section className="relative isolate overflow-clip bg-night pt-[112px] pb-[190px] text-moon md:pt-[128px] md:pb-16 lg:pb-20">
      <Stars className="-z-10" />
      <div aria-hidden="true" className="absolute right-0 bottom-0 -z-10 h-[130%] w-[60%] bg-[radial-gradient(50%_55%_at_62%_88%,rgb(255_176_32/17%),transparent)] max-md:w-full" />
      <JsonLd data={{ "@graph": [crumbs(trail), ...(extra ?? [])] }} />
      <div className="wrap md:flex md:min-h-[300px] md:flex-col md:justify-center lg:min-h-[350px]">
        <h1 className="lift max-w-[20ch] font-display text-[clamp(2.4rem,5.6vw,4.6rem)] leading-[1] font-bold tracking-[-.035em] md:max-w-[60%]">{title}</h1>
        {children && <div className="lead lift relative z-10 mt-6 max-w-[52ch] text-moon-2 md:max-w-[56%]">{children}</div>}
      </div>
      <Cameo pose={pose} className="absolute right-3 bottom-0 w-[214px] md:right-[max(8px,calc(50%-624px))] md:w-[38%] md:max-w-[470px]" />
    </section>
  );
}

/** The way down a long page ends the same everywhere. */
export const PageEnd = () => <div className="h-32 lg:h-44" />;
