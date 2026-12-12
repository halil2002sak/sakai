// app.js - sakai arayuzu (React yok, kendi h())
import { h, ciz } from "./h.js";
import { markdown } from "./markdown.js";
import { gateway, akis, yerel, GATEWAY } from "./api.js";

const KOK = document.getElementById("kok");

// ---------- sozluk ----------
const SOZLUK = {
  en: {
    home: "Home", chat: "Chat", sessions: "Sessions", logs: "Logs", files: "Files",
    terminal: "Terminal", browser: "Browser", settings: "Settings",
    newChat: "New chat", quick: "Quick start", recent: "Recent sessions", system: "System",
    gateway: "Gateway", models: "Models", providers: "Providers", chats: "Chats",
    ready: "ready", offline: "gateway offline", subtitle: "Your local workstation.",
    chatCard: "Chat", chatDesc: "Ask anything", browserDesc: "Open the web",
    terminalDesc: "Run commands", filesDesc: "Browse and edit", empty: "No sessions yet.",
    send: "Send", placeholder: "Ask anything...", regenerate: "Regenerate", why: "Why?",
    copy: "Copy", you: "you", assistant: "sakai", thinking: "thinking...",
    language: "Language", tier: "Intelligence", effort: "Reasoning", rounds: "Passes",
    instructions: "Instructions", save: "Save", saved: "saved", provider: "Provider",
    addProvider: "Add provider", id: "id", baseUrl: "base url", adapter: "adapter",
    key: "api key", test: "Test", remove: "Remove", purposes: "Chat models",
    purposesHint: "Comma separated model refs. Empty means all.",
    path: "Path", up: "Up", choose: "Choose folder", noFile: "Pick a file to edit.",
    newFile: "New file", dirty: "unsaved", openWindow: "Open window", openBrowser: "Browser",
    address: "Address", run: "Run", clear: "Clear", termHint: "Command runs in PowerShell.",
    logsTitle: "Events", logsEmpty: "No events yet.",
  },
  tr: {
    home: "Ana sayfa", chat: "Sohbet", sessions: "Oturumlar", logs: "Kayitlar", files: "Dosyalar",
    terminal: "Terminal", browser: "Tarayici", settings: "Ayarlar",
    newChat: "Yeni sohbet", quick: "Hizli baslangic", recent: "Son oturumlar", system: "Sistem",
    gateway: "Gateway", models: "Modeller", providers: "Saglayicilar", chats: "Sohbetler",
    ready: "hazir", offline: "gateway kapali", subtitle: "Yerel calisma tezgahi.",
    chatCard: "Sohbet", chatDesc: "Bir sey sor", browserDesc: "Web'i ac",
    terminalDesc: "Komut calistir", filesDesc: "Gez ve duzenle", empty: "Henuz oturum yok.",
    send: "Gonder", placeholder: "Bir sey sor...", regenerate: "Yeniden uret", why: "Neden?",
    copy: "Kopyala", you: "sen", assistant: "sakai", thinking: "dusunuyor...",
    language: "Dil", tier: "Zeka", effort: "Muhakeme", rounds: "Tur",
    instructions: "Talimat", save: "Kaydet", saved: "kaydedildi", provider: "Saglayici",
    addProvider: "Saglayici ekle", id: "kimlik", baseUrl: "taban adres", adapter: "adaptor",
    key: "api anahtari", test: "Dene", remove: "Kaldir", purposes: "Sohbet modelleri",
    purposesHint: "Virgulle ayrilmis ref'ler. Bos = tumu.",
    path: "Yol", up: "Ust", choose: "Klasor sec", noFile: "Duzenlemek icin dosya sec.",
    newFile: "Yeni dosya", dirty: "kaydedilmedi", openWindow: "Pencere ac", openBrowser: "Tarayici",
    address: "Adres", run: "Calistir", clear: "Temizle", termHint: "Komut PowerShell'de calisir.",
    logsTitle: "Olaylar", logsEmpty: "Henuz olay yok.",
  },
};

export const durum = {
  sekmeler: [{ id: 1, tur: "home", baslik: "Home" }],
  aktif: 0,
  sonraki: 2,
  threadler: [],
  arsiv: [],
  saglayicilar: [],
  amaclar: null,
  modeller: [],
  kayitlar: [],
  ayar: {
    dil: "en",
    tier: "auto",
    effort: "medium",
    rounds: "medium",
    talimat: "",
  },
  hata: "",
};

