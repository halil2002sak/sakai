// app.js - yeni arayuz (React yok, kendi h()).
import { h, ciz } from "./h.js";

const GATEWAY = "http://127.0.0.1:8520";

// ---- durum ----
const durum = {
  sekmeler: [{ id: 1, tur: "home", baslik: "Home" }],
  aktif: 0,
  sonraki: 2,
  threadler: [],
  modeller: 0,
  saglayicilar: [],
  ayar: JSON.parse(localStorage.getItem("sakai_ayar") || "{}"),
  yukleniyor: false,
  hata: "",
};

const KOK = document.getElementById("kok");

// ---- yardimcilar ----
const t = (k) => {
  const dil = durum.ayar.dil === "tr" ? "tr" : "en";
  const sozluk = {
    en: {
      home: "Home", chat: "Chat", sessions: "Sessions", logs: "Logs",
      files: "Files", terminal: "Terminal", browser: "Browser", settings: "Settings",
      newChat: "New chat", quick: "Quick start", recent: "Recent sessions", system: "System",
      gateway: "Gateway", models: "Models", providers: "Providers", chats: "Chats",
      ready: "ready", offline: "gateway offline", subtitle: "Your local workstation.",
      chatCard: "Chat", chatDesc: "Ask anything", browserDesc: "Open the web",
      terminalDesc: "Run commands", filesDesc: "Browse and edit", empty: "No sessions yet.",
    },
    tr: {
      home: "Ana sayfa", chat: "Sohbet", sessions: "Oturumlar", logs: "Kayitlar",
      files: "Dosyalar", terminal: "Terminal", browser: "Tarayici", settings: "Ayarlar",
      newChat: "Yeni sohbet", quick: "Hizli baslangic", recent: "Son oturumlar", system: "Sistem",
      gateway: "Gateway", models: "Modeller", providers: "Saglayicilar", chats: "Sohbetler",
      ready: "hazir", offline: "gateway kapali", subtitle: "Yerel calisma tezgahi.",
      chatCard: "Sohbet", chatDesc: "Bir sey sor", browserDesc: "Web'i ac",
      terminalDesc: "Komut calistir", filesDesc: "Gez ve duzenle", empty: "Henuz oturum yok.",
    },
  };
  return (sozluk[dil] && sozluk[dil][k]) || k;
};

