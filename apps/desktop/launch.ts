// launch.ts - sakai penceresi. sunucular kapaliysa acar, sonra tarayiciyi app modunda baslatir.
import { existsSync } from "node:fs";
import { join } from "node:path";

const KOK = join(import.meta.dir, "..", "..");
const WEB = process.env.SAKAI_WEB ?? "http://127.0.0.1:8522";
const API = "http://127.0.0.1:8520/health";

async function hazir(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return r.ok;
  } catch {
    return false;
  }
}

async function bekle(url: string, saniye = 25): Promise<boolean> {
  for (let i = 0; i < saniye * 4; i++) {
    if (await hazir(url)) return true;
    await Bun.sleep(250);
  }
  return false;
}

const adaylar = [
  process.env["ProgramFiles(x86)"] &&
    join(process.env["ProgramFiles(x86)"], "Microsoft", "Edge", "Application", "msedge.exe"),
  process.env.ProgramFiles &&
    join(process.env.ProgramFiles, "Microsoft", "Edge", "Application", "msedge.exe"),
  process.env.ProgramFiles &&
    join(process.env.ProgramFiles, "Google", "Chrome", "Application", "chrome.exe"),
  process.env["ProgramFiles(x86)"] &&
    join(process.env["ProgramFiles(x86)"], "Google", "Chrome", "Application", "chrome.exe"),
].filter((x): x is string => typeof x === "string");

const tarayici = adaylar.find((p) => existsSync(p));
if (!tarayici) {
  console.error("Edge veya Chrome bulunamadi.");
  process.exit(1);
}

if (!(await hazir(API))) {
  console.log("gateway aciliyor...");
  Bun.spawn(["bun", "run", "start"], {
    cwd: KOK,
    stdio: ["ignore", "ignore", "ignore"],
    detached: true,
  }).unref();
}

if (!(await hazir(WEB))) {
  console.log("arayuz aciliyor...");
  Bun.spawn(["bun", "run", "web"], {
    cwd: KOK,
    stdio: ["ignore", "ignore", "ignore"],
    detached: true,
  }).unref();
}

const api = await bekle(API);
const web = await bekle(WEB);

if (!api || !web) {
  console.error("sunucular acilamadi. elle dene: bun run start ve bun run web");
  process.exit(1);
}

if (process.env.SAKAI_DRY === "1") {
  console.log(`dry: sunucular hazir (${WEB}), pencere acilmadi`);
  process.exit(0);
}

console.log(`pencere: ${WEB}`);
Bun.spawn([tarayici, `--app=${WEB}`, "--window-size=1280,860", "--window-position=120,80"], {
  stdio: ["ignore", "ignore", "ignore"],
});
