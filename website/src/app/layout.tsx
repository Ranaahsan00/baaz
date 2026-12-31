import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Footer, Header } from "@/components/Chrome";
import { MotionRoot } from "@/components/motion";
import { DESCRIPTION, NAME, published, SITE } from "@/lib/site";
import "./globals.css";

const mona = localFont({ src: "../fonts/mona-sans.woff2", variable: "--mona", weight: "200 900", display: "swap" });
const nastaliq = localFont({ src: "../fonts/nastaliq-baaz.woff2", variable: "--nastaliq", weight: "700", display: "swap", preload: false, adjustFontFallback: false });

export const revalidate = 1800;

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${NAME}, the free download manager`, template: `%s | ${NAME}` },
  description: DESCRIPTION,
  applicationName: NAME,
  // Search Console asks for one of these when you add the website there.
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION, other: process.env.BING_SITE_VERIFICATION ? { "msvalidate.01": process.env.BING_SITE_VERIFICATION } : undefined },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#07090d", colorScheme: "dark" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const release = await published();
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${mona.variable} ${nastaliq.variable}`}>
      <body>
        <MotionRoot>
          <Header release={release} />
          <main id="content" className="overflow-x-clip">{children}</main>
          <Footer />
        </MotionRoot>
      </body>
    </html>
  );
}
