import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { cut, FEATHERS } from "@/components/feathers";
import { FLYING } from "@/components/Wing";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (name: string) => readFile(path.join(process.cwd(), "src/fonts", name));

/** The picture that chats and social networks show for a page. */
export async function card(title: string, line: string) {
  const [display, text, mark] = await Promise.all([font("og-600.ttf"), font("og-500.ttf"), readFile(path.join(process.cwd(), "public/mark.svg"), "base64")]);
  const { flight, coverts, shoulder } = FEATHERS;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: "#07090d", backgroundImage: "radial-gradient(circle at 78% 30%, rgba(48,128,240,0.42), rgba(7,9,13,0) 60%)", color: "#f4f7fb", fontFamily: "Text", position: "relative" }}>
        <svg viewBox="26 -46 380 398" width="640" height="670" style={{ position: "absolute", right: -64, top: -24 }} stroke="#3d4c61" strokeWidth={1}>
          {flight.map((f, i) => <path key={`a${i}`} d={f.d} transform={f.at} fill="#141c28" />)}
          {flight.map((f, i) => <path key={`b${i}`} d={cut(f, FLYING[i]!)} transform={f.at} fill={i % 2 ? "#5aa7ff" : "#4c98f0"} />)}
          {coverts.map((f, i) => <path key={`c${i}`} d={f.d} transform={f.at} fill={i % 2 ? "#c3cfde" : "#d3dce8"} />)}
          {shoulder.map((f, i) => <path key={`d${i}`} d={f.d} transform={f.at} fill="#f4f7fb" />)}
        </svg>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 0 64px 72px", width: 720 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontFamily: "Display", fontSize: 40, letterSpacing: "-0.03em" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`data:image/svg+xml;base64,${mark}`} width={56} height={56} alt="" /> Baaz
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: "Display", fontSize: title.length > 34 ? 72 : 86, lineHeight: 1, letterSpacing: "-0.045em", maxWidth: 580 }}>{title}</div>
            <div style={{ marginTop: 24, fontSize: 28, lineHeight: 1.35, color: "#b0bac8", maxWidth: 560 }}>{line}</div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Display", data: display, weight: 600 }, { name: "Text", data: text, weight: 500 }] },
  );
}
