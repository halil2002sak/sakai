// extensions-compat.cjs - Magaza eklentilerini Electron'da calistirmak icin
// eksik WebExtension API'lerine guvenli yer tutucular ekleyen servis calisani sarmali.
const fs = require("node:fs");
const path = require("node:path");

const POLYFILL = `// Sakai extension compatibility shim (otomatik uretilir).
function sakaiPolyfill(c) {
  if (!c) return;
  const olay = () => ({ addListener() {}, removeListener() {}, hasListener() { return false; } });
  const ekle = (ad, deger) => { try { if (!c[ad]) c[ad] = deger; } catch {} };
  const olayEkle = (nesne, ad) => { try { if (nesne && !nesne[ad]) nesne[ad] = olay(); } catch {} };
  ekle("commands", { onCommand: olay(), getAll() { return Promise.resolve([]); } });
  olayEkle(c.commands, "onCommand");
  ekle("windows", { onFocusChanged: olay(), getCurrent() { return Promise.resolve({ id: 1 }); }, create() { return Promise.resolve({ id: 2 }); }, update() { return Promise.resolve(); }, getAll() { return Promise.resolve([]); } });
  olayEkle(c.windows, "onFocusChanged");
  ekle("userScripts", { configureWorld() { return Promise.resolve(); }, getScripts() { return Promise.resolve([]); }, register() { return Promise.resolve(); }, unregister() { return Promise.resolve(); }, onBeforeUserScriptExecuted: olay() });
  ekle("permissions", { onAdded: olay(), onRemoved: olay(), getAll() { return Promise.resolve({ permissions: [], origins: [] }); }, contains() { return Promise.resolve(true); }, request() { return Promise.resolve(true); }, remove() { return Promise.resolve(true); } });
  ekle("scripting", { executeScript() { return Promise.resolve([]); }, insertCSS() { return Promise.resolve(); }, removeCSS() { return Promise.resolve(); } });
  ekle("alarms", { onAlarm: olay(), create() {}, clear() { return Promise.resolve(true); }, clearAll() { return Promise.resolve(true); }, get() { return Promise.resolve(undefined); }, getAll() { return Promise.resolve([]); } });
  ekle("offscreen", { createDocument() { return Promise.resolve(); }, closeDocument() { return Promise.resolve(); }, hasDocument() { return Promise.resolve(false); } });
  ekle("tabs", { query() { return Promise.resolve([]); }, sendMessage() { return Promise.resolve(); }, update() { return Promise.resolve(); }, reload() {}, onUpdated: olay(), onActivated: olay(), onRemoved: olay() });
  ekle("webRequest", { onBeforeRequest: olay(), onBeforeSendHeaders: olay(), onSendHeaders: olay(), onHeadersReceived: olay(), onBeforeRedirect: olay(), onResponseStarted: olay(), onCompleted: olay(), onErrorOccurred: olay() });
  ekle("contextMenus", { create() {}, update() {}, remove() { return Promise.resolve(); }, removeAll() { return Promise.resolve(); }, onClicked: olay() });
  ekle("cookies", { get() { return Promise.resolve(null); }, getAll() { return Promise.resolve([]); }, set() { return Promise.resolve(null); }, remove() { return Promise.resolve(); }, onChanged: olay() });
  ekle("notifications", { create() { return Promise.resolve("sakai"); }, clear() { return Promise.resolve(true); }, onClicked: olay(), onButtonClicked: olay(), onClosed: olay() });
  ekle("downloads", { download() { return Promise.resolve(0); }, onChanged: olay(), onCreated: olay() });
  ekle("history", { search() { return Promise.resolve([]); }, addUrl() { return Promise.resolve(); }, deleteUrl() { return Promise.resolve(); }, onVisited: olay(), onVisitRemoved: olay() });
  ekle("browserAction", c.action || { onClicked: olay(), setPopup() {}, setBadgeText() {}, setBadgeBackgroundColor() {}, setIcon() {} });
  ekle("pageAction", { onClicked: olay(), show() {}, hide() {}, setPopup() {}, setIcon() {} });
  ekle("sidePanel", { setOptions() { return Promise.resolve(); }, setPanelBehavior() { return Promise.resolve(); }, open() { return Promise.resolve(); }, onOpened: olay(), onClosed: olay() });
  ekle("identity", { getProfileUserInfo() { return Promise.resolve({ id: "", email: "" }); }, getAuthToken() { return Promise.resolve(""); }, launchWebAuthFlow() { return Promise.resolve(""); } });
}
sakaiPolyfill(globalThis.chrome);
sakaiPolyfill(globalThis.browser);
`;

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
  if (swRel === "sakai-boot.js") return false;
  const swYol = path.join(dir, swRel);
  if (!fs.existsSync(swYol)) return false;
  const esm = bg.type === "module";
  fs.writeFileSync(path.join(dir, "sakai-polyfill.js"), POLYFILL, "utf8");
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
