// build-runtime.ts - kurulum paketi icin calisma zamani dosyalarini hazirlar.
// 1) web arayuzunu derler (public/app.js, style.css, fontlar, monaco, wasm)
// 2) gateway'i tek dosya exe olarak derler -> build/runtime/gateway.exe
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const kok = join(import.meta.dir, "..");
const cikti = join(kok, "build", "runtime");
mkdirSync(cikti, { recursive: true });

function calistir(args: string[], ad: string) {
  const r = Bun.spawnSync(args, { cwd: kok, stdout: "inherit", stderr: "inherit" });
  if (r.exitCode !== 0) {
    console.error(`${ad} basarisiz (${r.exitCode})`);
    process.exit(1);
  }
}

calistir(["bun", "run", "apps/web/build.ts"], "web build");

const gateway = join(cikti, "gateway.exe");
calistir(
  [
    "bun",
    "build",
    "--compile",
    "--target=bun-windows-x64",
    join(kok, "apps", "gateway", "src", "index.ts"),
    "--outfile",
    gateway,
  ],
  "gateway derleme",
);

console.log(`runtime hazir: ${gateway}`);
