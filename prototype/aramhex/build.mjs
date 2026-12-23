import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
const output = path.resolve("dist/aramhex");
await build({
  configFile: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [react(), tailwindcss()],
  build: {
    outDir: path.join(output, "assets"),
    emptyOutDir: true,
    lib: {
      entry: "prototype/aramhex/main.tsx",
      name: "MayhemPocket",
      formats: ["iife"],
      fileName: () => "app.js",
      cssFileName: "app",
    },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
await mkdir(output, { recursive: true });
await writeFile(
  path.join(output, "index.html"),
  `<!doctype html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mayhem Pocket · AramHex</title><link rel="stylesheet" href="assets/app.css"></head><body><div id="root"></div><script src="data/mayhem-data.js"></script><script src="assets/app.js"></script></body></html>`,
);
