// build.ts - arayuzu derler. Cikti: public/bundle.js

import { join } from "node:path";

const dir = import.meta.dir;

const sonuc = await Bun.build({
  entrypoints: [join(dir, "src", "app.tsx")],
  outdir: join(dir, "public"),
  naming: "bundle.js",
  target: "browser",
  minify: false,
  define: { "process.env.NODE_ENV": '"production"' },
});

if (!sonuc.success) {
  console.error("derleme hatasi");
  for (const log of sonuc.logs) console.error(log);
  process.exit(1);
}

console.log("bundle yazildi: public/bundle.js");
