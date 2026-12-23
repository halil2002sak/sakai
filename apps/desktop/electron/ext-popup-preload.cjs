// ext-popup-preload.cjs - Chrome eklentisi popup penceresinde chrome.tabs.query'ye
// acik olan gomulu tarayici sekmesinin url/baslik bilgisini ekler.
function argAl(onek) {
  const a = process.argv.find((x) => typeof x === "string" && x.startsWith(onek));
  if (!a) return "";
  try {
    return decodeURIComponent(a.slice(onek.length));
  } catch {
    return "";
  }
}

const sayfaUrl = argAl("--sakai-tab-url=");
const sayfaBaslik = argAl("--sakai-tab-title=");

try {
  const { sakaiPolyfill } = require("./ext-polyfill.js");
  sakaiPolyfill(globalThis.chrome);
  sakaiPolyfill(globalThis.browser);
} catch {
  /* polyfill yuklenemedi */
}

function kur() {
  const c = globalThis.chrome;
  if (!c || !c.tabs || typeof c.tabs.query !== "function" || c.tabs.__sakaiPatch) return false;
  const orijinal = c.tabs.query;
  const sarmal = function (queryInfo, callback) {
    const p = Promise.resolve(orijinal.call(c.tabs, queryInfo)).then(async (tabs) => {
      if (!Array.isArray(tabs) || !sayfaUrl) return tabs;
      let sayfa = null;
      try {
        const hepsi = await orijinal.call(c.tabs, {});
        sayfa = (Array.isArray(hepsi) ? hepsi : []).find((t) => t && t.url === sayfaUrl) ?? null;
      } catch {
        /* yedek: yalniz url/baslik ekle */
      }
      return tabs.map((t) => {
        if (!t || !t.active || t.url) return t;
        return sayfa ? { ...sayfa, active: true } : { ...t, active: true, url: sayfaUrl, title: sayfaBaslik };
      });
    });
    if (typeof callback === "function") {
      void p.then((t) => callback(t));
      return undefined;
    }
    return p;
  };
  try {
    c.tabs.query = sarmal;
    c.tabs.__sakaiPatch = true;
  } catch {
    try {
      Object.defineProperty(c.tabs, "query", { value: sarmal, configurable: true });
      c.tabs.__sakaiPatch = true;
    } catch {}
  }
  return c.tabs.__sakaiPatch === true;
}

if (!kur()) {
  let deneme = 0;
  const zaman = setInterval(() => {
    if (kur() || ++deneme > 50) clearInterval(zaman);
  }, 4);
  globalThis.addEventListener?.("DOMContentLoaded", () => kur(), { once: true });
}