function tarih(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---- veri ----
async function yukle() {
  try {
    const [th, sag, amac] = await Promise.all([
      fetch(`${GATEWAY}/sakai/v1/threads`).then((r) => r.json()),
      fetch(`${GATEWAY}/sakai/v1/providers`).then((r) => r.json()),
      fetch(`${GATEWAY}/sakai/v1/purposes`).then((r) => r.json()),
    ]);
    durum.threadler = th.items || [];
    durum.saglayicilar = sag.items || [];
    durum.modeller = (amac.available || []).length;
    durum.hata = "";
  } catch (e) {
    durum.hata = String(e.message || e);
  }
  ciz(KOK, gorunum());
}

// ---- sekmeler ----
function sekmeAc(tur) {
  const varOlan = durum.sekmeler.findIndex((s) => s.tur === tur);
  if (varOlan >= 0) {
    durum.aktif = varOlan;
  } else {
    durum.sekmeler.push({ id: durum.sonraki++, tur, baslik: t(tur) });
    durum.aktif = durum.sekmeler.length - 1;
  }
  ciz(KOK, gorunum());
}

function sekmeKapat(id) {
  const i = durum.sekmeler.findIndex((s) => s.id === id);
  if (i < 0) return;
  durum.sekmeler.splice(i, 1);
  if (!durum.sekmeler.length) {
    durum.sekmeler.push({ id: durum.sonraki++, tur: "home", baslik: t("home") });
  }
  durum.aktif = Math.min(durum.aktif, durum.sekmeler.length - 1);
  ciz(KOK, gorunum());
}

function chatAc(thread) {
  const varOlan = durum.sekmeler.findIndex((s) => s.tur === "chat" && s.threadId === thread.id);
  if (varOlan >= 0) {
    durum.aktif = varOlan;
  } else {
    durum.sekmeler.push({
      id: durum.sonraki++,
      tur: "chat",
      baslik: thread.title || t("chat"),
      threadId: thread.id,
    });
    durum.aktif = durum.sekmeler.length - 1;
  }
  ciz(KOK, gorunum());
}

// ---- gorunum ----
function gorunum() {
  const s = durum.sekmeler[durum.aktif];
  return h(
    "div",
    { class: "uygulama" },
    baslik(),
    h("div", { class: "icerik" }, ekran(s)),
    durumCubugu()
  );
}

function baslik() {
  const sekmeler = durum.sekmeler.map((s, i) =>
    h(
      "div",
      { class: "sekme" + (i === durum.aktif ? " aktif" : ""), onclick: () => { durum.aktif = i; ciz(KOK, gorunum()); } },
      h("span", null, s.baslik),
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
    h("div", { class: "sekmeler" }, ...sekmeler,
      h("button", { class: "sekme-ekle", title: t("newChat"), onclick: () => sekmeAc("chat") }, "+")
    ),
    h("div", { class: "pencere" },
      h("button", { title: "Minimize", onclick: () => window.sakaiWin?.minimize() }, "–"),
      h("button", { title: "Maximize", onclick: () => window.sakaiWin?.toggleMax() }, "□"),
      h("button", { class: "kapat", title: "Close", onclick: () => window.sakaiWin?.close() }, "×")
    )
  );
}

function durumCubugu() {
  return h(
    "div",
    { class: "durum" },
    h("div", { class: "nokta" }),
    h("span", null, "127.0.0.1:8520"),
    h("span", null, "·"),
    h("span", null, durum.hata ? t("offline") : t("ready")),
    h("div", { class: "ara" }),
    h("span", null, `${durum.modeller} ${t("models")}`),
    h("span", null, "·"),
    h("span", null, `${durum.ayar.tier || "auto"}`)
  );
}

function ekran(s) {
  switch (s.tur) {
    case "home": return home();
    case "sessions": return oturumlar();
    case "chat": return chat(s);
    case "settings": return ayarlar();
    default: return yerine(s.tur);
  }
}

function home() {
  const kart = (baslik, alt, tur) =>
    h("button", { class: "eylem", onclick: () => sekmeAc(tur) },
      h("div", { class: "eylem-isaret" }, tur === "chat" ? "+" : "›"),
      h("div", null,
        h("div", { class: "eylem-baslik" }, baslik),
        h("div", { class: "eylem-alt" }, alt)
      )
    );

  const son = durum.threadler.length
    ? durum.threadler.slice(0, 8).map((th) =>
        h("button", { class: "liste-satir", onclick: () => chatAc(th) },
          h("div", null,
            h("div", { class: "liste-ad" }, th.title || t("chat")),
            h("div", { class: "liste-alt" }, th.summary || `${th.count} messages`)
          ),
          h("div", { class: "liste-tarih" }, tarih(th.updatedAt))
        )
      )
    : [h("div", { class: "bos" }, t("empty"))];

  const anahtarli = durum.saglayicilar.filter((p) => p.hasKey).length;

  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, t("home")),
      h("div", { class: "sayfa-alt" }, t("subtitle")),
      h("div", { class: "bolum" }, t("quick")),
      h("div", { class: "satir-kartlar" },
        kart(t("chatCard"), t("chatDesc"), "chat"),
        kart(t("browser"), t("browserDesc"), "browser"),
        kart(t("terminal"), t("terminalDesc"), "terminal"),
        kart(t("files"), t("filesDesc"), "files")
      ),
      h("div", { class: "bolum" }, t("recent")),
      h("div", { class: "izgara" },
        h("div", { class: "kart" }, h("div", { class: "liste" }, ...son)),
        h("div", { class: "kart" },
          h("div", { class: "bolum", style: { marginTop: "0" } }, t("system")),
          kv(t("gateway"), "127.0.0.1:8520"),
          kv(t("models"), String(durum.modeller)),
          kv(t("providers"), `${anahtarli}/${durum.saglayicilar.length}`),
          kv(t("chats"), String(durum.threadler.length))
        )
      )
    )
  );
}

function kv(ad, deger) {
  return h("div", { class: "kv" }, h("span", null, ad), h("b", null, deger));
}

function oturumlar() {
  const satirlar = durum.threadler.length
    ? durum.threadler.map((th) =>
        h("button", { class: "liste-satir", onclick: () => chatAc(th) },
          h("div", null,
            h("div", { class: "liste-ad" }, th.title || t("chat")),
            h("div", { class: "liste-alt" }, th.summary || `${th.count} messages`)
          ),
          h("div", { class: "liste-tarih" }, tarih(th.updatedAt))
        )
      )
    : [h("div", { class: "bos" }, t("empty"))];

  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, t("sessions")),
      h("div", { class: "bolum" }, t("recent")),
      h("div", { class: "kart" }, h("div", { class: "liste" }, ...satirlar))
    )
  );
}

function chat(s) {
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, s.baslik || t("chat")),
      h("div", { class: "sayfa-alt" }, s.threadId ? `thread ${s.threadId.slice(0, 8)}` : ""),
      h("div", { class: "bolum" }, t("chat")),
      h("div", { class: "kart" }, h("div", { class: "bos" }, "Chat ekrani sirada."))
    )
  );
}

function ayarlar() {
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, t("settings")),
      h("div", { class: "bolum" }, t("system")),
      h("div", { class: "kart" },
        kv(t("gateway"), "127.0.0.1:8520"),
        kv(t("models"), String(durum.modeller)),
        kv(t("providers"), String(durum.saglayicilar.length))
      )
    )
  );
}

function yerine(tur) {
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, t(tur)),
      h("div", { class: "bolum" }, "yakinda")
    )
  );
}

// ---- baslat ----
ciz(KOK, gorunum());
yukle();
setInterval(yukle, 15000);
