// build.ts - arayuzu derler: Tailwind CSS + bundle.js
import { join } from "node:path";
import { geoWasmDerle } from "./geo-wasm";
import { fontlariKopyala } from "./kopya-fontlar";
import { monacoKopyala } from "./kopya-monaco";

const dir = import.meta.dir;

// 1) Tailwind CSS: src/styles/app.css -> public/style.css
const css = await Bun.$`bunx @tailwindcss/cli -i ${join(dir, "src/styles/app.css")} -o ${join(dir, "public/style.css")} --minify`
  .nothrow()
  .quiet();
if (css.exitCode !== 0) {
  console.error("css derleme hatasi:\n" + css.stderr.toString());
  process.exit(1);
}

// 1b) monocolor fontlari -> public/fonts/
const fontAdet = await fontlariKopyala(dir);
const monacoYeni = await monacoKopyala(dir);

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

console.log(`bundle yazildi: public/app.js (+ style.css, +${fontAdet} font${monacoYeni ? ", +monaco" : ""})${wasmOk ? " (+ geo_core.wasm)" : ""}`);
