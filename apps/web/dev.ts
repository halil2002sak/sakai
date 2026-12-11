// dev.ts - gelistirme dongusu: derle, izle, yeniden derle.
// Gateway kapaliysa acar; web sunucusu canli yenileme ile calisir.

import { join } from "node:path";
import { watch } from "node:fs";
import { spawn } from "bun";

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
    return false;
  }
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
await import("./server");

let zaman: ReturnType<typeof setTimeout> | null = null;
let sayi = 0;

watch(join(dir, "src"), { recursive: true }, () => {
  if (zaman) clearTimeout(zaman);
  zaman = setTimeout(async () => {
    sayi += 1;
    console.log(`degisiklik #${sayi}`);
    await derle();
  }, 120);
});

function kapat() {
  gateway?.kill();
  process.exit(0);
}

process.on("SIGINT", kapat);
process.on("SIGTERM", kapat);

console.log("izleniyor: apps/web/src  (Ctrl+C ile cik)");
