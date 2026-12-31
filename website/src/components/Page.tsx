import { crumbs, JsonLd, type Crumb } from "@/lib/seo";
import { FLYING, WingArt } from "./Wing";

/** The top of every page below the home page. The wing reaches in from the edge. */
export function PageHead({ title, children, trail, extra }: { title: string; children?: React.ReactNode; trail: Crumb[]; extra?: object[] }) {
  return (
    <section className="relative overflow-x-clip pt-32 md:pt-40">
      <JsonLd data={{ "@graph": [crumbs(trail), ...(extra ?? [])] }} />
      <div aria-hidden="true" className="absolute top-14 right-0 -z-10 w-[416px] translate-x-1/3 opacity-60 max-md:hidden lg:translate-x-[12%] lg:opacity-100 2xl:right-[calc(50%-760px)]"><WingArt fill={FLYING} className="w-full" /></div>
      <div className="wrap md:min-h-64">
        <h1 className="lift max-w-[16ch] text-[clamp(2.5rem,5.2vw,4.5rem)] leading-none font-semibold tracking-[-.045em]">{title}</h1>
        {children && <div className="lead lift mt-6 max-w-[56ch] text-ink-2 lg:max-w-[52ch]">{children}</div>}
      </div>
    </section>
  );
}

/** The way down a long page ends the same everywhere. */
export const PageEnd = () => <div className="h-24 lg:h-40" />;
