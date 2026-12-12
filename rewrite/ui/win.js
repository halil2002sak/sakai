// win.js - Rust shell koprusu (Electron preload yerine)
// window.sakaiWin: pencere dugmeleri + (simdilik) bos yer tutucular.
(function () {
  const gonder = (m) => {
    try {
      if (window.ipc) window.ipc.postMessage(m);
    } catch {}
  };

  const api = {
    minimize: () => gonder("minimize"),
    toggleMax: () => gonder("maximize"),
    close: () => gonder("close"),
    isMax: () => Promise.resolve(false),
    onState: () => () => {},
    drag: () => gonder("drag"),

    // ayarlar: henuz Rust tarafi yok
    prefs: {
      get: () => Promise.resolve({ startAtLogin: false }),
      set: () => Promise.resolve(),
    },

    // dosyalar: Rust uclari eklenince doldurulacak
    files: {
      list: () => Promise.reject(new Error("files: not wired yet")),
      setRoot: () => Promise.resolve(),
      choose: () => Promise.resolve(null),
      read: () => Promise.reject(new Error("files: not wired yet")),
      write: () => Promise.reject(new Error("files: not wired yet")),
      yeni: () => Promise.reject(new Error("files: not wired yet")),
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
  window.addEventListener("DOMContentLoaded", () => {
    const baslik = document.querySelector(".baslik");
    if (!baslik) return;
    baslik.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      if (e.target.closest("button, input, a, .pencere")) return;
      api.drag();
    });
  });
})();
