import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  // Relative paths let the same build run inside the app and in the website's
  // /demo/ folder.
  base: "./",
  define: { __DEMO__: JSON.stringify(mode === "demo") },
  clearScreen: false,
  server: { port: 5173, strictPort: true, host: false },
  build: {
    outDir: mode === "demo" ? "dist-demo" : "dist",
    target: "es2022",
    chunkSizeWarningLimit: 900,
  },
}));