export const t = (k) => {
  const d = durum.ayar.dil === "tr" ? "tr" : "en";
  return (SOZLUK[d] && SOZLUK[d][k]) || k;
};

export function kayit(satir) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  durum.kayitlar.push(`${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}  ${satir}`);
  if (durum.kayitlar.length > 300) durum.kayitlar.shift();
}

export function yeniden() {
  ciz(KOK, gorunum());
}

// ---------- veri ----------
export async function veriYukle() {
  try {
    const [th, arsiv, sag, amac] = await Promise.all([
      gateway.threadler(false),
      gateway.threadler(true),
      gateway.saglayicilar(),
      gateway.amaclar(),
    ]);
    durum.threadler = th.items || [];
    durum.arsiv = arsiv.items || [];
    durum.saglayicilar = sag.items || [];
    durum.amaclar = amac || null;
    durum.modeller = (amac && amac.available) || [];
    durum.hata = "";
  } catch (e) {
    durum.hata = String(e.message || e);
  }
}

// ---------- sekmeler ----------
export function sekmeAc(tur, ek) {
  if (tur === "chat" && ek && ek.threadId) {
    const v = durum.sekmeler.findIndex((s) => s.tur === "chat" && s.threadId === ek.threadId);
    if (v >= 0) { durum.aktif = v; yeniden(); return; }
    durum.sekmeler.push({ id: durum.sonraki++, tur, baslik: ek.baslik || t("chat"), threadId: ek.threadId, mesajlar: [], girdi: "", mesgul: false });
    durum.aktif = durum.sekmeler.length - 1;
    yeniden();
    sohbetYukle(durum.sekmeler[durum.aktif]);
    return;
  }
  const v = durum.sekmeler.findIndex((s) => s.tur === tur);
  if (v >= 0) { durum.aktif = v; yeniden(); return; }
  durum.sekmeler.push({ id: durum.sonraki++, tur, baslik: t(tur) });
  durum.aktif = durum.sekmeler.length - 1;
  yeniden();
  if (tur === "files") dosyaYukle();
}

function sekmeKapat(id) {
  const i = durum.sekmeler.findIndex((s) => s.id === id);
  if (i < 0) return;
  durum.sekmeler.splice(i, 1);
  if (!durum.sekmeler.length) durum.sekmeler.push({ id: durum.sonraki++, tur: "home", baslik: t("home") });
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
    h("div", { class: "sekme" + (i === durum.aktif ? " aktif" : ""), onclick: () => { durum.aktif = i; yeniden(); } },
      h("span", null, s.baslik),
      h("button", { class: "sekme-kapat", onclick: (e) => { e.stopPropagation(); sekmeKapat(s.id); } }, "×")
    )
  );
  return h("div", { class: "baslik" },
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
  return h("div", { class: "durum" },
    h("div", { class: "nokta" }),
    h("span", null, "127.0.0.1:8520"),
    h("span", null, "·"),
    h("span", null, durum.hata ? t("offline") : t("ready")),
    h("div", { class: "ara" }),
    h("span", null, `${durum.modeller.length} ${t("models")}`),
    h("span", null, "·"),
    h("span", null, durum.ayar.tier)
  );
}

function ekran(s) {
  switch (s.tur) {
    case "home": return home();
    case "sessions": return oturumlar();
    case "chat": return sohbet(s);
    case "settings": return ayarlar();
    case "files": return dosyalar(s);
    case "terminal": return terminal(s);
    case "browser": return tarayici(s);
    case "logs": return loglar();
    default: return basit(s.tur);
  }
}

