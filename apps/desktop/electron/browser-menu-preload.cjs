// browser-menu-preload.cjs - tarayici sag tik menusu (ayri kucuk pencere; WebContentsView'i karartmaz).
const { ipcRenderer } = require("electron");

function kur() {
  const veri = ipcRenderer.sendSync("browser-menu:state") || {};
  const items = Array.isArray(veri.items) ? veri.items : [];
  const c = veri.colors || {};
  const renk = {
    panel: c.panel || "#141414",
    text: c.text || "#f9f9f9",
    muted: c.muted || "#a3a3a3",
    border: c.border || "#383838",
    hover: c.hover || "#1f1f1f",
  };
  const stil = document.createElement("style");
  stil.textContent = `
    *{box-sizing:border-box}
    html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden;font-family:Inter,Segoe UI,system-ui,sans-serif;font-size:12px;color:${renk.text}}
    #kok{width:100%;height:100%;padding:4px;border:1px solid ${renk.border};border-radius:10px;background:${renk.panel};overflow:hidden}
    button{display:flex;width:100%;height:26px;align-items:center;padding:0 8px;border:0;border-radius:6px;background:transparent;color:${renk.muted};text-align:left;font:inherit;cursor:default;white-space:nowrap}
    button:hover:not(:disabled){background:${renk.hover};color:${renk.text}}
    button:disabled{opacity:.4}
    .sep{height:1px;margin:4px;background:${renk.border}}
  `;
  document.head.appendChild(stil);
  const kok = document.createElement("div");
  kok.id = "kok";
  for (const it of items) {
    if (it.separator) {
      const d = document.createElement("div");
      d.className = "sep";
      kok.appendChild(d);
      continue;
    }
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = it.label || "";
    b.disabled = it.enabled === false;
    b.addEventListener("click", () => ipcRenderer.send("browser-menu:sec", it.id));
    kok.appendChild(b);
  }
  document.body.appendChild(kok);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") ipcRenderer.send("browser-menu:kapat");
  });
  window.addEventListener("blur", () => ipcRenderer.send("browser-menu:kapat"));
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", kur, { once: true });
} else {
  kur();
}
