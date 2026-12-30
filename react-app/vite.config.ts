import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// `vite build --mode demo` makes one self-contained demo.html that opens by double-click.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "demo" ? [viteSingleFile()] : [])],
  server: { port: 5173 },
  build: mode === "demo" ? { outDir: "dist-demo", assetsInlineLimit: 100000000 } : undefined,
}));
