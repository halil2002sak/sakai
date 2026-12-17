// build.ts - arayuzu derler: Tailwind CSS + bundle.js
import { join } from "node:path";
import { copyFileSync } from "node:fs";
import { geoWasmDerle } from "./geo-wasm";

const dir = import.meta.dir;

// 1) Tailwind CSS: src/styles/app.css -> public/style.css
const css = await Bun.$`bunx @tailwindcss/cli -i ${join(dir, "src/styles/app.css")} -o ${join(dir, "public/style.css")} --minify`
  .nothrow()
  .quiet();
if (css.exitCode !== 0) {
  console.error("css derleme hatasi:\n" + css.stderr.toString());
  process.exit(1);
}

// 2) TSX: src/app.tsx -> public/bundle.js
const sonuc = await Bun.build({
  entrypoints: [join(dir, "src", "app.tsx")],
  outdir: join(dir, "public"),
  naming: "[name].[ext]",
  target: "browser",
  minify: false,
  define: { "process.env.NODE_ENV": '"production"' },
});

if (!sonuc.success) {
  console.error("derleme hatasi");
  for (const log of sonuc.logs) console.error(log);
  process.exit(1);
}

// 3) Rust geometri cekirdegi -> public/geo_core.wasm
const wasmOk = await geoWasmDerle();
excalKopya();

console.log(`bundle yazildi: public/app.js (+ style.css)${wasmOk ? " (+ geo_core.wasm)" : ""}`);

function excalKopya() {
  try {
    const k = join(import.meta.dir, "..", "..", "node_modules", "@excalidraw", "excalidraw", "dist", "prod", "index.css");
    copyFileSync(k, join(import.meta.dir, "public", "excal.css"));
  } catch {}
}
