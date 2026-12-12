// win.js - Rust shell koprusu (Electron preload yerine)
// window.sakaiWin: pencere dugmeleri + (simdilik) bos yer tutucular.
(function () {
  const gonder = (m) => {
    try {
      if (window.ipc) window.ipc.postMessage(m);
    } catch {}
  };

  const get = (u) => fetch(u).then((r) => r.json());
  const post = (u, v) =>
    fetch(u, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(v || {}),
    }).then((r) => r.json());

  const api = {
    minimize: () => gonder("minimize"),
    toggleMax: () => gonder("maximize"),
    close: () => gonder("close"),
    isMax: () => Promise.resolve(false),
    onState: () => () => {},
    drag: () => gonder("drag"),
    browser: (url) => gonder("browser-go:" + url),
    browserGo: (url) => gonder("browser-go:" + url),
    browserBounds: (r) => gonder("browser-bounds:" + r),
    browserHide: () => gonder("browser-hide"),
    browserBack: () => gonder("browser-back"),
    browserForward: () => gonder("browser-forward"),
    browserReload: () => gonder("browser-reload"),
    chatSend: (v) => gonder("chat-send:" + JSON.stringify(v)),
    termInput: (t) => gonder("term-input:" + JSON.stringify(t)),
    termSize: (c, r) => gonder(`term-size:${c},${r}`),
    termRestart: () => gonder("term-restart"),
    termCtrlC: () => gonder("term-ctrlc"),
    termKabuk: (id) => gonder("term-shell:" + id),
    prefsGet: () => gonder("prefs-get"),
    prefsSetLogin: (v) => gonder("prefs-login:" + (v ? "1" : "0")),

    // ayarlar: henuz Rust tarafi yok
    prefs: {
      get: () => Promise.resolve({ startAtLogin: false }),
      set: () => Promise.resolve(),
    },

    // dosyalar: Rust uclari
    files: {
      list: (rel) => get("/api/files/list?rel=" + encodeURIComponent(rel || "")),
      setRoot: (p) => post("/api/files/root", { path: p }),
      choose: () => post("/api/files/choose", {}).then((v) => (v && v.path) || null),
      read: (yol) =>
        fetch("/api/files/read?yol=" + encodeURIComponent(yol)).then((r) => {
          if (!r.ok) return r.text().then((t) => Promise.reject(new Error(t)));
          return r.text();
        }),
      write: (yol, icerik) => post("/api/files/write", { yol, icerik }),
      yeni: (yol) => post("/api/files/new", { yol }),
    },

    // terminal: Rust ConPTY koprusu eklenince doldurulacak
    term: {
      create: () => Promise.resolve(),
      onData: () => () => {},
      onExit: () => () => {},
      input: () => {},
      resize: () => {},
      kill: () => {},
      shells: () => Promise.resolve(["powershell"]),
    },
  };

  window.sakaiWin = api;

  // baslik cubugunu surukle (WebView2 app-region desteklemez)
  // olay delegasyonu: arayuz yeniden cizilse de calisir
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if (!e.target.closest(".baslik")) return;
    if (e.target.closest("button, input, a, .pencere, .sekme-menu, .sekme")) return;
    api.drag();
  });
})();
