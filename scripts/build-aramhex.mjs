import { build } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";

const output = path.resolve(process.argv[2] ?? "dist/aramhex-web");
const assets = path.join(output, "assets");
await build({
  configFile: false,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  plugins: [react(), tailwindcss()],
  build: {
    outDir: assets,
    emptyOutDir: true,
    lib: {
      entry: "src/aramhex/main.tsx",
      name: "MayhemPocket",
      formats: ["iife"],
      fileName: () => "app.js",
      cssFileName: "app",
    },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
async function fingerprint(filename) {
  const ext = path.extname(filename);
  const hash = createHash("sha256")
    .update(await readFile(path.join(assets, filename)))
    .digest("hex")
    .slice(0, 16);
  const target = path.basename(filename, ext) + "." + hash + ext;
  await rename(path.join(assets, filename), path.join(assets, target));
  return target;
}
const [js, css] = await Promise.all([
  fingerprint("app.js"),
  fingerprint("app.css"),
]);
await mkdir(output, { recursive: true });
await writeFile(
  path.join(output, "index.html"),
  `<!doctype html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src file:; style-src file: 'unsafe-inline'; img-src data: file:; connect-src 'none'; base-uri 'none'"><title>Mayhem Pocket · AramHex</title><link rel="stylesheet" href="assets/${css}"></head><body><div id="root"></div><script src="data/preferences.js"></script><script src="data/mayhem-data.js"></script><script src="assets/${js}"></script></body></html>`,
);
