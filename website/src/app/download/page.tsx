import { Devices } from "@/components/Devices";
import { ExtensionFiles } from "@/components/ExtensionFiles";
import { Part, Title } from "@/components/motion";
import { PageEnd, PageHead } from "@/components/Page";
import { page } from "@/lib/seo";
import { published, SOURCE } from "@/lib/site";

export const metadata = page({
  title: "Download Baaz: EXE, DMG, AppImage and APK, free",
  description: "All Baaz downloads in one place: EXE for Windows, DMG for Mac, AppImage, DEB and RPM for Linux, APK for Android, and the extension for Chrome, Edge and Firefox.",
  path: "/download", card: true,
});

export default async function Download() {
  const release = await published();
  const newest = release.list[0];
  return (
    <>
      <PageHead pose="parcels" title="Download Baaz." trail={[{ name: "Download", path: "/download" }]}>
        <p>
          {newest
            ? <>Version <span className="nums">{newest.version}</span>, released on {new Date(newest.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}. Free on every device.</>
            : "Free on every device, now and later."}
        </p>
      </PageHead>
      <div className="wrap pt-16 lg:pt-24">
        {release.state === "none" && (
          <p id="soon" className="mb-12 rounded-2xl bg-amber px-6 py-5 text-[1.1rem] font-semibold">
            The first release is being prepared. The buttons below start working on the day it is out{SOURCE ? <>; you can follow it <a href={SOURCE} className="underline underline-offset-4">on GitHub</a></> : ""}.
          </p>
        )}
        <Devices release={release} as="h2" />
      </div>
      <Part className="pt-24 [--tall:1000px] lg:[--tall:560px]"><div className="wrap">
        <Title text="And one for the browser." className="head" />
        <p className="lead mt-5 max-w-[56ch] text-ink-2">The extension hands downloads and videos from your browser to Baaz on the computer.</p>
        <div className="mt-9"><ExtensionFiles release={release} /></div>
        {newest && "SHA256SUMS.txt" in newest.sizes && (
          <p className="mt-16 text-ink-2">Want to be sure that a file is ours? Compare it with the <a className="font-semibold text-ember underline underline-offset-4" href={`${SOURCE}/releases/latest/download/SHA256SUMS.txt`}>SHA-256 checksums</a> of this release.</p>
        )}
      </div></Part>
      <PageEnd />
    </>
  );
}
