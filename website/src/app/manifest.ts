import type { MetadataRoute } from "next";
import { DESCRIPTION, NAME } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${NAME} Download Manager`,
    short_name: NAME,
    description: DESCRIPTION,
    start_url: "/",
    display: "browser",
    background_color: "#07090d",
    theme_color: "#07090d",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }, { src: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  };
}
