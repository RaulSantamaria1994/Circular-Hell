import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/** `npm run build -- --mode single` deja todo el juego en un solo HTML. */
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: [react(), ...(mode === "single" ? [viteSingleFile()] : [])],
  // `npm run dev` usa el servidor de salas si está en marcha.
  server: { proxy: { "/api": { target: "http://localhost:8787", ws: true } } },
  build: { outDir: mode === "single" ? "dist-single" : "dist" },
}));
