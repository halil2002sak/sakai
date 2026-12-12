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

  // sag ust pencere dugmeleri (her zaman gorunur)
  function dugmeleri_ekle() {
    if (document.querySelector(".pencere-ozel")) return;
    const kutu = document.createElement("div");
    kutu.className = "pencere-ozel";
    const yap = (sinif, baslik, ikon, komut) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pencere-ozel-dugme " + sinif;
      b.title = baslik;
      b.innerHTML = ikon;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        gonder(komut);
      });
      return b;
    };
    kutu.appendChild(yap("", "Minimize", "&#8211;", "minimize"));
    kutu.appendChild(yap("", "Maximize", "&#9633;", "maximize"));
    kutu.appendChild(yap("kapat", "Close", "&#215;", "close"));
    document.body.appendChild(kutu);
  }

  // baslik cubugunu surukle (WebView2 app-region desteklemez)
  const kur = () => {
    dugmeleri_ekle();
    const baslik = document.querySelector(".baslik");
    if (!baslik) return;
    baslik.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      if (e.target.closest("button, input, a, .pencere")) return;
      api.drag();
    });
  };
  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", kur);
  } else {
    kur();
  }
})();
