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
  const polyYol = path.join(dir, "sakai-polyfill.js");
  const polyYaz = () => {
    try {
      fs.writeFileSync(polyYol, polyfillKaynagi(), "utf8");
    } catch {}
  };

  // Modern (MV3): background.service_worker -> boot module/script wrapper.
  if (typeof bg.service_worker === "string" && bg.service_worker.trim()) {
    const swRel = bg.service_worker.replace(/^\/+/, "");
    if (swRel === "sakai-boot.js") {
      polyYaz();
      return false;
    }
    const swYol = path.join(dir, swRel);
    if (!fs.existsSync(swYol)) return false;
    const esm = bg.type === "module";
    polyYaz();
    const boot = esm
      ? `import "./sakai-polyfill.js";\nimport "./${swRel}";\n`
      : `importScripts("/sakai-polyfill.js");\nimportScripts("/${swRel}");\n`;
    fs.writeFileSync(path.join(dir, "sakai-boot.js"), boot, "utf8");
    bg.service_worker = "/sakai-boot.js";
    manifest.background = bg;
    fs.writeFileSync(manifestYol, JSON.stringify(manifest, null, 2), "utf8");
    return true;
  }

  // Legacy (MV2): background.scripts listesinin basina polyfill ekle.
  if (Array.isArray(bg.scripts) && bg.scripts.length) {
    polyYaz();
    const scripts = bg.scripts.map((x) => String(x));
    if (scripts[0] === "sakai-polyfill.js") return false;
    bg.scripts = ["sakai-polyfill.js", ...scripts];
    manifest.background = bg;
    fs.writeFileSync(manifestYol, JSON.stringify(manifest, null, 2), "utf8");
    return true;
  }

  // Legacy (MV2): background.page HTML dosyasina polyfill script'ini ekle.
  if (typeof bg.page === "string" && bg.page.trim()) {
    const sayfaRel = bg.page.replace(/^\/+/, "");
    const sayfaYol = path.join(dir, sayfaRel);
    if (!fs.existsSync(sayfaYol)) return false;
    polyYaz();
    try {
      let html = fs.readFileSync(sayfaYol, "utf8");
      if (html.includes("sakai-polyfill.js")) return false;
      const etiket = '<script src="/sakai-polyfill.js"></script>';
      const ilkScript = html.search(/<script\b/i);
      if (ilkScript >= 0) html = html.slice(0, ilkScript) + etiket + "\n" + html.slice(ilkScript);
      else if (/<\/head>/i.test(html)) html = html.replace(/<\/head>/i, etiket + "\n</head>");
      else html = etiket + "\n" + html;
      fs.writeFileSync(sayfaYol, html, "utf8");
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

module.exports = { eklentiUyumlulastir };