// ---------- Home ----------
function home() {
  const eylem = (ad, alt, tur) =>
    h("button", { class: "eylem", onclick: () => sekmeAc(tur) },
      h("div", { class: "eylem-isaret" }, tur === "chat" ? "+" : "›"),
      h("div", null,
        h("div", { class: "eylem-baslik" }, ad),
        h("div", { class: "eylem-alt" }, alt)
      )
    );

  const son = durum.threadler.length
    ? durum.threadler.slice(0, 8).map((th) =>
        h("button", { class: "liste-satir", onclick: () => sekmeAc("chat", { threadId: th.id, baslik: th.title }) },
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
        eylem(t("chatCard"), t("chatDesc"), "chat"),
        eylem(t("browser"), t("browserDesc"), "browser"),
        eylem(t("terminal"), t("terminalDesc"), "terminal"),
        eylem(t("files"), t("filesDesc"), "files")
      ),
      h("div", { class: "bolum" }, t("recent")),
      h("div", { class: "izgara" },
        h("div", { class: "kart" }, h("div", { class: "liste" }, ...son)),
        h("div", { class: "kart" },
          h("div", { class: "bolum", style: { marginTop: "0" } }, t("system")),
          kv(t("gateway"), "127.0.0.1:8520"),
          kv(t("models"), String(durum.modeller.length)),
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

function tarih(ms) {
  if (!ms) return "";
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// ---------- Sessions ----------
function oturumlar() {
  const arsivde = durum.arsivGoster;
  const liste = arsivde ? durum.arsiv : durum.threadler;
  const satirlar = liste.length
    ? liste.map((th) =>
        h("div", { class: "liste-satir" },
          h("div", { style: { flex: "1" } },
            h("div", { class: "liste-ad" }, th.title || t("chat")),
            h("div", { class: "liste-alt" }, th.summary || `${th.count} messages`)
          ),
          h("div", { class: "liste-tarih" }, tarih(th.updatedAt)),
          arsivde
            ? h("button", { class: "mini", onclick: async () => { await gateway.threadGeriAl(th.id); await tazele(); } }, t("restore") || "restore")
            : h("button", { class: "mini", onclick: () => sekmeAc("chat", { threadId: th.id, baslik: th.title }) }, t("open") || "open"),
          h("button", { class: "mini tehlike", onclick: async () => { await gateway.threadSil(th.id, arsivde); await tazele(); } }, arsivde ? "erase" : "delete")
        )
      )
    : [h("div", { class: "bos" }, t("empty"))];

  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("div", { style: { display: "flex", alignItems: "center", gap: "8px" } },
        h("h1", { class: "sayfa-baslik" }, t("sessions")),
        h("div", { class: "ara" }),
        h("button", { class: "mini" + (!arsivde ? " secili" : ""), onclick: () => { durum.arsivGoster = false; yeniden(); } }, "active"),
        h("button", { class: "mini" + (arsivde ? " secili" : ""), onclick: () => { durum.arsivGoster = true; yeniden(); } }, "archive")
      ),
      h("div", { class: "bolum" }, t("recent")),
      h("div", { class: "kart" }, h("div", { class: "liste" }, ...satirlar))
    )
  );
}

async function tazele() {
  await veriYukle();
  yeniden();
}

// ---------- Chat ----------
function sohbet(s) {
  const bas = h("div", { class: "sohbet-bas" },
    h("div", null,
      h("div", { class: "sohbet-ad" }, s.baslik || t("chat")),
      h("div", { class: "sohbet-alt" }, s.threadId ? `thread ${s.threadId.slice(0, 8)}` : "")
    ),
    h("div", { class: "ara" }),
    h("button", { class: "mini", onclick: () => sohbetYeniden(s) }, t("regenerate")),
    h("button", { class: "mini", onclick: () => { s.bilgi = !s.bilgi; yeniden(); } }, t("why"))
  );

  const akisKutu = h("div", { class: "sohbet-akis", id: "akis" });
  if (!s.mesajlar || !s.mesajlar.length) {
    akisKutu.appendChild(h("div", { class: "sohbet-bos" }, h("div", { class: "buyuk" }, "Good afternoon"), h("div", { class: "soluk" }, t("placeholder"))));
  } else {
    s.mesajlar.forEach((m) => akisKutu.appendChild(mesajKarti(s, m)));
  }

  if (s.hata) akisKutu.appendChild(h("div", { class: "hata" }, s.hata));
  if (s.bilgi && s.meta) akisKutu.appendChild(h("div", { class: "bilgi-kutu" }, metaMetni(s.meta)));

  const girdi = h("textarea", {
    class: "kompozitor-girdi",
    rows: "1",
    placeholder: t("placeholder"),
    value: s.girdi || "",
    oninput: (e) => { s.girdi = e.target.value; },
    onkeydown: (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sohbetGonder(s); }
    },
  });

  const komp = h("div", { class: "kompozitor" },
    girdi,
    h("button", { class: "gonder", disabled: s.mesgul, onclick: () => sohbetGonder(s) }, s.mesgul ? "…" : "↑")
  );

  const govde = h("div", { class: "sohbet" }, bas, akisKutu, komp);
  setTimeout(() => {
    const a = document.getElementById("akis");
    if (a) a.scrollTop = a.scrollHeight;
    girdi.focus();
  }, 0);
  return govde;
}

function mesajKarti(s, m) {
  const kullanici = m.rol === "user";
  const kutu = h("div", { class: "mesaj " + (kullanici ? "kullanici" : "asistan") });
  if (kullanici) {
    kutu.appendChild(h("div", { class: "balon" }, m.metin));
  } else {
    kutu.appendChild(h("div", { class: "mesaj-ust" },
      h("span", { class: "etiket" }, t("assistant")),
      h("div", { class: "ara" }),
      h("button", { class: "mini", onclick: () => navigator.clipboard.writeText(m.metin) }, t("copy"))
    ));
    kutu.appendChild(h("div", { class: "md" }, markdown(m.metin)));
  }
  return kutu;
}

function metaMetni(meta) {
  return [
    `model: ${meta.model || "-"}`,
    `tier: ${meta.tier || "-"} | effort: ${meta.effort || "-"} | passes: ${meta.rounds || "-"}`,
    `usage: ${(meta.usage && meta.usage.input) || 0} -> ${(meta.usage && meta.usage.output) || 0}`,
    `finish: ${meta.finish || "-"}`,
  ].join("\n");
}

async function sohbetYukle(s) {
  if (!s.threadId) return;
  try {
    const v = await gateway.thread(s.threadId);
    s.baslik = (v.thread && v.thread.title) || s.baslik;
    s.mesajlar = (v.events || [])
      .filter((e) => e.role === "user" || e.role === "assistant")
      .map((e) => ({
        rol: e.role,
        metin: (e.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""),
        meta: e.meta || null,
      }))
      .filter((m) => m.metin);
    if (s.mesajlar.length) s.meta = s.mesajlar[s.mesajlar.length - 1].meta;
  } catch (e) {
    s.hata = String(e.message || e);
  }
  yeniden();
}

function govdeOlustur(s, metin, regen) {
  const gecmis = (s.mesajlar || []).map((m) => ({ role: m.rol, content: [{ type: "text", text: m.metin }] }));
  return {
    version: "v1",
    target: "auto",
    session: s.threadId || "",
    threadId: s.threadId || undefined,
    stream: true,
    instructions: durum.ayar.talimat || "",
    reasoning: { tier: durum.ayar.tier, effort: durum.ayar.effort, rounds: durum.ayar.rounds, modality: true },
    messages: gecmis,
    ...(regen ? { regen: true } : {}),
  };
}

async function sohbetGonder(s) {
  if (s.mesgul) return;
  const metin = (s.girdi || "").trim();
  if (!metin) return;
  s.girdi = "";
  s.hata = "";
  s.mesgul = true;
  if (!s.threadId) {
    try {
      const th = await gateway.threadOlustur();
      s.threadId = th.id;
      s.baslik = th.title || s.baslik;
    } catch (e) {
      s.mesgul = false;
      s.hata = String(e.message || e);
      yeniden();
      return;
    }
  }
  s.mesajlar = s.mesajlar || [];
  s.mesajlar.push({ rol: "user", metin });
  s.mesajlar.push({ rol: "assistant", metin: "" });
  yeniden();
  await akisCalistir(s, metin, false);
}

async function sohbetYeniden(s) {
  if (s.mesgul || !s.threadId) return;
  while (s.mesajlar.length && s.mesajlar[s.mesajlar.length - 1].rol === "assistant") s.mesajlar.pop();
  s.mesgul = true;
  s.hata = "";
  s.mesajlar.push({ rol: "assistant", metin: "" });
  yeniden();
  await akisCalistir(s, "", true);
}

async function akisCalistir(s, metin, regen) {
  const son = s.mesajlar[s.mesajlar.length - 1];
  const hedef = document.querySelector(".mesaj.asistan:last-child .md");
  let toplam = "";
  try {
    const govde = govdeOlustur(s, metin, regen);
    for await (const ev of akis(govde)) {
      if (ev.type === "text") {
        toplam += ev.text;
        if (hedef) hedef.textContent = toplam;
      } else if (ev.type === "done") {
        son.meta = ev.meta || null;
        s.meta = son.meta;
      } else if (ev.type === "error") {
        throw new Error((ev.error && ev.error.message) || "stream error");
      }
    }
    son.metin = toplam;
    s.mesgul = false;
    kayit(`chat done (${toplam.length} chars)`);
    await veriYukle();
    yeniden();
  } catch (e) {
    son.metin = toplam;
    s.mesgul = false;
    s.hata = String(e.message || e);
    kayit(`chat error: ${s.hata}`);
    yeniden();
  }
}

// ---------- Settings ----------
function ayarlar() {
  const dilSec = h("select", { class: "sec", onchange: (e) => { durum.ayar.dil = e.target.value; ayarYaz(); yeniden(); } },
    h("option", { value: "en", selected: durum.ayar.dil !== "tr" }, "English"),
    h("option", { value: "tr", selected: durum.ayar.dil === "tr" }, "Turkce")
  );
  const sec = (alan, degerler) =>
    h("select", { class: "sec", onchange: (e) => { durum.ayar[alan] = e.target.value; ayarYaz(); } },
      ...degerler.map((d) => h("option", { value: d, selected: durum.ayar[alan] === d }, d))
    );

  const talimat = h("textarea", { class: "metin-alan", rows: "5", placeholder: t("instructions") }, durum.ayar.talimat || "");

  const sagSatirlar = durum.saglayicilar.map((p) =>
    h("div", { class: "sag-kart" },
      h("div", { class: "satir" },
        h("b", null, p.id),
        h("span", { class: p.hasKey ? "ok" : "kotu" }, p.hasKey ? "key ok" : "key -"),
        h("div", { class: "ara" }),
        h("span", { class: "soluk" }, `${p.models} models`),
        h("button", { class: "mini", onclick: async () => { const r = await gateway.saglayiciTest(p.id); kayit(`${p.id}: ${r.ok ? r.count + " models" : r.message}`); yeniden(); } }, t("test")),
        p.builtin ? null : h("button", { class: "mini tehlike", onclick: async () => { await gateway.saglayiciSil(p.id); await tazele(); } }, t("remove"))
      ),
      h("div", { class: "soluk" }, p.baseUrl)
    )
  );

  const form = {
    id: h("input", { class: "girdi", placeholder: t("id") }),
    baseUrl: h("input", { class: "girdi", placeholder: t("baseUrl") }),
    key: h("input", { class: "girdi", placeholder: t("key"), type: "password" }),
    adapter: h("select", { class: "sec" },
      h("option", { value: "openai" }, "openai"),
      h("option", { value: "anthropic" }, "anthropic"),
      h("option", { value: "google" }, "google")
    ),
  };

  const amacGirdi = h("input", { class: "girdi", value: amacMetni() });

  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, t("settings")),
      h("div", { class: "izgara" },
        h("div", null,
          h("div", { class: "bolum" }, t("language")),
          h("div", { class: "kart" },
            ayarSatiri(t("language"), dilSec),
            ayarSatiri(t("tier"), sec("tier", ["auto", "low", "medium", "high"])),
            ayarSatiri(t("effort"), sec("effort", ["low", "medium", "high"])),
            ayarSatiri(t("rounds"), sec("rounds", ["low", "medium", "high"]))
          ),
          h("div", { class: "bolum" }, t("instructions")),
          h("div", { class: "kart" },
            talimat,
            h("div", { class: "satir", style: { marginTop: "8px" } },
              h("button", { class: "mini", onclick: () => { durum.ayar.talimat = talimat.value; ayarYaz(); kayit("instructions saved"); } }, t("save"))
            )
          )
        ),
        h("div", null,
          h("div", { class: "bolum" }, t("providers")),
          h("div", { class: "kart" }, ...sagSatirlar,
            h("div", { class: "bolum" }, t("addProvider")),
            h("div", { class: "satir" }, form.id, form.baseUrl),
            h("div", { class: "satir" }, form.adapter, form.key,
              h("button", { class: "mini", onclick: async () => {
                try {
                  await gateway.saglayiciKaydet({ id: form.id.value.trim(), adapter: form.adapter.value, baseUrl: form.baseUrl.value.trim(), key: form.key.value.trim() });
                  await tazele();
                } catch (e) { kayit(`provider error: ${e.message}`); yeniden(); }
              } }, t("save"))
            )
          ),
          h("div", { class: "bolum" }, t("purposes")),
          h("div", { class: "kart" },
            h("div", { class: "soluk" }, t("purposesHint")),
            h("div", { class: "satir", style: { marginTop: "6px" } }, amacGirdi,
              h("button", { class: "mini", onclick: async () => {
                const modeller = amacGirdi.value.split(",").map((s) => s.trim()).filter(Boolean);
                try {
                  await gateway.amaclarKaydet({ chat: { models: modeller } });
                  await tazele();
                } catch (e) { kayit(`purposes error: ${e.message}`); yeniden(); }
              } }, t("save"))
            )
          )
        )
      )
    )
  );
}

