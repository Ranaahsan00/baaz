import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { AMBERS, COVERTS, cut, FEATHERS } from "@/components/feathers";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (name: string) => readFile(path.join(process.cwd(), "src/fonts", name));

/** The picture that chats and social networks show for a page. */
export async function card(title: string, line: string) {
  const [display, text, mark] = await Promise.all([font("og-display.ttf"), font("og-text.ttf"), readFile(path.join(process.cwd(), "public/mark.svg"), "base64")]);
  const { flight, coverts, shoulder } = FEATHERS;
  const full = [1, 1, 0.92, 1, 0.8, 1, 0.7, 0.95, 0.55, 0.86, 0.6, 1, 0.45, 0.7, 0.38, 0.5];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#121723", color: "#f3efe6", fontFamily: "Text", position: "relative" }}>
        <svg viewBox="26 -46 380 398" width="640" height="670" style={{ position: "absolute", right: -70, top: -22 }} stroke="#121723" strokeWidth={2.2}>
          {flight.map((f, i) => <path key={`a${i}`} d={f.d} transform={f.at} fill="#2b3449" />)}
          {flight.map((f, i) => <path key={`b${i}`} d={cut(f, full[i]!)} transform={f.at} fill={AMBERS[i % 2]} />)}
          {coverts.map((f, i) => <path key={`c${i}`} d={f.d} transform={f.at} fill={COVERTS[i % 2]} />)}
          {shoulder.map((f, i) => <path key={`d${i}`} d={f.d} transform={f.at} fill="#ffe2ab" />)}
        </svg>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 60px 72px", width: 720 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: "Display", fontSize: 46, letterSpacing: "-0.03em" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/svg+xml;base64,${mark}`} width={62} height={62} alt="" /> Baaz
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Display", fontSize: title.length > 34 ? 72 : 86, lineHeight: 1, letterSpacing: "-0.035em", maxWidth: 580 }}>{title}</div>
            <div style={{ marginTop: 26, fontSize: 30, lineHeight: 1.35, color: "#aeb5c6", maxWidth: 560 }}>{line}</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Display", data: display, weight: 700 }, { name: "Text", data: text, weight: 500 }] },
  );
}
