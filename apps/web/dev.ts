// dev.ts - gelistirme dongusu: acilista derle, gateway kapaliysa ac.
// Degisiklikler header'daki "Build & Reload" dugmesi (POST /__build) ile derlenir; otomatik reload yok.

import { join } from "node:path";
import { copyFileSync } from "node:fs";
import { spawn } from "bun";
import { geoWasmDerle } from "./geo-wasm";

const dir = import.meta.dir;
const kok = join(dir, "..", "..");

async function saglik(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(800) });
    return r.ok;
  } catch {
    return false;
  }
}

let gateway: ReturnType<typeof spawn> | null = null;

if (!(await saglik("http://127.0.0.1:8520/health"))) {
  console.log("gateway aciliyor...");
  gateway = spawn(["bun", "run", "start"], {
    cwd: kok,
    stdio: ["ignore", "inherit", "inherit"],
  });
} else {
  console.log("gateway zaten calisiyor");
}

async function derle(): Promise<boolean> {
  const t0 = performance.now();
  // 1) Tailwind CSS: src/styles/app.css -> public/style.css
  const css = await Bun.$`bunx @tailwindcss/cli -i ${join(dir, "src/styles/app.css")} -o ${join(dir, "public/style.css")} --minify`
    .nothrow()
    .quiet();
  if (css.exitCode !== 0) {
    console.error("css derleme hatasi\n" + css.stderr.toString());
    return false;
  }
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
    return false;
  }
  // 3) Rust geometri cekirdegi -> public/geo_core.wasm
  await geoWasmDerle();
  excalKopya();
  console.log(`bundle ${Math.round(performance.now() - t0)} ms`);
  return true;
}

await derle();

if (await saglik("http://127.0.0.1:8522/")) {
  console.error("8522 dolu. once eski web sunucusunu kapat.");
  gateway?.kill();
  process.exit(1);
}

process.env.SAKAI_DEV = "1";
const srv = await import("./server");
srv.setBuild(derle);

function kapat() {
  gateway?.kill();
  process.exit(0);
}

process.on("SIGINT", kapat);
process.on("SIGTERM", kapat);

console.log("dev: acilista derlendi; degisiklikler icin header'daki Build & Reload dugmesini kullan (Ctrl+C ile cik)");

function excalKopya() {
  try {
    const k = join(import.meta.dir, "..", "..", "node_modules", "@excalidraw", "excalidraw", "dist", "prod", "index.css");
    copyFileSync(k, join(import.meta.dir, "public", "excal.css"));
  } catch {}
}