function amacMetni() {
  const p = durum.amaclar && durum.amaclar.purposes && durum.amaclar.purposes.chat;
  return (p && p.models ? p.models : []).join(", ");
}

function ayarSatiri(ad, kontrol) {
  return h("div", { class: "satir" }, h("span", { class: "soluk" }, ad), h("div", { class: "ara" }), kontrol);
}

function ayarYaz() {
  localStorage.setItem("sakai_ayar", JSON.stringify(durum.ayar));
  yerel.prefs.set(durum.ayar).catch(() => {});
}

// ---------- Files ----------
function dosyalar(s) {
  s.kok = s.kok || localStorage.getItem("sakai_kok") || "";
  s.girdiler = s.girdiler || [];
  s.secili = s.secili || "";
  s.icerik = s.icerik || "";

  const ust = h("div", { class: "satir" },
    h("span", { class: "soluk" }, t("path")),
    h("input", { class: "girdi", value: s.kok, onchange: (e) => { s.kok = e.target.value; localStorage.setItem("sakai_kok", s.kok); dosyaYukle(s); } }),
    h("button", { class: "mini", onclick: () => { s.kok = s.kok.split(/[\\/]/).slice(0, -1).join("/"); localStorage.setItem("sakai_kok", s.kok); dosyaYukle(s); } }, t("up")),
    h("button", { class: "mini", onclick: async () => { const r = await yerel.dosya.sec(); if (r && r.path) { s.kok = r.path; localStorage.setItem("sakai_kok", s.kok); dosyaYukle(s); } } }, t("choose")),
    h("button", { class: "mini", onclick: () => dosyaKaydet(s) }, t("save"))
  );

  const liste = h("div", { class: "liste" });
  (s.girdiler || []).forEach((g) => {
    liste.appendChild(h("button", { class: "liste-satir" + (s.secili === g.yol ? " secili" : ""), onclick: () => g.klasor ? (s.kok = s.kok.replace(/\/$/, "") + "/" + g.ad, localStorage.setItem("sakai_kok", s.kok), dosyaYukle(s)) : dosyaAc(s, g.yol) },
      h("span", null, g.klasor ? "› " + g.ad : "  " + g.ad)
    ));
  });

  const editor = h("textarea", { class: "metin-alan kod-alan", oninput: (e) => { s.icerik = e.target.value; s.kirli = true; } }, s.icerik);

  return h("div", { class: "dosya-ekran" },
    ust,
    h("div", { class: "dosya-govde" },
      h("div", { class: "kart dosya-agac" }, liste),
      h("div", { class: "kart dosya-editor" },
        h("div", { class: "satir" },
          h("span", { class: "soluk" }, s.secili || t("noFile")),
          h("div", { class: "ara" }),
          s.kirli ? h("span", { class: "uyari" }, t("dirty")) : null
        ),
        editor
      )
    )
  );
}

