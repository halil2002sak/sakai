// app.js - sakai arayuzu (saf JS, React yok)
import { h, ciz } from "./h.js";

const KOK = document.getElementById("kok");

const durum = {
  sekmeler: [{ id: 1, tur: "home" }],
  aktif: 0,
  sonraki: 2,
  durum: "ready",
};

const ADLAR = {
  home: "Home",
  chat: "Chat",
  sessions: "Sessions",
  files: "Files",
  terminal: "Terminal",
  browser: "Browser",
  settings: "Settings",
};

function yeniden() {
  ciz(KOK, gorunum());
}

function sekmeAc(tur) {
  const varOlan = durum.sekmeler.findIndex((s) => s.tur === tur);
  if (varOlan >= 0) {
    durum.aktif = varOlan;
  } else {
    durum.sekmeler.push({ id: durum.sonraki++, tur });
    durum.aktif = durum.sekmeler.length - 1;
  }
  yeniden();
}

function sekmeKapat(id) {
  const i = durum.sekmeler.findIndex((s) => s.id === id);
  if (i < 0) return;
  durum.sekmeler.splice(i, 1);
  if (!durum.sekmeler.length) durum.sekmeler.push({ id: durum.sonraki++, tur: "home" });
  durum.aktif = Math.min(durum.aktif, durum.sekmeler.length - 1);
  yeniden();
}

// ---------- iskelet ----------
function gorunum() {
  const s = durum.sekmeler[durum.aktif];
  return h("div", { class: "uygulama" }, baslik(), h("div", { class: "icerik" }, ekran(s)), durumCubugu());
}

function baslik() {
  const sekmeler = durum.sekmeler.map((s, i) =>
    h(
      "div",
      { class: "sekme" + (i === durum.aktif ? " aktif" : ""), onclick: () => { durum.aktif = i; yeniden(); } },
      h("span", null, ADLAR[s.tur] || s.tur),
      h("button", { class: "sekme-kapat", onclick: (e) => { e.stopPropagation(); sekmeKapat(s.id); } }, "×")
    )
  );

  return h(
    "div",
    { class: "baslik" },
    h("div", { class: "marka" },
      h("div", { class: "marka-isaret" }, "s"),
      h("span", { class: "marka-ad" }, "sakai"),
      h("span", { class: "marka-surum" }, "v1.0")
    ),
    h("div", { class: "sekmeler" },
      ...sekmeler,
      h("button", { class: "sekme-ekle", title: "New chat", onclick: () => sekmeAc("chat") }, "+")
    ),
    h("div", { class: "pencere" },
      h("button", { title: "Minimize", onclick: () => window.sakaiWin?.minimize() }, "–"),
      h("button", { title: "Maximize", onclick: () => window.sakaiWin?.toggleMax() }, "□"),
      h("button", { class: "kapat", title: "Close", onclick: () => window.sakaiWin?.close() }, "×")
    )
  );
}

function durumCubugu() {
  return h("div", { class: "durum" },
    h("div", { class: "nokta" }),
    h("span", null, "local"),
    h("span", null, "·"),
    h("span", null, durum.durum),
    h("div", { class: "ara" }),
    h("span", null, `${durum.sekmeler.length} tabs`)
  );
}

function ekran(s) {
  switch (s.tur) {
    case "home": return home();
    case "chat": return yer("Chat");
    case "sessions": return yer("Sessions");
    case "files": return yer("Files");
    case "terminal": return yer("Terminal");
    case "browser": return yer("Browser");
    case "settings": return yer("Settings");
    default: return yer(s.tur);
  }
}

// ---------- Home ----------
function home() {
  const eylem = (ad, alt, tur, isaret) =>
    h("button", { class: "eylem", onclick: () => sekmeAc(tur) },
      h("div", { class: "eylem-isaret" }, isaret),
      h("div", null,
        h("div", { class: "eylem-baslik" }, ad),
        h("div", { class: "eylem-alt" }, alt)
      )
    );

  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, "Home"),
      h("div", { class: "sayfa-alt" }, "Your local workstation."),
      h("div", { class: "bolum" }, "Quick start"),
      h("div", { class: "satir-kartlar" },
        eylem("Chat", "Ask anything", "chat", "+"),
        eylem("Browser", "Open the web", "browser", "›"),
        eylem("Terminal", "Run commands", "terminal", "›"),
        eylem("Files", "Browse and edit", "files", "›")
      ),
      h("div", { class: "bolum" }, "Recent sessions"),
      h("div", { class: "izgara" },
        h("div", { class: "kart" },
          h("div", { class: "bos" }, "No sessions yet. Start a chat.")
        ),
        h("div", { class: "kart" },
          h("div", { class: "bolum", style: { marginTop: "0" } }, "System"),
          kv("Gateway", "local"),
          kv("Models", "—"),
          kv("Providers", "—"),
          kv("Chats", "0")
        )
      )
    )
  );
}

function kv(ad, deger) {
  return h("div", { class: "kv" }, h("span", null, ad), h("b", null, deger));
}

function yer(ad) {
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, ad),
      h("div", { class: "bos" }, "yakinda")
    )
  );
}

yeniden();
