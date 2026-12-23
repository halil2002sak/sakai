// Sakai extension compatibility shim (otomatik uretilir).
function sakaiPolyfill(c) {
  if (!c) return;
  const olay = () => ({ addListener() {}, removeListener() {}, hasListener() { return false; } });
  const ekle = (ad, deger) => { try { if (!c[ad]) c[ad] = deger; } catch {} };
  const uye = (nesne, ad, deger) => { try { if (nesne && nesne[ad] === undefined) nesne[ad] = deger; } catch {} };
  const olaylar = (nesne, adlar) => { for (const a of adlar) uye(nesne, a, olay()); };
  const cbCagir = (cb, deger) => { if (typeof cb === "function") { try { cb(deger); } catch {} } };
  const bosDepo = () => {
    const veri = {};
    const sec = (keys) => {
      if (keys == null) return { ...veri };
      if (typeof keys === "string") return { [keys]: veri[keys] };
      if (Array.isArray(keys)) { const o = {}; for (const k of keys) o[k] = veri[k]; return o; }
      const o = { ...veri };
      for (const k of Object.keys(keys || {})) if (veri[k] === undefined) o[k] = keys[k];
      return o;
    };
    return {
      get(keys, cb) { const o = sec(keys); cbCagir(cb, o); return Promise.resolve(o); },
      set(obj, cb) { Object.assign(veri, obj || {}); cbCagir(cb); return Promise.resolve(); },
      remove(keys, cb) { for (const k of Array.isArray(keys) ? keys : [keys]) delete veri[k]; cbCagir(cb); return Promise.resolve(); },
      clear(cb) { for (const k of Object.keys(veri)) delete veri[k]; cbCagir(cb); return Promise.resolve(); },
    };
  };
  const chromeSetting = () => ({
    get(_d, cb) { const v = { levelOfControl: "controllable_by_this_extension", value: false }; cbCagir(cb, v); return Promise.resolve(v); },
    set(_d, cb) { cbCagir(cb, true); return Promise.resolve(true); },
    clear(_d, cb) { cbCagir(cb, true); return Promise.resolve(true); },
    onChange: olay(),
  });
  const port = () => {
    const p = { name: "sakai", postMessage() {}, disconnect() {}, onMessage: olay(), onDisconnect: olay() };
    return p;
  };

  if (!c.commands) c.commands = {};
  olaylar(c.commands, ["onCommand"]);
  uye(c.commands, "getAll", (cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });

  if (!c.windows) c.windows = {};
  uye(c.windows, "WINDOW_ID_CURRENT", -2);
  uye(c.windows, "WINDOW_ID_NONE", -1);
  olaylar(c.windows, ["onFocusChanged", "onCreated", "onRemoved"]);
  const pencere = () => ({ id: 1, focused: true, type: "normal", tabs: [] });
  uye(c.windows, "getCurrent", (q, cb) => { const w = pencere(); if (typeof q === "function") q(w); else cbCagir(cb, w); return Promise.resolve(w); });
  uye(c.windows, "get", (_id, cb) => { const w = pencere(); cbCagir(cb, w); return Promise.resolve(w); });
  uye(c.windows, "getAll", (q, cb) => { const l = [pencere()]; if (typeof q === "function") q(l); else cbCagir(cb, l); return Promise.resolve(l); });
  uye(c.windows, "create", (d, cb) => { const w = { ...pencere(), ...(d || {}), id: 2 }; cbCagir(cb, w); return Promise.resolve(w); });
  uye(c.windows, "update", (_id, d, cb) => { const w = { ...pencere(), ...(d || {}) }; cbCagir(cb, w); return Promise.resolve(w); });
  uye(c.windows, "remove", (_id, cb) => { cbCagir(cb); return Promise.resolve(); });

  if (!c.tabs) c.tabs = {};
  uye(c.tabs, "TAB_ID_NONE", -1);
  olaylar(c.tabs, ["onActivated", "onCreated", "onRemoved", "onReplaced", "onUpdated", "onHighlighted", "onDetached", "onAttached", "onMoved", "onZoomChange"]);
  const sekme = (p) => ({ id: 0, active: false, windowId: 1, index: 0, ...(p || {}) });
  uye(c.tabs, "query", (q, cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });
  uye(c.tabs, "get", (id, cb) => { const t = sekme({ id }); cbCagir(cb, t); return Promise.resolve(t); });
  uye(c.tabs, "getCurrent", (cb) => { const t = sekme({}); cbCagir(cb, t); return Promise.resolve(t); });
  uye(c.tabs, "create", (p, cb) => { const t = sekme(p); cbCagir(cb, t); return Promise.resolve(t); });
  uye(c.tabs, "update", (_id, p, cb) => { const t = sekme(p); cbCagir(cb, t); return Promise.resolve(t); });
  uye(c.tabs, "remove", (_ids, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.tabs, "reload", (_id, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.tabs, "sendMessage", (_id, _m, cb) => { cbCagir(cb, undefined); return Promise.resolve(undefined); });
  uye(c.tabs, "captureVisibleTab", (_w, _o, cb) => { if (typeof _w === "function") _w(""); else if (typeof _o === "function") _o(""); else if (typeof cb === "function") cb(""); return Promise.resolve(""); });
  uye(c.tabs, "executeScript", (_id, _d, cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });

  if (!c.scripting) c.scripting = {};
  uye(c.scripting, "executeScript", (d, cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });
  uye(c.scripting, "insertCSS", (_d, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.scripting, "removeCSS", (_d, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.scripting, "registerContentScripts", (l, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.scripting, "unregisterContentScripts", (f, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.scripting, "getRegisteredContentScripts", (f, cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });
  uye(c.scripting, "updateContentScripts", (l, cb) => { cbCagir(cb); return Promise.resolve(); });

  if (!c.webNavigation) c.webNavigation = {};
  olaylar(c.webNavigation, ["onCommitted", "onCompleted", "onErrorOccurred", "onBeforeNavigate", "onDOMContentLoaded", "onHistoryStateUpdated", "onReferenceFragmentUpdated", "onCreatedNavigationTarget"]);
  uye(c.webNavigation, "getAllFrames", (_d, cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });
  uye(c.webNavigation, "getFrame", (_d, cb) => { cbCagir(cb, null); return Promise.resolve(null); });

  if (!c.privacy) c.privacy = {};
  for (const alan of ["services", "websites", "network"]) {
    if (!c.privacy[alan]) {
      try {
        c.privacy[alan] = new Proxy({}, { get: () => chromeSetting() });
      } catch {
        c.privacy[alan] = {};
      }
    }
  }

  if (!c.alarms) c.alarms = {};
  olaylar(c.alarms, ["onAlarm"]);
  uye(c.alarms, "create", () => {});
  uye(c.alarms, "clear", (_n, cb) => { cbCagir(cb, true); return Promise.resolve(true); });
  uye(c.alarms, "clearAll", (cb) => { cbCagir(cb, true); return Promise.resolve(true); });
  uye(c.alarms, "get", (_n, cb) => { cbCagir(cb, undefined); return Promise.resolve(undefined); });
  uye(c.alarms, "getAll", (cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });

  if (!c.permissions) c.permissions = {};
  olaylar(c.permissions, ["onAdded", "onRemoved"]);
  uye(c.permissions, "getAll", (cb) => { const o = { permissions: [], origins: [] }; cbCagir(cb, o); return Promise.resolve(o); });
  uye(c.permissions, "contains", (_p, cb) => { cbCagir(cb, true); return Promise.resolve(true); });
  uye(c.permissions, "request", (_p, cb) => { cbCagir(cb, true); return Promise.resolve(true); });
  uye(c.permissions, "remove", (_p, cb) => { cbCagir(cb, true); return Promise.resolve(true); });

  if (!c.offscreen) c.offscreen = {};
  uye(c.offscreen, "createDocument", (d, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.offscreen, "closeDocument", (cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.offscreen, "hasDocument", (cb) => { cbCagir(cb, false); return Promise.resolve(false); });

  if (!c.notifications) c.notifications = {};
  olaylar(c.notifications, ["onClicked", "onButtonClicked", "onClosed", "onShown"]);
  uye(c.notifications, "create", (_id, _o, cb) => { const r = "sakai"; if (typeof _id === "function") _id(r); else cbCagir(cb, r); return Promise.resolve(r); });
  uye(c.notifications, "clear", (_id, cb) => { cbCagir(cb, true); return Promise.resolve(true); });

  if (!c.management) c.management = {};
  uye(c.management, "getSelf", (cb) => {
    const k = c.runtime && c.runtime.id ? c.runtime.id : "sakai";
    const o = { id: k, name: k, version: "1.0", enabled: true, installType: "development", mayDisable: false };
    cbCagir(cb, o);
    return Promise.resolve(o);
  });

  if (!c.runtime) c.runtime = {};
  olaylar(c.runtime, ["onConnect", "onMessage", "onInstalled", "onStartup", "onSuspend", "onSuspendCanceled"]);
  uye(c.runtime, "getPlatformInfo", (cb) => { const o = { os: "win", arch: "x86-64", nacl_arch: "x86-64" }; cbCagir(cb, o); return Promise.resolve(o); });
  uye(c.runtime, "connectNative", () => port());
  uye(c.runtime, "sendNativeMessage", (_h, _m, cb) => { cbCagir(cb, {}); return Promise.resolve({}); });
  uye(c.runtime, "getContexts", (cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });

  if (!c.storage) c.storage = {};
  if (!c.storage.managed) c.storage.managed = bosDepo();
  if (!c.storage.session) c.storage.session = bosDepo();
  if (!c.storage.sync) c.storage.sync = bosDepo();

  if (!c.extension) c.extension = {};
  uye(c.extension, "getViews", () => []);
  uye(c.extension, "getBackgroundPage", () => globalThis);

  if (!c.contentScripts) c.contentScripts = {};
  uye(c.contentScripts, "register", () => Promise.resolve({ unregister() { return Promise.resolve(); } }));

  if (!c.webRequest) c.webRequest = {};
  olaylar(c.webRequest, ["onBeforeRequest", "onBeforeSendHeaders", "onSendHeaders", "onHeadersReceived", "onBeforeRedirect", "onResponseStarted", "onCompleted", "onErrorOccurred", "onAuthRequired"]);
  if (!c.webRequest.onBeforeRequest) c.webRequest.onBeforeRequest = olay();
  if (c.webRequest.onBeforeRequest && c.webRequest.onBeforeRequest.addListener) {
    // placeholder event already supports addListener
  }

  if (!c.contextMenus) c.contextMenus = {};
  olaylar(c.contextMenus, ["onClicked"]);
  uye(c.contextMenus, "create", (_p, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.contextMenus, "update", (_id, _p, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.contextMenus, "remove", (_id, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.contextMenus, "removeAll", (cb) => { cbCagir(cb); return Promise.resolve(); });

  if (!c.cookies) c.cookies = {};
  olaylar(c.cookies, ["onChanged"]);
  uye(c.cookies, "get", (_d, cb) => { cbCagir(cb, null); return Promise.resolve(null); });
  uye(c.cookies, "getAll", (_d, cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });
  uye(c.cookies, "set", (_d, cb) => { cbCagir(cb, null); return Promise.resolve(null); });
  uye(c.cookies, "remove", (_d, cb) => { cbCagir(cb); return Promise.resolve(); });

  if (!c.downloads) c.downloads = {};
  olaylar(c.downloads, ["onChanged", "onCreated"]);
  uye(c.downloads, "download", (_d, cb) => { cbCagir(cb, 0); return Promise.resolve(0); });

  if (!c.history) c.history = {};
  olaylar(c.history, ["onVisited", "onVisitRemoved"]);
  uye(c.history, "search", (_q, cb) => { const l = []; cbCagir(cb, l); return Promise.resolve(l); });
  uye(c.history, "addUrl", (_d, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.history, "deleteUrl", (_d, cb) => { cbCagir(cb); return Promise.resolve(); });

  if (!c.browserAction) c.browserAction = { onClicked: olay(), setPopup() {}, setBadgeText() {}, setBadgeBackgroundColor() {}, setIcon() {}, setTitle() {} };
  if (!c.pageAction) c.pageAction = { onClicked: olay(), show() {}, hide() {}, setPopup() {}, setIcon() {}, setTitle() {} };

  if (!c.sidePanel) c.sidePanel = {};
  olaylar(c.sidePanel, ["onOpened", "onClosed"]);
  uye(c.sidePanel, "setOptions", (_o, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.sidePanel, "setPanelBehavior", (_o, cb) => { cbCagir(cb); return Promise.resolve(); });
  uye(c.sidePanel, "open", (_o, cb) => { cbCagir(cb); return Promise.resolve(); });

  if (!c.identity) c.identity = {};
  uye(c.identity, "getProfileUserInfo", (cb) => { const o = { id: "", email: "" }; cbCagir(cb, o); return Promise.resolve(o); });
  uye(c.identity, "getAuthToken", (_d, cb) => { cbCagir(cb, ""); return Promise.resolve(""); });
  uye(c.identity, "launchWebAuthFlow", (_d, cb) => { cbCagir(cb, ""); return Promise.resolve(""); });
}
sakaiPolyfill(globalThis.chrome);
sakaiPolyfill(globalThis.browser);

if (typeof module !== "undefined" && module.exports) {
  module.exports = { sakaiPolyfill };
} else {
  sakaiPolyfill(globalThis.chrome);
  sakaiPolyfill(globalThis.browser);
}