async function dosyaYukle(s) {
  const sekme = s || durum.sekmeler[durum.aktif];
  if (!sekme || sekme.tur !== "files") return;
  try {
    if (sekme.kok) await yerel.dosya.kok(sekme.kok);
    sekme.girdiler = await yerel.dosya.liste("");
    sekme.hata = "";
  } catch (e) {
    sekme.hata = String(e.message || e);
  }
  yeniden();
}

async function dosyaAc(s, yol) {
  try {
    s.icerik = await yerel.dosya.oku(yol);
    s.secili = yol;
    s.kirli = false;
  } catch (e) {
    s.hata = String(e.message || e);
  }
  yeniden();
}

async function dosyaKaydet(s) {
  if (!s.secili) return;
  const alan = document.querySelector(".dosya-editor textarea");
  const icerik = alan ? alan.value : s.icerik;
  const r = await yerel.dosya.yaz(s.secili, icerik);
  if (r && r.ok) { s.kirli = false; kayit(`saved: ${s.secili}`); }
  else { s.hata = (r && r.message) || "save failed"; }
  yeniden();
}

// ---------- Terminal ----------
function terminal(s) {
  s.cikti = s.cikti || "";
  const cikti = h("pre", { class: "term-cikti" }, s.cikti || "");
  const girdi = h("input", { class: "girdi term-girdi", placeholder: "command...", value: s.girdi || "", oninput: (e) => { s.girdi = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") termCalistir(s); } });
  return h("div", { class: "term" },
    h("div", { class: "satir" },
      h("h1", { class: "sayfa-baslik" }, t("terminal")),
      h("div", { class: "ara" }),
      h("button", { class: "mini", onclick: () => { s.cikti = ""; yeniden(); } }, t("clear"))
    ),
    h("div", { class: "soluk" }, t("termHint")),
    h("div", { class: "kart term-kutu" }, cikti),
    h("div", { class: "satir" },
      h("span", { class: "soluk" }, "›"),
      girdi,
      h("button", { class: "mini", onclick: () => termCalistir(s) }, t("run"))
    )
  );
}

async function termCalistir(s) {
  const komut = (s.girdi || "").trim();
  if (!komut) return;
  s.girdi = "";
  s.cikti += `> ${komut}\n`;
  yeniden();
  try {
    const r = await fetch("/api/term/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cmd: komut }) }).then((x) => x.json());
    s.cikti += (r.cikti || "") + "\n";
  } catch (e) {
    s.cikti += `error: ${e.message}\n`;
  }
  yeniden();
}

// ---------- Browser ----------
function tarayici(s) {
  s.url = s.url || "https://";
  const adres = h("input", { class: "girdi", value: s.url, oninput: (e) => { s.url = e.target.value; }, onkeydown: (e) => { if (e.key === "Enter") tarayiciAc(s); } });
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, t("browser")),
      h("div", { class: "satir", style: { marginTop: "14px" } },
        adres,
        h("button", { class: "mini", onclick: () => tarayiciAc(s) }, t("openWindow")),
        h("button", { class: "mini", onclick: () => window.open(s.url, "_blank") }, t("openBrowser"))
      ),
      s.mesaj ? h("div", { class: "soluk", style: { marginTop: "8px" } }, s.mesaj) : null
    )
  );
}

async function tarayiciAc(s) {
  try {
    const r = await fetch("/api/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: s.url }) }).then((x) => x.json());
    s.mesaj = r.ok ? `opened: ${s.url}` : r.message;
  } catch (e) {
    s.mesaj = String(e.message || e);
  }
  yeniden();
}

// ---------- Logs ----------
function loglar() {
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, t("logsTitle")),
      h("div", { class: "kart" },
        durum.kayitlar.length
          ? h("pre", { class: "loglar" }, durum.kayitlar.join("\n"))
          : h("div", { class: "bos" }, t("logsEmpty"))
      )
    )
  );
}

function basit(tur) {
  return h("div", { class: "kaydir" }, h("div", { class: "orta" }, h("h1", { class: "sayfa-baslik" }, t(tur))));
}

// ---------- baslat ----------
async function baslat() {
  try {
    const p = await yerel.prefs.get();
    if (p && p.dil) durum.ayar = { ...durum.ayar, ...p };
  } catch {}
  try {
    const yerelAyar = JSON.parse(localStorage.getItem("sakai_ayar") || "null");
    if (yerelAyar) durum.ayar = { ...durum.ayar, ...yerelAyar };
  } catch {}
  await veriYukle();
  yeniden();
  setInterval(async () => { await veriYukle(); yeniden(); }, 20000);
}

document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    const s = durum.sekmeler[durum.aktif];
    if (s && s.tur === "files") { e.preventDefault(); dosyaKaydet(s); }
  }
});

baslat();
