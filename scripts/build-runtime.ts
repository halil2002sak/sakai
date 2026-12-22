// build-runtime.ts - kurulum paketi icin calisma zamani dosyalarini hazirlar.
// 1) web arayuzunu derler (public/app.js, style.css, fontlar, monaco, wasm)
// 2) gateway'i tek dosya exe olarak derler -> build/runtime/gateway.exe
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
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

// Capture (ekran kaydi + canli yayin) icin ffmpeg sidecar'i pakete kopyala.
const ffmpegKaynak = process.env.FFMPEG_PATH || Bun.which("ffmpeg");
if (ffmpegKaynak && existsSync(ffmpegKaynak)) {
  const ffmpegHedef = join(cikti, "ffmpeg.exe");
  const kaynakBoyut = statSync(ffmpegKaynak).size;
  if (!existsSync(ffmpegHedef) || statSync(ffmpegHedef).size !== kaynakBoyut) {
    copyFileSync(ffmpegKaynak, ffmpegHedef);
  }
  console.log(`runtime hazir: ${ffmpegHedef} (${Math.round(kaynakBoyut / 1048576)} MB)`);
} else {
  console.warn("UYARI: ffmpeg bulunamadi (PATH veya FFMPEG_PATH); Capture kayit/yayin paketlenmeyecek.");
}
