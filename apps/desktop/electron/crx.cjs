// crx.cjs - Chrome Web Store CRX3/CRX2 cozumleme ve zip cikarma (saf yardimcilar).
const fs = require("node:fs");
const path = require("node:path");
const { unzipSync } = require("fflate");

/** CRX dosyasindan zip govdesini cikarir. */
function crxZip(girdi) {
  const buf = Buffer.isBuffer(girdi) ? girdi : Buffer.from(girdi);
  if (buf.length < 16 || buf.toString("ascii", 0, 4) !== "Cr24") {
    throw new Error("geçersiz CRX dosyası");
  }
  const surum = buf.readUInt32LE(4);
  if (surum === 3) {
    const baslik = buf.readUInt32LE(8);
    const bas = 12 + baslik;
    if (bas >= buf.length) throw new Error("geçersiz CRX3 başlığı");
    return buf.subarray(bas);
  }
  if (surum === 2) {
    const anahtar = buf.readUInt32LE(8);
    const imza = buf.readUInt32LE(12);
    const bas = 16 + anahtar + imza;
    if (bas >= buf.length) throw new Error("geçersiz CRX2 başlığı");
    return buf.subarray(bas);
  }
  throw new Error(`desteklenmeyen CRX sürümü: ${surum}`);
}

/** CRX icindeki zip'i hedef klasore guvenli sekilde cikarir. */
function crxCikar(girdi, hedefDir) {
  const dosyalar = unzipSync(new Uint8Array(crxZip(girdi)));
  const kok = path.resolve(hedefDir);
  fs.mkdirSync(kok, { recursive: true });
  let sayi = 0;
  for (const [ad, icerik] of Object.entries(dosyalar)) {
    const temizAd = ad.replace(/\\/g, "/");
    if (temizAd.endsWith("/")) continue;
    const parcalar = temizAd
      .split("/")
      .filter((p) => p && p !== ".");
    if (!parcalar.length || parcalar.some((p) => p === "..")) continue;
    const hedef = path.resolve(kok, ...parcalar);
    if (hedef !== kok && !hedef.startsWith(kok + path.sep)) continue;
    fs.mkdirSync(path.dirname(hedef), { recursive: true });
    fs.writeFileSync(hedef, icerik);
    sayi++;
  }
  return sayi;
}

/** Chrome Web Store baglantisi veya 32 karakterlik eklenti kimliginden ID cikarir. */
function magazaIdAl(girdi) {
  const s = String(girdi ?? "").trim();
  if (/^[a-p]{32}$/.test(s)) return s;
  try {
    const u = new URL(s);
    const parcalar = u.pathname.split("/").filter(Boolean);
    const son = parcalar[parcalar.length - 1] ?? "";
    if (/^[a-p]{32}$/.test(son)) return son;
    const m = u.pathname.match(/([a-p]{32})/);
    if (m) return m[1];
  } catch {
    /* duz metin olabilir */
  }
  const m = s.match(/([a-p]{32})/);
  return m ? m[1] : "";
}

module.exports = { crxZip, crxCikar, magazaIdAl };
