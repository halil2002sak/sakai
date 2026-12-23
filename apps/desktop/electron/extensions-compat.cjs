// extensions-compat.cjs - Magaza eklentilerini Electron'da calistirmak icin
// eksik WebExtension API'lerine guvenli yer tutucular ekleyen servis calisani sarmali.
const fs = require("node:fs");
const path = require("node:path");

function polyfillKaynagi() {
  return fs.readFileSync(path.join(__dirname, "ext-polyfill.js"), "utf8");
}

/**
 * Manifest V3 servis calisanina, Electron'da bulunmayan API'ler icin
 * bozulmayi onleyen yer tutuculari enjekte eder. Eklenti klasorunu yerinde gunceller.
 */
function eklentiUyumlulastir(dir) {
  const manifestYol = path.join(dir, "manifest.json");
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestYol, "utf8"));
  } catch {
    return false;
  }
  const bg = manifest.background;
  if (!bg || typeof bg !== "object") return false;
  if (typeof bg.service_worker !== "string" || !bg.service_worker.trim()) return false;
  const swRel = bg.service_worker.replace(/^\/+/, "");
  if (swRel === "sakai-boot.js") {
    try {
      const polyYol = path.join(dir, "sakai-polyfill.js");
      if (fs.existsSync(polyYol)) fs.writeFileSync(polyYol, polyfillKaynagi(), "utf8");
    } catch {}
    return false;
  }
  const swYol = path.join(dir, swRel);
  if (!fs.existsSync(swYol)) return false;
  const esm = bg.type === "module";
  fs.writeFileSync(path.join(dir, "sakai-polyfill.js"), polyfillKaynagi(), "utf8");
  const boot = esm
    ? `import "./sakai-polyfill.js";\nimport "./${swRel}";\n`
    : `importScripts("/sakai-polyfill.js");\nimportScripts("/${swRel}");\n`;
  fs.writeFileSync(path.join(dir, "sakai-boot.js"), boot, "utf8");
  bg.service_worker = "/sakai-boot.js";
  manifest.background = bg;
  fs.writeFileSync(manifestYol, JSON.stringify(manifest, null, 2), "utf8");
  return true;
}

module.exports = { eklentiUyumlulastir };
