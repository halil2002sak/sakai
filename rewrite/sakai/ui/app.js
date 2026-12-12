// app.js - sakai arayuzu (saf JS, Rust/WebView2 kabugu)
// Duzen: baslik+sekmeler, panel, durum cubugu. Eski surumun kabuk tasarimi.

import { h, ciz } from "./h.js";

const KOK = document.getElementById("kok");
const SORGU = new URLSearchParams(location.search);
const OTO = SORGU.get("prompt") || "";

const SEVIYELER = ["auto", "low", "medium", "high"];
function seviyeOku(anahtar, varsayilan = "auto") {
  const v = localStorage.getItem(anahtar);
  return SEVIYELER.includes(v) ? v : varsayilan;
}
function seviyeEtiket(alan, v) {
  if (v === "auto") return "Auto";
  if (alan === "effort") return v === "low" ? "3k" : v === "medium" ? "5k" : "8k";
  if (alan === "turns") return v === "low" ? "2" : v === "medium" ? "4" : "6";
  return v === "low" ? "Low" : v === "medium" ? "Medium" : "High";
}

const durum = {
  sekmeler: [{ id: 1, tur: "home" }],
  aktif: 0,
  sonraki: 2,
  meta: null,
  threadler: [],
  durum: "ready",
  menuAcik: false,
  pencereAcik: false,
  paletAcik: false,
  paletQ: "",
  paletSec: 0,
  bilgiAcik: false,
  onay: null,
  kisiAcik: false,
  ayarDuzenle: false,
  medya: localStorage.getItem("sakai_medya") !== "false",
  seviye: {
    intelligence: seviyeOku("sakai_tier", "auto"),
    effort: seviyeOku("sakai_effort", "low"),
    turns: seviyeOku("sakai_rounds", "low"),
  },
  dil: localStorage.getItem("sakai_lang") || "en",
  ai: localStorage.getItem("sakai_ai") !== "false",
  giris: localStorage.getItem("sakai_giris") === "true",
  bolt: localStorage.getItem("sakai_bolts") !== "false",
  havuzlar: null,
  kabuklar: [],
  kabuk: localStorage.getItem("sakai_kabuk") || "",
  gezinti: oku("sakai_gezinti", []),
};
if (!Array.isArray(durum.gezinti)) durum.gezinti = [];

const ADLAR = {
  home: "Home", chat: "Chat", sessions: "Sessions", files: "Files",
  terminal: "Terminal", browser: "Browser", settings: "Settings", logs: "Logs",
};

function oku(anahtar, ilk) {
  try {
    const v = JSON.parse(localStorage.getItem(anahtar) || "null");
    return v === null || v === undefined ? ilk : v;
  } catch { return ilk; }
}
function yaz(anahtar, v) {
  try { localStorage.setItem(anahtar, JSON.stringify(v)); } catch {}
}

/* ---- ikonlar (el cizimi, lucide tarzi ince cizgiler) ---- */
const IKONLAR = {
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  minus: '<path d="M5 12h14"/>',
  kare: '<rect x="4" y="4" width="16" height="16" rx="2"/>',
  daha: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  yukari: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  sol: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  sag: '<path d="M5 12h14M12 5l7 7-7 7"/>',
  yenile: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>',
  geriYukle: '<path d="M3 12a9 9 0 1 0 2.64-6.36L3 8"/><path d="M3 3v5h5"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  kilit: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  disari: '<path d="M15 3h6v6"/><path d="M10 14L21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  ara: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sohbet: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  ev: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  terminal: '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
  dosya: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  klasor: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  klasorAcik: '<path d="m2 10 1.5-4A2 2 0 0 1 5.4 4.5h5.4a2 2 0 0 1 1.69.9L13.7 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>',
  kaydet: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8"/><path d="M7 3v5h8"/>',
  cop: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6M14 11v6"/>',
  ayar: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3"/><path d="M14 2v4M8 10v4M16 18v4"/>',
  bilgi: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  isaret: '<path d="M20 6 9 17l-5-5"/>',
  asagi: '<path d="m6 9 6 6 6-6"/>',
  kopya: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  arsiv: '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
  resim: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  video: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  ses: '<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"/>',
  gunluk: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
};

function svgStr(ad, boyut = 14) {
  return `<svg width="${boyut}" height="${boyut}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKONLAR[ad] || ""}</svg>`;
}
function ikon(ad, boyut = 14) {
  return h("span", { class: "ic", html: svgStr(ad, boyut) });
}
window.__sakaiMax = (v) => {
  const b = document.querySelector("button[data-max]");
  if (b) b.innerHTML = svgStr("kare", v ? 9 : 11);
};
window.__sakaiPrefs = (p) => {
  durum.giris = !!p?.startAtLogin;
  localStorage.setItem("sakai_giris", String(durum.giris));
  yeniden();
};
function ikonDugme(ad, baslik, onclick, secili = false, engelli = false) {
  return h("button", {
    type: "button", class: "ikon" + (secili ? " aktif" : ""), title: baslik, "aria-label": baslik,
    disabled: engelli, onclick,
  }, ikon(ad, 15));
}
function logoKelime(genislik = 58) {
  return h("span", { class: "kelime-logo", style: { width: genislik + "px" }, role: "img", "aria-label": "sakai" });
}

/* ---- temalar ---- */
const TEMA_RENKLERI = ["bg", "bg-2", "panel", "panel-2", "panel-3", "line", "line-2", "text", "muted", "faint", "accent", "accent-soft", "ok", "bad", "warn", "ok-bg", "ok-line", "bad-bg", "bad-line", "danger-bg", "danger-solid", "scroll", "scroll-hover"];
const HAZIR_TEMALAR = [
  { id: "graphite", ad: "Graphite", dark: true, colors: { bg: "#050505", "bg-2": "#0a0a0b", panel: "#0c0c0e", "panel-2": "#111114", "panel-3": "#17171b", line: "#1e1e22", "line-2": "#2a2a30", text: "#ececef", muted: "#8b8b93", faint: "#5f5f68", accent: "#b9b9c2", "accent-soft": "#2a2a33", ok: "#6fd08c", bad: "#ff7b72", warn: "#e3b341", "ok-bg": "#12241a", "ok-line": "#24452f", "bad-bg": "#241315", "bad-line": "#4a2027", "danger-bg": "#2a1a1c", "danger-solid": "#8a2424", scroll: "#272d36", "scroll-hover": "#333a45" } },
  { id: "slate", ad: "Slate", dark: true, colors: { bg: "#080a0e", "bg-2": "#0b0e13", panel: "#0d1117", "panel-2": "#121821", "panel-3": "#18202b", line: "#1d2634", "line-2": "#2a3648", text: "#e6ebf3", muted: "#93a0b4", faint: "#647184", accent: "#a9bcd8", "accent-soft": "#243044", ok: "#6fd08c", bad: "#ff8a80", warn: "#e3b341", "ok-bg": "#12241a", "ok-line": "#24452f", "bad-bg": "#2a1518", "bad-line": "#52242a", "danger-bg": "#2b1a1d", "danger-solid": "#8a2424", scroll: "#2a3546", "scroll-hover": "#38475d" } },
  { id: "paper", ad: "Paper", dark: false, colors: { bg: "#f3f3ef", "bg-2": "#ecece6", panel: "#fbfbf8", "panel-2": "#f6f6f1", "panel-3": "#eaeae3", line: "#deded4", "line-2": "#c9c9be", text: "#1b1b19", muted: "#5c5c55", faint: "#8a8a80", accent: "#2b2b27", "accent-soft": "#e2e2d8", ok: "#2f7d4a", bad: "#b3261e", warn: "#8a6100", "ok-bg": "#e3f2e8", "ok-line": "#bfdccb", "bad-bg": "#f8e4e2", "bad-line": "#e6c3bf", "danger-bg": "#f7e3e1", "danger-solid": "#b3261e", scroll: "#c9c9be", "scroll-hover": "#b5b5a8" } },
];
let ozelTemalar = (Array.isArray(oku("sakai_temalar", [])) ? oku("sakai_temalar", []) : [])
  .filter((t) => t && typeof t.id === "string" && t.id.startsWith("t-") && t.colors)
  .map((t) => {
    const colors = {};
    for (const k of TEMA_RENKLERI) colors[k] = /^#[0-9a-f]{6}$/i.test(t.colors[k] || "") ? t.colors[k] : HAZIR_TEMALAR[0].colors[k];
    return { id: t.id, ad: typeof t.ad === "string" && t.ad.trim() ? t.ad : "Custom", dark: t.dark !== false, colors };
  });
let temaDuzenle = null;

function tumTemalar() { return [...HAZIR_TEMALAR, ...ozelTemalar]; }
function aktifTemaId() { return localStorage.getItem("sakai_tema") || "graphite"; }
function aktifTema() { return tumTemalar().find((t) => t.id === aktifTemaId()) || HAZIR_TEMALAR[0]; }
function temaDegiskenleri(t) {
  const kok = document.documentElement;
  for (const k of TEMA_RENKLERI) kok.style.setProperty("--" + k, t.colors[k]);
  kok.style.colorScheme = t.dark ? "dark" : "light";
}
function temaSec(id) {
  localStorage.setItem("sakai_tema", id);
  temaDegiskenleri(aktifTema());
  yeniden();
}
function ozelTemalariKaydet() { yaz("sakai_temalar", ozelTemalar); }
function temaKaydet(t, tazele = true) {
  const i = ozelTemalar.findIndex((x) => x.id === t.id);
  if (i >= 0) ozelTemalar[i] = t;
  else if (t.id.startsWith("t-")) ozelTemalar.push(t);
  ozelTemalariKaydet();
  if (aktifTemaId() === t.id) temaDegiskenleri(t);
  if (tazele) yeniden();
}

/* ---- yardimcilar ---- */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function tarih(ts) {
  const d = new Date(Number(ts) || 0);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString();
}
function hostOf(u) {
  try { return new URL(u).host.replace(/^www\./, ""); } catch { return String(u || ""); }
}

async function api(yol, secenek) {
  const r = await fetch(yol, secenek);
  const t = await r.text();
  let v = null;
  try { v = t ? JSON.parse(t) : null; } catch { v = null; }
  if (!r.ok) throw new Error((v && v.message) || `HTTP ${r.status}`);
  return v;
}

const TR_SOZLUK = {
  "Home": "Ana sayfa", "Chat": "Sohbet", "Sessions": "Oturumlar", "Files": "Dosyalar",
  "Terminal": "Terminal", "Browser": "Tarayıcı", "Settings": "Ayarlar", "Logs": "Günlükler",
  "New tab": "Yeni sekme", "Close tab": "Sekmeyi kapat", "Close": "Kapat", "Minimize": "Küçült",
  "Maximize": "Büyüt", "Restore": "Geri yükle", "Window": "Pencere",
  "Connected · local · API": "Bağlı · yerel · API", "Offline": "Çevrimdışı", "Restart": "Yeniden başlat",
  "Terminal shell": "Terminal kabuğu", "Persona": "Persona", "Default": "Varsayılan",
  "Manage personas": "Personaları yönet", "Shortcuts": "Kısayollar",
  "Command palette": "Komut paleti", "Search commands": "Komut ara", "No commands.": "Komut yok.",
  "Enter to open · Esc to close": "Açmak için Enter · Kapatmak için Esc",
  "Tab": "Sekme", "Theme": "Tema", "Info": "Bilgi", "Level": "Seviye",
  "New chat": "Yeni sohbet", "Search sessions": "Oturumlarda ara", "Archive": "Arşiv",
  "Delete session?": "Oturum silinsin mi?", "Move to archive? It stays for 30 days.": "Arşive taşınsın mı? 30 gün saklanır.",
  "Delete permanently?": "Kalıcı olarak silinsin mi?", "This chat will be deleted permanently.": "Bu sohbet kalıcı olarak silinecek.",
  "Delete": "Sil", "Cancel": "Vazgeç", "Restore": "Geri al", "Untitled": "Başlıksız",
  "No sessions yet.": "Henüz oturum yok.", "Archive is empty.": "Arşiv boş.",
  "Delete session": "Oturumu sil", "Delete permanently": "Kalıcı sil",
  "What are we working on?": "Neyin üzerinde çalışıyoruz?",
  "Explain an error": "Bir hatayı açıkla", "Summarize a document": "Bir belgeyi özetle", "Plan a small task": "Küçük bir görev planla",
  "Ask anything. Sakai picks the model.": "Bir şey sor. Sakai modeli seçer.",
  "Thinking": "Düşünüyor", "copy": "kopyala", "regenerate": "yeniden üret", "why?": "neden?",
  "Send": "Gönder", "Attach": "Ekle", "Remove": "Kaldır", "Image": "Resim", "Video": "Video", "Audio": "Ses",
  "Open a page": "Bir sayfa aç", "Enter an address above.": "Yukarıya bir adres girin.",
  "Address": "Adres", "Back": "Geri", "Forward": "İleri", "Reload": "Yenile",
  "Open in a new tab": "Yeni sekmede aç", "Open": "Aç",
  "Your local workstation.": "Yerel çalışma alanınız.",
  "Recent sessions": "Son oturumlar", "Recent sites": "Son siteler",
  "No folder": "Klasör yok", "Folder path": "Klasör yolu", "Open folder": "Klasör aç",
  "Choose a folder to browse and edit files.": "Dosyaları göz atıp düzenlemek için bir klasör seçin.",
  "Pick a file from the tree.": "Ağaçtan bir dosya seçin.",
  "Save": "Kaydet", "New file": "Yeni dosya", "New file path": "Yeni dosya yolu",
  "Settings": "Ayarlar", "View": "Görünüm", "Edit": "Düzenle",
  "General": "Genel", "Connection, name and display.": "Bağlantı, isim ve görünüm.",
  "Connection": "Bağlantı", "Name": "İsim", "Shown in the greeting.": "Selamlaba gösterilir.",
  "Your name": "İsminiz", "Gateway": "Geçit", "embedded": "gömülü", "Status": "Durum",
  "Selection": "Seçim", "auto": "otomatik", "Start at login": "Başlangıçta başlat",
  "Account": "Hesap", "Your local profile.": "Yerel profiliniz.", "No name": "İsimsiz",
  "local account": "yerel hesap", "Sessions": "Oturumlar", "Messages": "Mesajlar", "Models": "Modeller",
  "Tools": "Araçlar", "Agents": "Ajanlar", "Flows": "Akışlar", "Swarms": "Sürüler",
  "Language": "Dil", "DB": "DB", "Version": "Sürüm", "Local SQLite": "Yerel SQLite",
  "Appearance": "Görünüm", "Themes change colors only. Layout stays the same.": "Temalar yalnızca renkleri değiştirir; düzen aynı kalır.",
  "Dark": "Koyu", "Light": "Açık", "New theme": "Yeni tema", "Custom": "Özel",
  "All models in one panel.": "Tüm modeller tek panelde.", "Search models": "Model ara",
  "Modality helpers": "Medya yardımcıları", "Media goes to helper models.": "Medya, yardımcı modellere gider.",
  "Low": "Düşük", "Medium": "Orta", "High": "Yüksek", "Default": "Varsayılan",
  "No models match.": "Eşleşen model yok.", "Reasoning": "Muhakeme",
  "Select all": "Tümünü seç", "Turn on": "Aç", "Turn off": "Kapat", "Clear": "Temizle",
  "Purposes": "Amaçlar", "Which models each task may use.": "Her görevin hangi modelleri kullanabileceği.",
  "Pick which models the chat may use. Nothing selected means all models.": "Sohbetin hangi modelleri kullanabileceğini seçin. Seçim yoksa tüm modeller kullanılır.",
  "Chat": "Sohbet", "All models": "Tüm modeller", "Choose models": "Model seç", "Use all": "Tümünü kullan",
  "Tasks use a single model.": "Görevler tek model kullanır.",
  "Embed": "Gömme", "Rerank": "Yeniden sıralama", "Safety": "Güvenlik", "Pii": "Kişisel veri",
  "Translate": "Çeviri", "Decide": "Karar",
  "Connections": "Bağlantılar", "Model providers and keys.": "Model sağlayıcıları ve anahtarlar.",
  "Add provider": "Sağlayıcı ekle", "Built-in": "Yerleşik", "Key set": "Anahtar var", "No key": "Anahtar yok",
  "Test": "Test et", "Testing…": "Sınıyor…", "Adapter": "Adaptör", "Base URL": "Temel URL", "API key": "API anahtarı",
  "Stored locally. Never shown again.": "Yerelde saklanır. Bir daha gösterilmez.",
  "No providers yet.": "Henüz sağlayıcı yok.", "Edit provider": "Sağlayıcıyı düzenle",
  "Delete provider?": "Sağlayıcı silinsin mi?", "will be removed.": "kaldırılacak.",
  "Persona": "Persona", "Instruction profiles for chat.": "Sohbet için talimat profilleri.",
  "Profiles": "Profiller", "New": "Yeni", "Base": "Temel", "Unnamed": "İsimsiz",
  "Instructions": "Talimatlar", "Delete persona?": "Persona silinsin mi?",
  "The default profile uses the base instructions above.": "Varsayılan profil yukarıdaki temel talimatları kullanır.",
  "Appended to the base instructions.": "Temel talimatlara eklenir.",
  "API": "API", "Embedded local API. No server, no port.": "Gömülü yerel API. Sunucu yok, port yok.",
  "Connected · local": "Bağlı · yerel", "Base": "Temel", "Copy": "Kopyala", "Copied": "Kopyalandı",
  "Endpoints": "Uçlar", "Example": "Örnek",
  "Advanced": "Gelişmiş", "Technical details of this install.": "Bu kurulumun teknik ayrıntıları.",
  "Events": "Olaylar", "No events yet.": "Henüz olay yok.",
  "Why?": "Neden?", "Message": "Mesaj", "Model": "Model", "Settings": "Ayarlar", "Pick": "Seçim",
  "Judge": "Hakem", "Auto": "Otomatik", "Tools": "Araçlar", "Usage": "Kullanım", "Answer": "Cevap",
  "No decision details recorded.": "Karar ayrıntısı kaydedilmemiş.",
  "About sakai": "sakai hakkında", "A local workstation. Chats, files and settings stay on this device.": "Yerel bir çalışma alanı. Sohbetler, dosyalar ve ayarlar bu cihazda kalır.",
  "Database": "Veritabanı", "Data": "Veri", "local": "yerel",
  "Intelligence": "Zeka", "Passes": "Tur", "New persona": "Yeni persona",
};
const TR_DESENLER = [
  [/^(\d+) sessions$/, "$1 oturum"],
  [/^(\d+) session$/, "$1 oturum"],
  [/^(\d+) events$/, "$1 olay"],
  [/^(\d+) event$/, "$1 olay"],
  [/^(\d+) messages$/, "$1 mesaj"],
  [/^(\d+) models$/, "$1 model"],
  [/^(\d+)\/(\d+) enabled$/, "$1/$2 etkin"],
  [/^(\d+) selected$/, "$1 seçili"],
  [/^(\d+) models found$/, "$1 model bulundu"],
  [/^Appearance: (.+)$/, "Görünüm: $1"],
  [/^Intelligence: (.+)$/, "Zeka: $1"],
  [/^Custom (\d+)$/, "Özel $1"],
  [/^(\d+)s$/, "$1sn"],
];
function cevirMetin(metin) {
  const bosluk = metin.match(/^(\s*)(.*?)(\s*)$/s);
  if (!bosluk) return metin;
  const [, on, govde, son] = bosluk;
  if (TR_SOZLUK[govde]) return on + TR_SOZLUK[govde] + son;
  for (const [desen, yerine] of TR_DESENLER) {
    if (desen.test(govde)) return on + govde.replace(desen, yerine) + son;
  }
  return metin;
}
function cevirDom(kok) {
  if (durum.dil !== "tr") return;
  const atla = (el) => el.closest && el.closest(".mesajlar,.term-cikti,.dosya-agac,.olay-liste,.api-kod,.mono,textarea");
  const yuruyucu = document.createTreeWalker(kok, NodeFilter.SHOW_TEXT);
  const dugumler = [];
  while (yuruyucu.nextNode()) dugumler.push(yuruyucu.currentNode);
  for (const d of dugumler) {
    if (!d.parentElement || atla(d.parentElement)) continue;
    const yeni = cevirMetin(d.nodeValue);
    if (yeni !== d.nodeValue) d.nodeValue = yeni;
  }
  kok.querySelectorAll("[title],[placeholder]").forEach((el) => {
    if (atla(el)) return;
    for (const ad of ["title", "placeholder"]) {
      const v = el.getAttribute(ad);
      if (v) {
        const yeni = cevirMetin(v);
        if (yeni !== v) el.setAttribute(ad, yeni);
      }
    }
  });
}

function yeniden() {
  ciz(KOK, gorunum());
  cevirDom(KOK);
  setTimeout(browserSenkr, 0);
}

/* ---- sekmeler ---- */
function sekmeleriKaydet() {
  yaz("sakai_sekmeler", durum.sekmeler.map((s) => ({ id: s.id, tur: s.tur, threadId: s.threadId || "", url: s.url || "" })));
  yaz("sakai_aktif", durum.sekmeler[durum.aktif]?.id ?? "");
}
function sekmeleriYukle() {
  const kayit = oku("sakai_sekmeler", []);
  if (!Array.isArray(kayit) || !kayit.length) return;
  const list = kayit
    .filter((s) => s && ADLAR[s.tur] && s.id)
    .map((s) => ({ ...s, threadId: s.threadId || "", url: s.url || "", adres: s.url || "", mesajlar: [], girdi: "", mesgul: false }));
  if (!list.length) return;
  durum.sekmeler = list;
  durum.sonraki = Math.max(...list.map((s) => Number(s.id) || 0)) + 1;
  const aktifId = oku("sakai_aktif", "");
  const i = list.findIndex((s) => String(s.id) === String(aktifId));
  durum.aktif = i >= 0 ? i : 0;
}

function yeniSekme(tur, ek = {}) {
  return { id: durum.sonraki++, tur, mesajlar: [], girdi: "", mesgul: false, ...ek };
}
function sekmeAc(tur, ek) {
  if (!ADLAR[tur]) return;
  let i;
  if (tur === "browser") {
    const url = ek?.url || "";
    durum.sekmeler.push(yeniSekme("browser", { url, adres: url }));
    i = durum.sekmeler.length - 1;
  } else if (tur === "chat") {
    i = durum.sekmeler.findIndex((s) => s.tur === "chat" && !s.threadId && !s.mesajlar.length);
    if (i < 0) { durum.sekmeler.push(yeniSekme("chat", { threadId: "" })); i = durum.sekmeler.length - 1; }
  } else {
    i = durum.sekmeler.findIndex((s) => s.tur === tur);
    if (i < 0) { durum.sekmeler.push(yeniSekme(tur)); i = durum.sekmeler.length - 1; }
  }
  durum.aktif = i;
  durum.sekmeler[i].odak = true;
  sekmeleriKaydet();
  yeniden();
  const s = durum.sekmeler[i];
  if (tur === "files") dosyaKokGetir(s);
}
function yeniSohbet() { sekmeAc("chat"); }

function sekmeKapat(id) {
  const i = durum.sekmeler.findIndex((s) => s.id === id);
  if (i < 0) return;
  durum.sekmeler.splice(i, 1);
  if (!durum.sekmeler.length) durum.sekmeler.push(yeniSekme("home"));
  durum.aktif = Math.min(durum.aktif, durum.sekmeler.length - 1);
  sekmeleriKaydet();
  yeniden();
}

function sekmeAd(s) {
  if (s.tur === "chat") {
    if (!s.threadId) return "Chat";
    return durum.threadler.find((t) => t.id === s.threadId)?.title || "Untitled";
  }
  if (s.tur === "browser") return s.url ? hostOf(s.url) || "Browser" : "Browser";
  return ADLAR[s.tur] || s.tur;
}
function sekmeIkonAd(s) {
  return { home: "ev", chat: "sohbet", sessions: "sohbet", browser: "globe", terminal: "terminal", files: "dosya", settings: "ayar", logs: "gunluk" }[s.tur] || "sohbet";
}

let surukleId = null;

/* ---- iskelet ---- */
function gorunum() {
  const s = durum.sekmeler[durum.aktif];
  return h("div", { class: "uygulama" },
    baslik(),
    h("div", { class: "icerik" }, h("div", { class: "panel" }, ekran(s))),
    durumCubugu(),
    durum.onay ? onayDialog() : null,
    durum.bilgiAcik ? bilgiDialog() : null,
    durum.paletAcik ? paletDialog() : null
  );
}

function baslik() {
  const sekmeler = durum.sekmeler.map((s, i) =>
    h("div", {
      class: "sekme" + (i === durum.aktif ? " aktif" : ""),
      draggable: "true",
      "data-id": String(s.id),
      title: sekmeAd(s),
      onclick: () => { durum.aktif = i; durum.sekmeler[i].odak = true; if (s.tur === "logs") s._gunlukYuklendi = false; sekmeleriKaydet(); yeniden(); },
      onmousedown: (e) => { if (e.button === 1) { e.preventDefault(); sekmeKapat(s.id); } },
      ondragstart: (e) => { surukleId = s.id; try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(s.id)); } catch {} },
      ondragover: (e) => {
        e.preventDefault();
        if (!surukleId || surukleId === s.id) return;
        const kap = e.currentTarget.parentElement;
        const fromEl = kap.querySelector(`.sekme[data-id="${surukleId}"]`);
        if (!fromEl || fromEl === e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left + r.width / 2) kap.insertBefore(fromEl, e.currentTarget);
        else kap.insertBefore(fromEl, e.currentTarget.nextSibling);
      },
      ondragend: () => {
        if (surukleId === null) return;
        const kap = document.querySelector(".baslik-sekmeler");
        if (kap) {
          const sira = [...kap.querySelectorAll(".sekme")].map((el) => Number(el.dataset.id));
          const harita = new Map(durum.sekmeler.map((x) => [x.id, x]));
          const yeni = sira.map((id) => harita.get(id)).filter(Boolean);
          if (yeni.length === durum.sekmeler.length) {
            const aktifId = durum.sekmeler[durum.aktif]?.id;
            durum.sekmeler = yeni;
            durum.aktif = Math.max(0, yeni.findIndex((x) => x.id === aktifId));
          }
        }
        surukleId = null;
        sekmeleriKaydet();
        yeniden();
      },
    },
      h("span", { class: "sekme-ikon" }, ikon(sekmeIkonAd(s), 12)),
      h("span", { class: "sekme-ad" }, sekmeAd(s)),
      h("button", { type: "button", class: "sekme-kapat", title: "Close tab",
        onclick: (e) => { e.stopPropagation(); sekmeKapat(s.id); } }, ikon("x", 10))
    )
  );

  const menuTurler = [["home", "Home"], ["chat", "Chat"], ["sessions", "Sessions"], ["browser", "Browser"], ["terminal", "Terminal"], ["files", "Files"], ["logs", "Logs"], ["settings", "Settings"]];

  return h("header", { class: "baslik" },
    h("button", { type: "button", class: "baslik-marka", title: "Home", onclick: () => sekmeAc("home") }, logoKelime(58)),
    h("div", { class: "baslik-sekmeler" }, ...sekmeler),
    h("div", { class: "sekme-ekle-kap" },
      h("button", { type: "button", class: "sekme-ekle" + (durum.menuAcik ? " acik" : ""), title: "New tab",
        onclick: () => { durum.menuAcik = !durum.menuAcik; yeniden(); } }, ikon("plus", 13)),
      durum.menuAcik ? h("div", { class: "sekme-menu" },
        ...menuTurler.map(([tur, ad]) => h("button", { type: "button", onclick: () => { durum.menuAcik = false; sekmeAc(tur); } }, ad))
      ) : null
    ),
    h("div", { class: "baslik-sag" },
      h("div", { class: "pencere" + (durum.pencereAcik ? " acik" : "") },
        h("div", { class: "pencere-grup" },
          h("button", { type: "button", title: "Minimize", onclick: () => { window.sakaiWin?.minimize(); durum.pencereAcik = false; yeniden(); } }, ikon("minus", 14)),
          h("button", { type: "button", title: "Maximize", "data-max": "", onclick: () => window.sakaiWin?.toggleMax() }, ikon("kare", 11)),
          h("button", { type: "button", class: "kapat", title: "Close", onclick: () => window.sakaiWin?.close() }, ikon("x", 13))
        ),
        h("button", { type: "button", class: "pencere-tek", title: "Window", onclick: () => { durum.pencereAcik = !durum.pencereAcik; yeniden(); } }, ikon("daha", 15))
      )
    )
  );
}

function cycDugme(etiket, alan, anahtar) {
  const deger = durum.seviye[alan];
  const sonraki = SEVIYELER[(SEVIYELER.indexOf(deger) + 1) % SEVIYELER.length];
  return h("button", {
    type: "button", class: `cyc v-${deger}`,
    title: `${etiket}: ${seviyeEtiket(alan, deger)} → ${seviyeEtiket(alan, sonraki)}`,
    onclick: () => { durum.seviye[alan] = sonraki; localStorage.setItem(anahtar, sonraki); yeniden(); },
  }, h("span", { class: "cyc-ad" }, etiket), h("span", { class: "cyc-deger" }, seviyeEtiket(alan, deger)));
}

function durumCubugu() {
  const m = durum.meta;
  const aktif = durum.sekmeler[durum.aktif];
  const hata = durum.durum === "error";
  return h("footer", { class: "durum" },
    h("div", { class: "durum-sol" },
      h("button", {
        type: "button", class: "durum-nokta", title: hata ? "Offline" : "Connected · local · API",
        onclick: () => { sekmeAc("settings"); setTimeout(() => document.getElementById("ayar-api")?.scrollIntoView({ behavior: "smooth" }), 80); },
      },
        h("span", { class: "nokta " + (hata ? "kotu" : "iyi") })),
      aktif?.tur === "terminal"
        ? h("span", { class: "durum-term" },
            kabukSecimi(false, "durum-sec"),
            h("button", {
              type: "button", class: "durum-term-btn", title: "Restart",
              onclick: () => { window.__sakaiTermTemizle?.(); window.sakaiWin?.termRestart(); },
            }, ikon("yenile", 12)))
        : null
    ),
    h("div", { class: "durum-orta" },
      cycDugme("Intelligence", "intelligence", "sakai_tier"),
      cycDugme("Reasoning", "effort", "sakai_effort"),
      cycDugme("Passes", "turns", "sakai_rounds")
    ),
    h("div", { class: "durum-sag" },
      h("div", { class: "durum-menu-kap" },
        h("button", {
          type: "button", class: "durum-kisi", title: "Persona", "aria-expanded": String(durum.kisiAcik),
          onclick: () => { durum.kisiAcik = !durum.kisiAcik; yeniden(); },
        }, h("span", { class: "durum-kisi-ad" }, aktifProfil()?.ad || "Default"), ikon("asagi", 12)),
        durum.kisiAcik ? h("div", { class: "durum-menu" },
          h("span", { class: "durum-menu-bas" }, "Persona"),
          ...profiller.map((p) =>
            h("button", {
              type: "button", class: p.id === aktifProfilId ? "secili" : "",
              onclick: () => { aktifProfilId = p.id; localStorage.setItem("sakai_profil", p.id); profillerKaydet(); durum.kisiAcik = false; yeniden(); },
            }, h("span", null, p.ad || "Unnamed"), p.id === aktifProfilId ? ikon("isaret", 12) : null)),
          h("div", { class: "durum-menu-ayrac" }),
          h("button", {
            type: "button",
            onclick: () => { durum.kisiAcik = false; sekmeAc("settings"); setTimeout(() => document.getElementById("ayar-persona")?.scrollIntoView({ behavior: "smooth" }), 80); },
          }, h("span", null, "Manage personas"))) : null),
      ikonDugme("bilgi", "Shortcuts", () => { durum.bilgiAcik = true; yeniden(); })
    )
  );
}

function ekran(s) {
  switch (s.tur) {
    case "home": return home();
    case "chat": return sohbet(s);
    case "sessions": return oturumlar(s);
    case "files": return dosyalar(s);
    case "terminal": return terminal(s);
    case "settings": return ayarlar(s);
    case "logs": return gunlukler(s);
    case "browser": return tarayici(s);
    default: return h("div", { class: "panel-kaydir" }, h("div", { class: "sayfa-icerik" }, h("div", { class: "sayfa-bos" }, "yakinda")));
  }
}

/* ---- Home ---- */
function gezintiKaydet(url) {
  const host = hostOf(url) || url;
  durum.gezinti = [{ url, ad: host }, ...durum.gezinti.filter((x) => hostOf(x.url) !== host)].slice(0, 8);
  yaz("sakai_gezinti", durum.gezinti);
}

function home() {
  const eylem = (ad, tur, isaret) =>
    h("button", { type: "button", onclick: () => sekmeAc(tur) }, ikon(isaret, 16), h("span", null, ad));

  const bolumler = [
    h("header", { class: "ev-bas2" },
      h("h1", null, "Home"),
      h("p", null, "Your local workstation.")),
    h("div", { class: "ev-hizli" },
      eylem("Chat", "chat", "sohbet"),
      eylem("Browser", "browser", "globe"),
      eylem("Terminal", "terminal", "terminal"),
      eylem("Files", "files", "klasor")),
  ];

  if (durum.threadler.length) {
    bolumler.push(h("section", { class: "ev-bolum" },
      h("h2", null, "Recent sessions"),
      h("div", { class: "ev-oturumlar" },
        ...durum.threadler.slice(0, 3).map((t) =>
          h("button", { type: "button", onclick: () => sohbetAc(t.id) },
            h("span", null, t.title || "Untitled"),
            h("small", null, `${t.count} messages · ${tarih(t.updatedAt)}`))
        ))));
  }

  if (durum.gezinti.length) {
    bolumler.push(h("section", { class: "ev-bolum" },
      h("h2", null, "Recent sites"),
      h("div", { class: "ev-siteler" },
        ...durum.gezinti.map((g) =>
          h("button", { type: "button", class: "ev-site", title: g.url, onclick: () => sekmeAc("browser", { url: g.url }) },
            ikon("globe", 11), h("span", null, g.ad))))));
  }

  return h("div", { class: "panel-kaydir" }, h("div", { class: "ev-sayfa" }, ...bolumler));
}

/* ---- Chat ---- */
function sohbetAc(id) {
  const v = durum.sekmeler.findIndex((s) => s.tur === "chat" && s.threadId === id);
  if (v >= 0) { durum.aktif = v; durum.sekmeler[v].odak = true; yeniden(); return; }
  durum.sekmeler.push(yeniSekme("chat", { threadId: id }));
  durum.aktif = durum.sekmeler.length - 1;
  durum.sekmeler[durum.aktif].odak = true;
  sekmeleriKaydet();
  yeniden();
}

function markdownBasit(metin) {
  const bloklar = [];
  let out = String(metin ?? "").replace(/```([^\n]*)\n?([\s\S]*?)```/g, (_, _dil, kod) => {
    bloklar.push(kod.replace(/\n$/, ""));
    return "\u0001" + (bloklar.length - 1) + "\u0002";
  });
  out = esc(out);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  out = out.replace(/^###\s+(.+)$/gm, "<h3>$1</h3>");
  out = out.replace(/^##\s+(.+)$/gm, "<h2>$1</h2>");
  out = out.replace(/^#\s+(.+)$/gm, "<h1>$1</h1>");
  out = out.replace(/^&gt;\s+(.+)$/gm, "<blockquote>$1</blockquote>");
  out = out.replace(/^\s*[-*_]{3,}\s*$/gm, "<hr>");
  out = out.replace(/^\s*[-*]\s+(.+)$/gm, "<li>$1</li>");
  out = out.replace(/((?:<li>[\s\S]*?<\/li>\s*)+)/g, "<ul>$1</ul>");
  out = out.replace(/\u0001(\d+)\u0002/g, (_, i) =>
    `<pre><button type="button" class="kod-kopya">copy</button><code>${esc(bloklar[Number(i)] || "")}</code></pre>`);
  return out.split(/\n{2,}/).map((p) => {
    const t = p.trim();
    if (!t) return "";
    if (/^<(h\d|ul|pre|blockquote|hr|li)/.test(t)) return p;
    return `<p>${p.replace(/\n/g, "<br>")}</p>`;
  }).join("");
}

function selamMetni() {
  const saat = new Date().getHours();
  const ad = (localStorage.getItem("sakai_isim") || "").trim();
  if (durum.dil === "tr") {
    const selam = saat < 5 ? "İyi geceler" : saat < 12 ? "Günaydın" : saat < 18 ? "İyi öğleden sonralar" : saat < 23 ? "İyi akşamlar" : "İyi geceler";
    return ad ? `${selam}, ${ad}` : selam;
  }
  const selam = saat < 5 ? "Good night" : saat < 12 ? "Good morning" : saat < 18 ? "Good afternoon" : saat < 23 ? "Good evening" : "Good night";
  return ad ? `${selam}, ${ad}` : selam;
}

async function kopyala(metin) {
  try { await navigator.clipboard.writeText(metin); } catch {}
}

function sohbet(s) {
  s.mesajlar = s.mesajlar || [];
  if (s.threadId && !s.yuklendi) { s.yuklendi = true; sohbetYukle(s); }
  const ev = !s.mesajlar.length;

  const parcalar = [];
  if (ev) {
    parcalar.push(h("div", { class: "ev-bas" },
      h("div", { class: "ev-selam" }, selamMetni()),
      h("p", { class: "ev-not" }, "What are we working on?")));
  } else {
    const akis = h("div", { class: "mesajlar" });
    s.mesajlar.forEach((m, i) => {
      const son = i === s.mesajlar.length - 1;
      const bekliyor = son && s.mesgul && !m.metin;
      const govde = bekliyor
        ? h("span", { class: "bekle" }, h("span", { class: "nokta-nabiz" }), "Thinking ", h("span", { class: "sure" }, "0s"))
        : m.rol === "user"
          ? m.metin
          : h("div", { class: "md", html: markdownBasit(m.metin) });
      const mesaj = h("div", { class: "mesaj " + (m.rol === "user" ? "ben" : "model") },
        h("div", { class: "mesaj-govde" }, govde));
      if (m.rol === "assistant" && m.metin && !(son && s.mesgul)) {
        const eylemler = [h("button", { type: "button", onclick: () => kopyala(m.metin) }, "copy")];
        if (son && !s.mesgul) eylemler.push(h("button", { type: "button", onclick: () => yenidenUret(s) }, "regenerate"));
        if (m.meta) {
          eylemler.push(h("button", {
            type: "button", class: "why-btn",
            onclick: () => {
              sekmeAc("logs");
              const ls = durum.sekmeler[durum.aktif];
              if (ls) { ls.why = { mesajlar: s.mesajlar, index: i }; yeniden(); }
            },
          }, "why?"));
        }
        mesaj.appendChild(h("div", { class: "mesaj-eylem" }, ...eylemler));
      }
      akis.appendChild(mesaj);
    });
    parcalar.push(akis);
    setTimeout(() => { akis.scrollTop = akis.scrollHeight; }, 0);
  }

  s.ekler = s.ekler || [];
  const girdi = h("textarea", {
    class: "girdi-alani", rows: "2", placeholder: "Ask anything. Sakai picks the model.", value: s.girdi || "",
    oninput: (e) => {
      s.girdi = e.target.value;
      const b = document.querySelector(".gonder");
      if (b) b.disabled = s.mesgul || (!s.girdi.trim() && !s.ekler.length);
    },
    onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); gonder(s); } },
  });

  const eklerKutu = s.ekler.length
    ? h("div", { class: "ekler" },
        ...s.ekler.map((ek, i) =>
          h("span", { class: "ek" },
            ek.ad || (ek.tur === "image" ? "Image" : ek.tur === "video" ? "Video" : "Audio"),
            h("button", {
              type: "button", class: "ek-sil", title: "Remove",
              onclick: () => { s.ekler.splice(i, 1); yeniden(); },
            }, ikon("x", 11)))))
    : null;

  const form = h("form", {
    class: "yaz" + (ev ? " buyuk" : ""),
    onsubmit: (e) => { e.preventDefault(); gonder(s); },
  },
    h("div", { class: "yaz-kutu" },
      eklerKutu,
      girdi,
      h("div", { class: "yaz-alt" },
        h("div", { class: "ekle" + (s.ekleAcik ? " acik" : "") },
          h("input", {
            type: "file", accept: "image/*,video/*,audio/*", multiple: "", class: "ek-girdi", style: { display: "none" },
            onchange: (e) => {
              const dosyalar = [...(e.target.files || [])];
              e.target.value = "";
              for (const f of dosyalar) {
                if (f.size > 25 * 1024 * 1024) continue;
                const tur = f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : f.type.startsWith("audio/") ? "audio" : null;
                if (!tur) continue;
                const okuyucu = new FileReader();
                okuyucu.onload = () => { s.ekler.push({ tur, ad: f.name, url: String(okuyucu.result || "") }); yeniden(); };
                okuyucu.readAsDataURL(f);
              }
            },
          }),
          ikonDugme(s.ekleAcik ? "x" : "plus", s.ekleAcik ? "Remove" : "Attach",
            () => { s.ekleAcik = !s.ekleAcik; yeniden(); }, !!s.ekleAcik),
          h("div", { class: "ekle-grup" },
            ikonDugme("resim", "Image", () => { s.ekleAcik = false; document.querySelector(".ek-girdi")?.click(); }),
            ikonDugme("video", "Video", () => { s.ekleAcik = false; document.querySelector(".ek-girdi")?.click(); }),
            ikonDugme("ses", "Audio", () => { s.ekleAcik = false; document.querySelector(".ek-girdi")?.click(); }))),
        h("span", { class: "esnek" }),
        h("button", {
          type: "submit", class: "gonder", title: "Send", "aria-label": "Send",
          disabled: s.mesgul || (!(s.girdi || "").trim() && !s.ekler.length),
        }, s.mesgul
          ? h("span", { class: "bekle" }, h("span", { class: "nokta-nabiz" }), h("span", { class: "sure" }, "0s"))
          : ikon("yukari", 16)))));

  parcalar.push(form);

  if (ev) {
    const alt = [];
    if (durum.gezinti.length) {
      alt.push(h("div", { class: "ev-siteler" },
        ...durum.gezinti.map((g) =>
          h("button", { type: "button", class: "ev-site", title: g.url, onclick: () => sekmeAc("browser", { url: g.url }) },
            ikon("globe", 11), h("span", null, g.ad)))));
    }
    const senaryolar = [
      ["Explain an error", "Explain this error:\n\n"],
      ["Summarize a document", "Summarize this text:\n\n"],
      ["Plan a small task", "Plan this task:\n\n"],
    ];
    alt.push(h("div", { class: "ev-kisa" },
      ...senaryolar.map(([ad, prompt]) =>
        h("button", { type: "button", onclick: () => {
          s.girdi = prompt;
          yeniden();
          setTimeout(() => {
            const t = document.querySelector(".girdi-alani");
            if (t) { t.focus(); t.selectionStart = t.selectionEnd = t.value.length; }
          }, 0);
        } }, ad))));
    parcalar.push(h("div", { class: "ev-alt" }, ...alt));
  }

  const govde = h("main", { class: "sohbet" + (ev ? " ev" : "") }, ...parcalar);
  setTimeout(() => { if (s.odak) { s.odak = false; girdi.focus(); } }, 0);
  return govde;
}

async function sohbetYukle(s) {
  try {
    const v = await api(`/api/threads/${encodeURIComponent(s.threadId)}`);
    s.mesajlar = (v.events || [])
      .map((e) => ({ rol: e.role, metin: (e.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""), meta: e.meta || null }))
      .filter((m) => m.metin);
  } catch (e) {
    s.mesajlar.push({ rol: "assistant", metin: e.message || String(e) });
    durum.durum = "error";
  }
  yeniden();
}

function sureSayaciBaslat(s) {
  if (s._sureZaman) clearInterval(s._sureZaman);
  const baslangic = Date.now();
  s._sureZaman = setInterval(() => {
    const sure = Math.floor((Date.now() - baslangic) / 1000) + "s";
    document.querySelectorAll(".sure").forEach((el) => { el.textContent = sure; });
  }, 250);
}
function sureSayaciDurdur(s) {
  if (s._sureZaman) { clearInterval(s._sureZaman); s._sureZaman = null; }
}

async function cevabiBaslat(s, metin, ekler = []) {
  try {
    if (!s.threadId) {
      const t = await api("/api/threads", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: metin.slice(0, 60) }),
      });
      s.threadId = t.id;
      s.yuklendi = true;
    }
  } catch (e) {
    window.__sakaiChatHata(s.id, e.message || String(e));
    return;
  }
  sureSayaciBaslat(s);
  window.sakaiWin?.chatSend({
    cid: s.id, threadId: s.threadId, text: metin, ekler,
    tier: durum.seviye.intelligence, effort: durum.seviye.effort, passes: durum.seviye.turns, judge: true,
  });
}

window.__sakaiChatParca = (cid, parca) => {
  const s = durum.sekmeler.find((x) => x.id === cid);
  if (!s) return;
  const son = s.mesajlar[s.mesajlar.length - 1];
  if (!son || son.rol !== "assistant") return;
  son.metin += parca;
  if (durum.sekmeler[durum.aktif] === s) {
    const govde = document.querySelector(".mesaj.model:last-of-type .mesaj-govde");
    if (govde) govde.textContent = son.metin;
    const akis = document.querySelector(".mesajlar");
    if (akis) akis.scrollTop = akis.scrollHeight;
  }
};

window.__sakaiChatBitti = (cid, meta) => {
  const s = durum.sekmeler.find((x) => x.id === cid);
  if (!s) return;
  const son = s.mesajlar[s.mesajlar.length - 1];
  if (son && son.rol === "assistant" && meta) son.meta = meta;
  sureSayaciDurdur(s);
  s.mesgul = false;
  durum.durum = "ready";
  veriYukle().then(() => { sekmeleriKaydet(); yeniden(); });
};

window.__sakaiChatHata = (cid, msg) => {
  const s = durum.sekmeler.find((x) => x.id === cid);
  if (!s) return;
  sureSayaciDurdur(s);
  const son = s.mesajlar[s.mesajlar.length - 1];
  if (son && son.rol === "assistant") son.metin = msg || "error";
  s.mesgul = false;
  durum.durum = "error";
  veriYukle().then(() => { sekmeleriKaydet(); yeniden(); });
};

async function gonder(s) {
  const metin = (s.girdi || "").trim();
  const ekler = (s.ekler || []).map((e) => ({ tur: e.tur, url: e.url }));
  if ((!metin && !ekler.length) || s.mesgul) return;
  const goster = metin || ekler.map((e) => e.tur).join("\n");
  s.girdi = "";
  s.ekler = [];
  s.ekleAcik = false;
  s.mesgul = true;
  s.odak = true;
  s.mesajlar.push({ rol: "user", metin: goster }, { rol: "assistant", metin: "" });
  yeniden();
  await cevabiBaslat(s, metin, ekler);
}

async function yenidenUret(s) {
  if (s.mesgul) return;
  let i = -1;
  for (let j = s.mesajlar.length - 1; j >= 0; j--) if (s.mesajlar[j].rol === "user") { i = j; break; }
  if (i < 0 || !s.threadId) return;
  const metin = s.mesajlar[i].metin;
  while (s.mesajlar.length > i + 1) s.mesajlar.pop();
  s.mesajlar.push({ rol: "assistant", metin: "" });
  s.mesgul = true;
  s.odak = true;
  yeniden();
  await cevabiBaslat(s, metin);
}

/* ---- Browser (ayri WebView2 penceresi) ---- */
function gez(v) {
  const ham = (v || "").trim();
  if (!ham) return "";
  if (/^https?:\/\//i.test(ham)) return ham;
  if (/^(localhost|127\.|192\.168\.|10\.)/i.test(ham)) return "http://" + ham;
  return "https://" + ham;
}

function tarayici(s) {
  s.url = s.url || "";
  s.adres = s.adres ?? s.url;
  const guvenli = s.url.startsWith("https://");
  return h("div", { class: "tarayici" },
    h("form", {
      class: "tarayici-bar",
      onsubmit: (e) => { e.preventDefault(); tarayiciAc(s); },
    },
      h("button", {
        type: "button", class: "tarayici-btn", title: "Back", disabled: !(s._histIdx > 0),
        onclick: () => { if (s._histIdx > 0) { s._histIdx--; s._histGeziniyor = true; window.sakaiWin?.browserBack(); yeniden(); } },
      }, ikon("sol", 15)),
      h("button", {
        type: "button", class: "tarayici-btn", title: "Forward", disabled: !(s._histIdx >= 0 && s._hist && s._histIdx < s._hist.length - 1),
        onclick: () => { if (s._hist && s._histIdx < s._hist.length - 1) { s._histIdx++; s._histGeziniyor = true; window.sakaiWin?.browserForward(); yeniden(); } },
      }, ikon("sag", 15)),
      h("button", { type: "button", class: "tarayici-btn", title: "Reload", disabled: !s.url, onclick: () => window.sakaiWin?.browserReload() }, ikon("yenile", 14)),
      h("div", { class: "tarayici-adres" },
        ikon(guvenli ? "kilit" : "globe", 12),
        h("input", {
          value: s.adres, spellcheck: "false", placeholder: "Address", "aria-label": "Address",
          oninput: (e) => { s.adres = e.target.value; },
          onkeydown: (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") { e.preventDefault(); e.target.select(); } },
          onblur: (e) => { e.target.value = s.url || s.adres; },
        })),
      h("button", {
        type: "button", class: "tarayici-btn", title: "Open in a new tab", "aria-label": "Open in a new tab",
        disabled: !s.url,
        onclick: () => { if (s.url) sekmeAc("browser", { url: s.url }); },
      }, ikon("disari", 14))),
    h("div", { class: "tarayici-yuk" + (s.yuk ? " acik" : "") }),
    h("div", { class: "tarayici-govde" },
      s.url ? null : h("div", { class: "tarayici-bos" },
        h("div", { class: "tarayici-bos-kart" },
          h("span", { class: "tarayici-bos-ikon" }, ikon("globe", 22)),
          h("h3", null, "Open a page"),
          h("p", null, "Enter an address above."),
          h("button", { type: "button", class: "sayfa-btn dolu", onclick: () => tarayiciAc(s) }, "Open")))));
}

function tarayiciAc(s) {
  const tam = gez(s.adres || s.url);
  if (!tam) return;
  s.url = tam;
  s.adres = tam;
  s._hist = [tam];
  s._histIdx = 0;
  s._yuklenen = undefined;
  s.yuk = true;
  gezintiKaydet(tam);
  sekmeleriKaydet();
  yeniden();
  setTimeout(() => {
    s.yuk = false;
    document.querySelector(".tarayici-yuk")?.classList.remove("acik");
  }, 900);
}

function browserSenkr() {
  const aktifSekme = durum.sekmeler[durum.aktif];
  const govde = document.querySelector(".tarayici-govde");
  // Acilir ogeler (palet, diyalog, menuler) DOM katmaninda; native gorunum ustte kalip
  // onlari engellemesin diye onlarin altindayken tarayici gorunumunu gizle.
  const overlay = durum.paletAcik || durum.onay || durum.bilgiAcik || durum.menuAcik || durum.kisiAcik || durum.pencereAcik;
  if (!govde || aktifSekme?.tur !== "browser" || !aktifSekme.url || overlay) {
    window.sakaiWin?.browserHide();
    return;
  }
  const r = govde.getBoundingClientRect();
  window.sakaiWin?.browserBounds(`${r.x},${r.y},${r.width},${r.height}`);
  if (aktifSekme._yuklenen !== aktifSekme.url) {
    aktifSekme._yuklenen = aktifSekme.url;
    window.sakaiWin?.browserGo(aktifSekme.url);
  }
}

window.__sakaiBrowserUrl = (u) => {
  const s = durum.sekmeler[durum.aktif];
  if (s?.tur === "browser" && u) {
    s.url = u;
    s.adres = u;
    s._yuklenen = u;
    s._hist = s._hist || [];
    if (s._histGeziniyor) {
      s._histGeziniyor = false;
    } else if (s._hist[s._histIdx] !== u) {
      s._hist = s._hist.slice(0, (s._histIdx ?? -1) + 1);
      s._hist.push(u);
      s._histIdx = s._hist.length - 1;
    }
    gezintiKaydet(u);
    const inp = document.querySelector(".tarayici-adres input");
    if (inp) inp.value = u;
    sekmeleriKaydet();
    yeniden();
  }
};

/* ---- Sessions ---- */
async function arsivYukle(s) {
  try {
    const v = await api("/api/threads?arsiv=1");
    s.arsivListe = v.items || [];
  } catch { s.arsivListe = []; }
  yeniden();
}

function oturumKartlari(s) {
  const kaynak = s.arsiv ? (s.arsivListe || []) : durum.threadler;
  const q = (s.q || "").trim().toLowerCase();
  const liste = q
    ? kaynak.filter((t) => `${t.title || ""} ${t.summary || ""}`.toLowerCase().includes(q))
    : kaynak;
  if (!liste.length) return [h("div", { class: "sayfa-bos" }, s.arsiv ? "Archive is empty." : "No sessions yet.")];
  return [h("div", { class: "oturum-izgara" },
    ...liste.map((t) =>
      h("article", {
        class: "oturum-kart" + (s.arsiv ? " arsivde" : ""), title: t.title || "Untitled",
        onclick: s.arsiv ? null : () => sohbetAc(t.id),
      },
        h("div", { class: "oturum-ust" },
          h("span", { class: "oturum-ikon" }, ikon("sohbet", 13)),
          h("span", { class: "oturum-sayi" }, `${t.count} messages`),
          h("button", {
            type: "button", class: "oturum-eylem", title: s.arsiv ? "Restore" : "Delete session",
            onclick: (e) => { e.stopPropagation(); if (s.arsiv) oturumGeriAl(s, t); else oturumArsivIste(t); },
          }, ikon(s.arsiv ? "geriYukle" : "cop", 13)),
          s.arsiv ? h("button", {
            type: "button", class: "oturum-eylem", title: "Delete permanently",
            onclick: (e) => { e.stopPropagation(); oturumKaliciSilIste(s, t); },
          }, ikon("cop", 13)) : null),
        h("h3", null, t.title || "Untitled"),
        t.summary ? h("p", null, t.summary) : null,
        h("div", { class: "oturum-alt" },
          h("span", null, tarih(t.updatedAt)),
          h("span", { class: "mono" }, "#" + String(t.id).slice(0, 6))))))];
}

function acikSohbetKapat(threadId) {
  durum.sekmeler = durum.sekmeler.filter((x) => !(x.tur === "chat" && x.threadId === threadId));
  if (!durum.sekmeler.length) durum.sekmeler.push(yeniSekme("home"));
  durum.aktif = Math.min(durum.aktif, durum.sekmeler.length - 1);
}

function oturumArsivIste(t) {
  durum.onay = {
    baslik: "Delete session?",
    metin: "Move to archive? It stays for 30 days.",
    onay: "Archive",
    tehlike: false,
    islem: async () => {
      await api(`/api/threads/${encodeURIComponent(t.id)}/archive`, { method: "POST" });
      durum.threadler = durum.threadler.filter((x) => x.id !== t.id);
      acikSohbetKapat(t.id);
      await veriYukle();
      sekmeleriKaydet();
      yeniden();
    },
  };
  yeniden();
}

function oturumKaliciSilIste(s, t) {
  durum.onay = {
    baslik: "Delete permanently?",
    metin: "This chat will be deleted permanently.",
    onay: "Delete",
    tehlike: true,
    islem: async () => {
      await api(`/api/threads/${encodeURIComponent(t.id)}`, { method: "DELETE" });
      s.arsivListe = (s.arsivListe || []).filter((x) => x.id !== t.id);
      await veriYukle();
      yeniden();
    },
  };
  yeniden();
}

async function oturumGeriAl(s, t) {
  try {
    await api(`/api/threads/${encodeURIComponent(t.id)}/restore`, { method: "POST" });
    s.arsivListe = (s.arsivListe || []).filter((x) => x.id !== t.id);
    await veriYukle();
  } catch {}
  yeniden();
}

function oturumlar(s) {
  s.q = s.q || "";
  const n = s.arsiv ? (s.arsivListe || []).length : durum.threadler.length;
  return h("div", { class: "panel-kaydir" },
    h("div", { class: "sayfa-icerik" },
      h("header", { class: "sayfa-bas" },
        h("div", { class: "sayfa-kim" },
          h("h2", null, "Sessions"),
          h("p", null, `${n} ${n === 1 ? "session" : "sessions"}${s.arsiv ? " · Archive" : ""}`)),
        h("div", { class: "sayfa-eylem" },
          h("label", { class: "sayfa-ara" },
            ikon("ara", 13),
            h("input", {
              value: s.q, placeholder: "Search sessions", spellcheck: "false",
              oninput: (e) => {
                s.q = e.target.value;
                const alan = document.querySelector(".oturum-alan");
                if (alan) alan.replaceChildren(...oturumKartlari(s));
              },
            })),
          h("button", {
            type: "button", class: "sayfa-btn" + (s.arsiv ? " acik" : ""), title: "Archive",
            onclick: () => {
              s.arsiv = !s.arsiv;
              yeniden();
              if (s.arsiv && !s._arsivYuklendi) { s._arsivYuklendi = true; arsivYukle(s); }
            },
          }, ikon("arsiv", 14), h("span", null, "Archive")),
          h("button", { type: "button", class: "sayfa-btn dolu", onclick: () => yeniSohbet() },
            ikon("plus", 14), h("span", null, "New chat")))),
      h("div", { class: "oturum-alan" }, ...oturumKartlari(s))));
}

/* ---- Files ---- */
function dosyalar(s) {
  if (s.agac === undefined) {
    s.kok = localStorage.getItem("sakai_kok") || "";
    s.agac = {}; s.acik = {}; s.secili = ""; s.icerik = ""; s.kayitli = ""; s.hata = "";
  }
  if (s.kok && !s._kokYuklendi) {
    s._kokYuklendi = true;
    setTimeout(() => dosyaKokGetir(s), 0);
  }
  const kirli = s.secili !== "" && s.icerik !== s.kayitli;

  const agac = h("div", { class: "dosya-agac" });
  if (!s.kok) {
    agac.appendChild(h("div", { class: "dosya-bos" },
      ikon("klasorAcik", 26),
      h("p", null, "Choose a folder to browse and edit files."),
      h("button", { type: "button", class: "btn primary", onclick: () => dosyaKokSec(s) }, "Open folder")));
  } else {
    agac.append(...dal(s, "", 0));
  }

  const govdeParcalar = [];
  if (s.secili) {
    const editor = h("textarea", {
      class: "dosya-editor", spellcheck: "false",
      oninput: (e) => {
        s.icerik = e.target.value;
        const k = s.icerik !== s.kayitli;
        const yildiz = document.querySelector(".kirli-yildiz");
        if (yildiz) yildiz.textContent = k ? " *" : "";
        const kb = document.querySelector(".kaydet-dugme");
        if (kb) kb.disabled = !k;
      },
      onkeydown: (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); dosyaKaydet(s); }
      },
    }, s.icerik);
    govdeParcalar.push(
      h("div", { class: "dosya-bar" },
        h("span", { class: "mono" }, s.secili, h("span", { class: "kirli-yildiz" }, kirli ? " *" : "")),
        h("div", { class: "dosya-eylem" },
          ikonDugme("plus", "New file", () => yeniDosya(s)),
          h("button", {
            type: "button", class: "ikon kaydet-dugme", title: "Save", "aria-label": "Save",
            disabled: !kirli, onclick: () => dosyaKaydet(s),
          }, ikon("kaydet", 14)))),
      editor);
  } else {
    govdeParcalar.push(h("div", { class: "dosya-bos" },
      s.kok ? [ikon("dosya", 24), h("p", null, "Pick a file from the tree.")]
            : [ikon("klasorAcik", 26), h("p", null, "Choose a folder to browse and edit files.")]));
  }
  if (s.hata) govdeParcalar.push(h("div", { class: "dosya-hata" }, s.hata));

  if (s.kokDuzenle) setTimeout(() => { const i = document.querySelector(".dosya-kok"); if (i && document.activeElement !== i) { i.focus(); i.select(); } }, 0);
  return h("div", { class: "dosya" },
    h("aside", { class: "dosya-yan" },
      h("div", { class: "dosya-ust" },
        ikon("klasorAcik", 14),
        s.kokDuzenle
          ? h("input", {
              class: "dosya-kok", value: s.kok, placeholder: "Folder path", title: s.kok || "Folder path", spellcheck: "false",
              onblur: (e) => dosyaKokCommit(s, e.target.value),
              onkeydown: (e) => { if (e.key === "Enter") dosyaKokCommit(s, e.target.value); },
            })
          : h("span", {
              class: "dosya-kok", title: s.kok || "No folder — click to set",
              onclick: () => { s.kokDuzenle = true; yeniden(); },
            }, s.kok ? (s.kok.split(/[\\/]/).filter(Boolean).pop() || s.kok) : "No folder"),
        ikonDugme("klasorAcik", "Open folder", () => dosyaKokSec(s))),
      agac),
    h("section", { class: "dosya-govde" }, ...govdeParcalar));
}

function dal(s, rel, derinlik) {
  const ogeler = s.agac[rel] || [];
  return ogeler.map((o) => {
    const sar = h("div");
    sar.appendChild(h("button", {
      type: "button",
      class: "dosya-satir" + (s.secili === o.yol ? " secili" : ""),
      style: { paddingLeft: (8 + derinlik * 12) + "px" },
      title: o.yol,
      onclick: () => {
        if (o.klasor) {
          const yeni = !s.acik[o.yol];
          s.acik[o.yol] = yeni;
          yeniden();
          if (yeni && !s.agac[o.yol]) dosyaListele(s, o.yol);
        } else {
          dosyaAc(s, o.yol);
        }
      },
    }, ikon(o.klasor ? (s.acik[o.yol] ? "klasorAcik" : "klasor") : "dosya", 13), h("span", null, o.ad)));
    if (o.klasor && s.acik[o.yol]) sar.append(...dal(s, o.yol, derinlik + 1));
    return sar;
  });
}

async function dosyaKokSec(s) {
  try {
    const v = await api("/api/files/choose", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    if (v?.path) dosyaKokCommit(s, v.path);
  } catch {
    s.kokDuzenle = true;
    yeniden();
  }
}

function dosyaKokCommit(s, ham) {
  const v = (ham || "").trim();
  s.kokDuzenle = false;
  if (v === s.kok) { yeniden(); return; }
  s.kok = v;
  localStorage.setItem("sakai_kok", v);
  s.agac = {}; s.acik = {}; s.secili = ""; s.icerik = ""; s.kayitli = ""; s.hata = "";
  s._kokYuklendi = !!v;
  yeniden();
  dosyaKokGetir(s);
}

async function dosyaKokGetir(s) {
  if (!s.kok) { yeniden(); return; }
  try {
    await api("/api/files/root", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: s.kok }) });
    s.hata = "";
    await dosyaListele(s, "");
  } catch (e) {
    s.hata = e.message || String(e);
    yeniden();
  }
}
async function dosyaListele(s, rel) {
  try {
    const l = await api(`/api/files/list?rel=${encodeURIComponent(rel)}`);
    s.agac[rel] = Array.isArray(l) ? l : [];
    s.hata = "";
  } catch (e) {
    s.hata = e.message || String(e);
  }
  yeniden();
}
async function dosyaAc(s, yol) {
  try {
    const v = await api(`/api/files/read?yol=${encodeURIComponent(yol)}`);
    s.secili = yol;
    s.icerik = v?.icerik || "";
    s.kayitli = s.icerik;
    s.hata = "";
  } catch (e) {
    s.hata = e.message || String(e);
  }
  yeniden();
}
async function dosyaKaydet(s) {
  if (!s.secili) return;
  const alan = document.querySelector(".dosya-editor");
  const icerik = alan ? alan.value : s.icerik;
  try {
    await api("/api/files/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ yol: s.secili, icerik }) });
    s.icerik = icerik;
    s.kayitli = icerik;
    s.hata = "";
  } catch (e) {
    s.hata = e.message || String(e);
  }
  yeniden();
}
async function yeniDosya(s) {
  const oneri = s.secili ? s.secili.slice(0, s.secili.lastIndexOf("/") + 1) + "new.txt" : "new.txt";
  const ad = window.prompt("New file path", oneri);
  if (!ad?.trim()) return;
  const yol = ad.trim().replace(/\\/g, "/");
  try {
    await api("/api/files/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ yol, icerik: "" }) });
    await dosyaListele(s, yol.includes("/") ? yol.slice(0, yol.lastIndexOf("/")) : "");
    await dosyaAc(s, yol);
  } catch (e) {
    s.hata = e.message || String(e);
    yeniden();
  }
}

/* ---- Terminal (gercek kabuk + VT cikti yorumlayici) ---- */
let termSatirlar = [];
let termRow = 0;
let termCol = 0;
let termStil = { fg: "", bg: "", b: false, u: false };
let termGirdi = "";
let termGecmis = [];
let termGecmisIdx = -1;
let termBoyutSon = "";

const TERM_RENKLER = ["#2e3436", "#cc0000", "#4e9a06", "#c4a000", "#3465a4", "#75507b", "#06989a", "#d3d7cf", "#555753", "#ef2929", "#8ae234", "#fce94f", "#729fcf", "#ad7fa8", "#34e2e2", "#eeeeec"];
function term256(n) {
  if (n < 16) return TERM_RENKLER[n];
  if (n >= 232) { const g = 8 + (n - 232) * 10; return `rgb(${g},${g},${g})`; }
  const v = n - 16;
  const c = (x) => (x === 0 ? 0 : 55 + x * 40);
  return `rgb(${c(Math.floor(v / 36))},${c(Math.floor(v / 6) % 6)},${c(v % 6)})`;
}
function termStilStr() {
  const p = [];
  if (termStil.fg) p.push("color:" + termStil.fg);
  if (termStil.bg) p.push("background:" + termStil.bg);
  if (termStil.b) p.push("font-weight:bold");
  if (termStil.u) p.push("text-decoration:underline");
  return p.join(";");
}
function termSatirGetir(i) {
  while (termSatirlar.length <= i) termSatirlar.push([]);
  return termSatirlar[i];
}
function termCSI(fin, ps) {
  switch (fin) {
    case "m": {
      if (!ps.length) ps = [0];
      for (let k = 0; k < ps.length; k++) {
        const c = ps[k];
        if (c === 0) termStil = { fg: "", bg: "", b: false, u: false };
        else if (c === 1) termStil.b = true;
        else if (c === 4) termStil.u = true;
        else if (c === 22) termStil.b = false;
        else if (c === 24) termStil.u = false;
        else if (c >= 30 && c <= 37) termStil.fg = TERM_RENKLER[c - 30];
        else if (c >= 40 && c <= 47) termStil.bg = TERM_RENKLER[c - 40];
        else if (c >= 90 && c <= 97) termStil.fg = TERM_RENKLER[c - 90 + 8];
        else if (c >= 100 && c <= 107) termStil.bg = TERM_RENKLER[c - 100 + 8];
        else if (c === 39) termStil.fg = "";
        else if (c === 49) termStil.bg = "";
        else if (c === 38 || c === 48) {
          const hedef = c === 38 ? "fg" : "bg";
          if (ps[k + 1] === 5 && k + 2 < ps.length) { termStil[hedef] = term256(ps[k + 2]); k += 2; }
          else if (ps[k + 1] === 2 && k + 4 < ps.length) { termStil[hedef] = `rgb(${ps[k + 2]},${ps[k + 3]},${ps[k + 4]})`; k += 4; }
        }
      }
      break;
    }
    case "A": termRow = Math.max(0, termRow - (ps[0] || 1)); break;
    case "B": termRow += ps[0] || 1; termSatirGetir(termRow); break;
    case "C": termCol += ps[0] || 1; break;
    case "D": termCol = Math.max(0, termCol - (ps[0] || 1)); break;
    case "G": termCol = Math.max(0, (ps[0] || 1) - 1); break;
    case "H": case "f":
      termRow = Math.max(0, (ps[0] || 1) - 1);
      termCol = Math.max(0, (ps[1] || 1) - 1);
      termSatirGetir(termRow);
      break;
    case "J": {
      const mod = ps[0] || 0;
      if (mod === 2) { termSatirlar[termRow] = []; termSatirlar.length = termRow + 1; }
      else if (mod === 0) { termSatirGetir(termRow).length = termCol; termSatirlar.length = termRow + 1; }
      else if (mod === 1) { for (let r2 = 0; r2 < termRow; r2++) termSatirlar[r2] = []; termSatirGetir(termRow).length = 0; }
      break;
    }
    case "K": {
      const mod = ps[0] || 0;
      const satir = termSatirGetir(termRow);
      if (mod === 0) satir.length = termCol;
      else if (mod === 1) { for (let cc = 0; cc <= termCol && cc < satir.length; cc++) satir[cc] = { ch: " ", st: termStilStr() }; }
      else if (mod === 2) satir.length = 0;
      break;
    }
    case "n":
      // aygit durumu raporu: kabuk imlec konumunu sorar, cevaplamak gerekir
      if (ps[0] === 6) window.sakaiWin?.termInput(`\x1b[${termRow + 1};${termCol + 1}R`);
      break;
    case "c":
      // birincil aygit nitelikleri sorgusu
      window.sakaiWin?.termInput("\x1b[?62c");
      break;
    default: break;
  }
}
function termVeriIsle(veri) {
  let i = 0;
  const n = veri.length;
  while (i < n) {
    const ch = veri[i];
    if (ch === "\x1b") {
      if (veri[i + 1] === "[") {
        let j = i + 2;
        let params = "";
        while (j < n && !/[A-Za-z@~]/.test(veri[j])) { params += veri[j]; j++; }
        const fin = veri[j] || "";
        const ps = params.split(";").map((x) => (x === "" ? 0 : parseInt(x, 10) || 0));
        termCSI(fin, ps);
        i = j + 1;
        continue;
      } else if (veri[i + 1] === "]") {
        let j = i + 2;
        while (j < n && veri[j] !== "\x07" && !(veri[j] === "\x1b" && veri[j + 1] === "\\")) j++;
        i = veri[j] === "\x1b" ? j + 2 : j + 1;
        continue;
      } else if (veri[i + 1] === "(" || veri[i + 1] === ")") {
        i += 3;
        continue;
      } else {
        i += 2;
        continue;
      }
    }
    if (ch === "\r") { termCol = 0; i++; continue; }
    if (ch === "\n") { termRow++; termCol = 0; termSatirGetir(termRow); i++; continue; }
    if (ch === "\b") { termCol = Math.max(0, termCol - 1); i++; continue; }
    if (ch === "\t") {
      const satir = termSatirGetir(termRow);
      const nxt = (Math.floor(termCol / 8) + 1) * 8;
      while (termCol < nxt) { satir[termCol] = { ch: " ", st: termStilStr() }; termCol++; }
      i++;
      continue;
    }
    if (ch >= " ") {
      termSatirGetir(termRow)[termCol] = { ch, st: termStilStr() };
      termCol++;
    }
    i++;
  }
  if (termSatirlar.length > 2000) {
    const fark = termSatirlar.length - 2000;
    termSatirlar.splice(0, fark);
    termRow = Math.max(0, termRow - fark);
  }
}
function termHtml() {
  return termSatirlar.map((satir) => {
    let html = "";
    let acikKey = null;
    let buf = "";
    const kapat = () => {
      if (buf) {
        html += acikKey ? `<span style="${acikKey}">${esc(buf)}</span>` : esc(buf);
        buf = "";
      }
    };
    for (let cc = 0; cc < satir.length; cc++) {
      const hucre = satir[cc] || { ch: " ", st: "" };
      if (hucre.st !== acikKey) { kapat(); acikKey = hucre.st; }
      buf += hucre.ch;
    }
    kapat();
    return html;
  }).join("\n");
}
function termEkraniGuncelle() {
  const pre = document.querySelector(".term-cikti");
  if (pre) {
    pre.innerHTML = termHtml();
    const kap = pre.closest(".terminal-kap");
    if (kap) kap.scrollTop = kap.scrollHeight;
  }
}
let termIstemCwd = "";
let termCalisiyor = false;
let termBaslatildi = false;
let termPty = false;
window.__sakaiTermModu = (mod) => {
  termPty = mod === "pty";
  if (termPty) {
    document.querySelector(".term-komut")?.remove();
    document.querySelector(".terminal-kap")?.focus();
  } else {
    yeniden();
  }
};
window.__sakaiTermIstem = (cwd) => {
  termIstemCwd = cwd || "";
  termCalisiyor = false;
  const el = document.querySelector(".term-isaret");
  if (el) el.textContent = cwd ? `PS ${cwd}>` : "›";
};
window.__sakaiTermVeri = (veri) => { termVeriIsle(veri); termEkraniGuncelle(); };
window.__sakaiTermKapat = () => { termVeriIsle("\r\n[closed]\r\n"); termEkraniGuncelle(); };
window.__sakaiTermTemizle = () => {
  termSatirlar = [];
  termRow = 0;
  termCol = 0;
  termStil = { fg: "", bg: "", b: false, u: false };
  termEkraniGuncelle();
};
function termBoyutGonder(kapEl) {
  const kap = kapEl || document.querySelector(".terminal-kap");
  if (!kap) return;
  const olcu = document.createElement("span");
  olcu.style.fontFamily = "var(--mono)";
  olcu.style.fontSize = "12px";
  olcu.style.visibility = "hidden";
  olcu.style.position = "absolute";
  olcu.style.whiteSpace = "pre";
  olcu.textContent = "MMMMMMMMMM";
  kap.appendChild(olcu);
  const genis = olcu.getBoundingClientRect().width / 10;
  olcu.remove();
  const satirYuk = 12 * 1.55;
  const cols = Math.max(10, Math.floor(kap.clientWidth / Math.max(genis, 1)));
  const rows = Math.max(5, Math.floor(kap.clientHeight / satirYuk));
  const anahtar = cols + "," + rows;
  if (anahtar !== termBoyutSon) {
    termBoyutSon = anahtar;
    window.sakaiWin?.termSize(cols, rows);
  }
}
function termGonder() {
  if (termCalisiyor) return;
  const komut = termGirdi;
  if (komut.trim()) termGecmis.push(komut);
  termGecmisIdx = -1;
  if (!termPty) {
    const istem = termIstemCwd ? `PS ${termIstemCwd}>` : "›";
    termVeriIsle(`${istem} ${komut}\r\n`);
    termEkraniGuncelle();
  }
  termGirdi = "";
  termCalisiyor = true;
  const inp = document.querySelector(".term-komut input");
  if (inp) inp.value = "";
  window.sakaiWin?.termInput(komut + "\r");
}

function terminal(s) {
  if (s.odak) {
    s.odak = false;
    setTimeout(() => {
      if (termPty) document.querySelector(".terminal-kap")?.focus();
      else document.querySelector(".term-komut input")?.focus();
    }, 0);
  }
  const kap = h("div", {
    class: "terminal-kap", tabindex: "0",
    onclick: () => {
      if (termPty) document.querySelector(".terminal-kap")?.focus();
      else document.querySelector(".term-komut input")?.focus();
    },
    onkeydown: (e) => {
      if (!termPty) return;
      if (e.key === "Enter") { e.preventDefault(); window.sakaiWin?.termInput("\r"); }
      else if (e.key === "Backspace") { e.preventDefault(); window.sakaiWin?.termInput("\x7f"); }
      else if (e.key === "ArrowUp") { e.preventDefault(); window.sakaiWin?.termInput("\x1b[A"); }
      else if (e.key === "ArrowDown") { e.preventDefault(); window.sakaiWin?.termInput("\x1b[B"); }
      else if (e.key === "ArrowRight") { e.preventDefault(); window.sakaiWin?.termInput("\x1b[C"); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); window.sakaiWin?.termInput("\x1b[D"); }
      else if (e.key === "Tab") { e.preventDefault(); window.sakaiWin?.termInput("\t"); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") { e.preventDefault(); window.sakaiWin?.termInput("\x03"); }
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) { e.preventDefault(); window.sakaiWin?.termInput(e.key); }
    },
  },
    h("pre", { class: "term-cikti", html: termHtml() }),
    termPty ? null : h("form", {
      class: "term-komut",
      onsubmit: (e) => { e.preventDefault(); termGonder(); },
    },
      h("span", { class: "isaret term-isaret" }, termIstemCwd ? `PS ${termIstemCwd}>` : "›"),
      h("input", {
        value: termGirdi, spellcheck: "false", "aria-label": "Command",
        oninput: (e) => { termGirdi = e.target.value; },
        onkeydown: (e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
            e.preventDefault();
            if (termCalisiyor) {
              window.sakaiWin?.termCtrlC();
              termVeriIsle("^C\r\n");
              termEkraniGuncelle();
            } else {
              termGirdi = "";
              e.target.value = "";
            }
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (termGecmis.length) {
              termGecmisIdx = termGecmisIdx < 0 ? termGecmis.length - 1 : Math.max(0, termGecmisIdx - 1);
              termGirdi = termGecmis[termGecmisIdx] || "";
              e.target.value = termGirdi;
            }
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (termGecmisIdx >= 0) {
              termGecmisIdx++;
              termGirdi = termGecmisIdx >= termGecmis.length ? "" : (termGecmis[termGecmisIdx] || "");
              e.target.value = termGirdi;
            }
          }
        },
      })));
  setTimeout(() => { kap.scrollTop = kap.scrollHeight; termBoyutGonder(kap); }, 0);
  if (!termBaslatildi) {
    termBaslatildi = true;
    setTimeout(() => window.sakaiWin?.termInput(""), 300);
  }
  return h("div", { class: "terminal-govde" }, kap);
}

/* ---- Logs ---- */
async function gunlukYukle(s) {
  try {
    const v = await api("/api/logs");
    s.gunluk = v.items || [];
  } catch { s.gunluk = []; }
  yeniden();
}

function gunlukler(s) {
  s.gunluk = s.gunluk || [];
  if (!s._gunlukYuklendi) {
    s._gunlukYuklendi = true;
    setTimeout(() => gunlukYukle(s), 0);
  }
  if (s.why) {
    const { mesajlar, index } = s.why;
    const m = mesajlar[index];
    if (m) {
      const meta = m.meta || {};
      let soru = "";
      for (let j = index - 1; j >= 0; j--) {
        if (mesajlar[j].rol === "user") { soru = mesajlar[j].metin; break; }
      }
      const satir = (ad, deger, mono = false) =>
        h("div", { class: "why-satir" }, h("b", null, ad), h("span", mono ? { class: "mono" } : null, deger));
      const ayarlarMetni = [meta.tier, meta.effort, meta.passes].filter(Boolean).join(" · ") || "—";
      return h("div", { class: "panel-kaydir" },
        h("div", { class: "sayfa-icerik" },
          h("div", { class: "why-kutu" },
            h("div", { class: "why-ust" },
              h("h3", null, "Why?"),
              h("button", { type: "button", class: "sayfa-btn", onclick: () => { s.why = null; yeniden(); } }, "Close")),
            h("div", { class: "why" },
              satir("Message", soru || "—"),
              meta.model
                ? [
                    satir("Model", meta.model, true),
                    satir("Settings", ayarlarMetni, true),
                    satir("Pick", meta.judge ? "Judge" : "Auto"),
                    satir("Tools", meta.tools?.length ? meta.tools.join(", ") : "—"),
                    satir("Usage", `${meta.usage?.input ?? 0} → ${meta.usage?.output ?? 0} · ${meta.ms ?? 0} ms`, true),
                  ]
                : h("div", { class: "why-satir soluk" }, "No decision details recorded."),
              satir("Answer", m.metin)))));
    }
    s.why = null;
  }
  return h("div", { class: "panel-kaydir" },
    h("div", { class: "sayfa-icerik" },
      h("header", { class: "sayfa-bas" },
        h("div", { class: "sayfa-kim" },
          h("h2", null, "Events"),
          h("p", null, `${s.gunluk.length} ${s.gunluk.length === 1 ? "event" : "events"}`)),
        h("div", { class: "sayfa-eylem" },
          h("button", { type: "button", class: "sayfa-btn", onclick: () => { s.gunluk = []; yeniden(); } }, ikon("cop", 13), h("span", null, "Clear")))),
      h("div", { class: "olay-liste" },
        s.gunluk.length
          ? s.gunluk.map((satir) => h("div", { class: "olay-satir" }, satir))
          : h("div", { class: "sayfa-bos" }, "No events yet."))));
}

/* ---- Settings ---- */
function anahtarAd(s) {
  return [
    ["general", "General"], ["account", "Account"], ["appearance", "Appearance"], ["models", "Models"], ["purposes", "Purposes"], ["connections", "Connections"], ["persona", "Persona"], ["api", "API"], ["advanced", "Advanced"],
  ].find(([id]) => id === s) || ["general", "General"];
}

function ayarSatir(ad, deger) {
  return h("div", { class: "ayar-satir" }, h("span", null, ad), h("span", { class: "deger" }, deger));
}

function switchDugme(isaretli, degisince, engelli = false) {
  return h("button", {
    type: "button", class: "sw" + (isaretli ? " on" : ""), role: "switch", "aria-checked": String(isaretli),
    disabled: engelli,
    onclick: () => degisince(!isaretli),
  }, h("span", { class: "sw-nokta" }));
}

function segDugme(secenekler, deger, degisince, engelli = false, kucuk = false) {
  return h("div", { class: "seg" + (kucuk ? " sm" : ""), role: "group" },
    ...secenekler.map((o) =>
      h("button", {
        type: "button", class: deger === o.value ? "on" : "", title: o.label, disabled: engelli,
        onclick: () => degisince(o.value),
      }, o.label)));
}

function temaOnizleme(t) {
  const parca = (cls, renk) => h("span", { class: cls, style: { background: renk } });
  return h("span", { class: "tema-onizleme", style: { background: t.colors.bg, borderColor: t.colors.line } },
    parca("t-panel", t.colors.panel), parca("t-text", t.colors.text), parca("t-muted", t.colors.muted), parca("t-accent", t.colors.accent));
}

function temaSilIste(t) {
  durum.onay = {
    baslik: "Delete this theme?",
    metin: `"${t.ad}" will be removed.`,
    onay: "Delete",
    tehlike: true,
    islem: async () => {
      ozelTemalar = ozelTemalar.filter((x) => x.id !== t.id);
      ozelTemalariKaydet();
      if (temaDuzenle === t.id) temaDuzenle = null;
      if (aktifTemaId() === t.id) { localStorage.setItem("sakai_tema", "graphite"); temaDegiskenleri(aktifTema()); }
      yeniden();
    },
  };
  yeniden();
}

function temalarView() {
  const aktifId = aktifTemaId();
  const kartlar = tumTemalar().map((t) => {
    const kart = h("div", { class: "tema-kart" + (t.id === aktifId ? " on" : "") },
      h("button", { type: "button", class: "tema-sec", onclick: () => temaSec(t.id) },
        temaOnizleme(t),
        h("span", { class: "tema-ad" }, t.ad),
        h("span", { class: "tema-tur" }, t.dark ? "Dark" : "Light")));
    if (t.id.startsWith("t-") && durum.ayarDuzenle) {
      kart.appendChild(h("div", { class: "tema-eylem" },
        h("button", { type: "button", onclick: () => { temaDuzenle = t.id; yeniden(); } }, "Edit"),
        h("button", { type: "button", class: "tehlike", onclick: () => temaSilIste(t) }, "Delete")));
    }
    return kart;
  });

  const izgarA = [h("div", { class: "tema-izgara" },
    ...kartlar,
    durum.ayarDuzenle ? h("button", {
      type: "button", class: "tema-yeni",
      onclick: () => {
        const kaynak = aktifTema();
        const n = ozelTemalar.length + 1;
        const yeni = { id: "t-" + Date.now().toString(36), ad: `Custom ${n}`, dark: kaynak.dark, colors: { ...kaynak.colors } };
        ozelTemalar.push(yeni);
        ozelTemalariKaydet();
        temaDuzenle = yeni.id;
        yeniden();
      },
    }, "+ New theme") : null)];

  const duzenlenen = temaDuzenle ? tumTemalar().find((t) => t.id === temaDuzenle) : null;
  if (duzenlenen && durum.ayarDuzenle) {
    izgarA.push(h("div", { class: "tema-editor" },
      h("div", { class: "tema-editor-ust" },
        h("input", {
          class: "girdi", value: duzenlenen.ad, spellcheck: "false",
          oninput: (e) => { duzenlenen.ad = e.target.value; ozelTemalariKaydet(); if (aktifTemaId() === duzenlenen.id) temaDegiskenleri(duzenlenen); },
          onchange: () => yeniden(),
        }),
        h("span", { class: "tema-koyu" },
          switchDugme(duzenlenen.dark, (v) => temaKaydet({ ...duzenlenen, dark: v })),
          "Dark"),
        h("button", { type: "button", class: "sayfa-btn", onclick: () => { temaDuzenle = null; yeniden(); } }, "Close")),
      h("div", { class: "tema-renkler" },
        ...TEMA_RENKLERI.map((k) =>
          h("label", { class: "tema-renk" },
            h("input", {
              type: "color", value: duzenlenen.colors[k],
              oninput: (e) => {
                duzenlenen.colors[k] = e.target.value;
                ozelTemalariKaydet();
                if (aktifTemaId() === duzenlenen.id) temaDegiskenleri(duzenlenen);
              },
            }),
            h("span", null, k))))));
  }
  return h("div", { class: "tema" }, ...izgarA);
}

/* ---- Models ---- */
let modelAra = "";
let modelKapali = oku("sakai_modeller_kapali", {}) || {};
let modelButce = oku("sakai_model_butce", {}) || {};
let modelSecili = new Set();
function modelKaydet() {
  yaz("sakai_modeller_kapali", modelKapali);
  yaz("sakai_model_butce", modelButce);
  fetch("/api/pools/model-state", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ kapali: modelKapali, butce: modelButce }),
  }).catch(() => {});
}
function refKisa(ref) { return String(ref || "").replace(/^[^/]+\//, ""); }
function modelGorunen() {
  const modeller = durum.havuzlar?.models || [];
  const q = modelAra.trim().toLowerCase();
  return q ? modeller.filter((m) => m.ref.toLowerCase().includes(q) || (m.tags || []).some((x) => String(x).toLowerCase().includes(q))) : modeller;
}
function modelGruplari() {
  const modeller = durum.havuzlar?.models || [];
  const gorunen = modelGorunen();
  const duzenle = durum.ayarDuzenle;
  const parcalar = [];
  const modality = durum.havuzlar?.modality || {};
  const modKartlar = [
    ["image · low", modality.read?.image?.low], ["image · high", modality.read?.image?.high],
    ["video · low", modality.read?.video?.low], ["video · high", modality.read?.video?.high],
    ["audio · low", modality.read?.audio?.low], ["audio · high", modality.read?.audio?.high],
    ["writer", modality.write],
  ];
  if (!modelAra.trim()) {
    parcalar.push(h("section", { class: "grup" },
      h("div", { class: "grup-ust" }, h("h3", null, "Modality helpers"), h("span", { class: "chip" }, "auto")),
      h("p", { class: "grup-not" }, "Media goes to helper models."),
      h("div", { class: "mod-izgara" },
        ...modKartlar.map(([ad, ref]) =>
          h("div", { class: "mod-satir" + (ref ? "" : " yok") },
            h("span", { class: "mod-ad" }, ad),
            h("span", { class: "mono mod-ref" }, ref ? refKisa(ref) : "—"),
            h("span", { class: "chip" }, ref ? (String(ref).split("/")[0] || "") : "none"))))));
  }
  for (const [seviye, ad] of [["low", "Low"], ["medium", "Medium"], ["high", "High"]]) {
    const liste = gorunen.filter((m) => m.tier === seviye);
    if (!liste.length) continue;
    const acik = liste.filter((m) => !modelKapali[m.ref]).length;
    parcalar.push(h("section", { class: "grup" },
      h("div", { class: "grup-ust" }, h("h3", null, ad), h("span", { class: "chip" }, `${acik}/${liste.length}`)),
      h("div", { class: "mizgara" },
        ...liste.map((m) => {
          const kapali = !!modelKapali[m.ref];
          const secili = modelSecili.has(m.ref);
          const butce = modelButce[m.ref] || "default";
          const kart = h("div", {
            class: "mcard" + (kapali ? " kapali" : "") + (duzenle ? " secilebilir" : "") + (secili ? " secili" : ""),
            title: m.ref,
            onclick: duzenle ? () => { if (modelSecili.has(m.ref)) modelSecili.delete(m.ref); else modelSecili.add(m.ref); yeniden(); } : null,
          },
            h("div", { class: "mcard-ust" },
              duzenle ? h("span", { class: "mcard-sec" + (secili ? " on" : "") }, secili ? ikon("isaret", 9) : null) : null,
              h("span", { class: "mcard-ad" }, refKisa(m.ref)),
              duzenle ? h("span", { onclick: (e) => e.stopPropagation() },
                switchDugme(!kapali, (v) => { modelKapali[m.ref] = !v; modelKaydet(); yeniden(); })) : null),
            h("div", { class: "mcard-alt" },
              h("span", { class: "chip" }, m.provider || ""),
              ...(m.tags || []).slice(0, 2).map((x) => h("span", { class: "chip soluk" }, x))));
          if (duzenle) {
            kart.appendChild(h("div", { class: "mcard-butce", onclick: (e) => e.stopPropagation() },
              h("span", { class: "etiket" }, "Reasoning"),
              segDugme([{ value: "default", label: "Default" }, { value: "low", label: "3k" }, { value: "medium", label: "5k" }, { value: "high", label: "8k" }],
                butce, (v) => { modelButce[m.ref] = v; modelKaydet(); yeniden(); }, false, true)));
          }
          return kart;
        }))));
  }
  if (!gorunen.length) parcalar.push(h("div", { class: "bos-mod" }, "No models match."));
  return parcalar;
}
function modellerView() {
  const duzenle = durum.ayarDuzenle;
  const modeller = durum.havuzlar?.models || [];
  const acik = modeller.filter((m) => !modelKapali[m.ref]).length;
  const gorunen = modelGorunen();
  const hepsiSecili = gorunen.length > 0 && gorunen.every((m) => modelSecili.has(m.ref));
  return h("div", { class: "modeller" },
    h("div", { class: "ara-kutu" },
      ikon("ara", 14),
      h("input", {
        value: modelAra, placeholder: "Search models", spellcheck: "false",
        oninput: (e) => { modelAra = e.target.value; const alan = document.querySelector(".model-alan"); if (alan) alan.replaceChildren(...modelGruplari()); },
      }),
      h("span", { class: "ara-sayi" }, `${acik}/${modeller.length} enabled`)),
    duzenle ? h("div", { class: "model-arac" },
      h("label", { class: "model-hepsi" },
        h("input", {
          type: "checkbox", checked: hepsiSecili,
          onchange: () => { modelSecili = hepsiSecili ? new Set() : new Set(gorunen.map((m) => m.ref)); yeniden(); },
        }),
        h("span", null, "Select all")),
      h("span", { class: "esnek" }),
      h("span", { class: "mono model-secili" }, `${modelSecili.size} selected`),
      h("button", { type: "button", class: "btn mini", disabled: !modelSecili.size, onclick: () => { modelSecili.forEach((r) => { modelKapali[r] = false; }); modelKaydet(); yeniden(); } }, "Turn on"),
      h("button", { type: "button", class: "btn mini", disabled: !modelSecili.size, onclick: () => { modelSecili.forEach((r) => { modelKapali[r] = true; }); modelKaydet(); yeniden(); } }, "Turn off"),
      h("span", { class: "model-butce-etiket" }, "Reasoning"),
      segDugme([{ value: "default", label: "—" }, { value: "low", label: "3k" }, { value: "medium", label: "5k" }, { value: "high", label: "8k" }],
        "default", (v) => { if (!modelSecili.size) return; modelSecili.forEach((r) => { modelButce[r] = v; }); modelKaydet(); modelSecili = new Set(); yeniden(); }, !modelSecili.size, true),
      h("button", { type: "button", class: "btn mini ghost", disabled: !modelSecili.size, onclick: () => { modelSecili = new Set(); yeniden(); } }, "Clear")) : null,
    h("div", { class: "model-alan" }, ...modelGruplari()));
}

/* ---- Purposes ---- */
const AMAC_GOREVLER = ["embed", "rerank", "safety", "pii", "translate", "decide"];
let amacQ = "";
let amacAcik = false;
let amacCfg = null;
function amaclarInit() {
  if (amacCfg) return;
  amacCfg = durum.havuzlar?.purposes || {};
}
function amacKaydet(cfg) {
  amacCfg = cfg;
  fetch("/api/pools/purposes", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ purposes: cfg }),
  }).catch(() => {});
  yeniden();
}
function amacSatirlar() {
  const modeller = durum.havuzlar?.models || [];
  const chat = amacCfg?.chat?.models || [];
  const q = amacQ.trim().toLowerCase();
  const suzulmus = q ? modeller.filter((m) => m.ref.toLowerCase().includes(q)) : modeller;
  if (!suzulmus.length) return [h("div", { class: "amac-bos" }, "No models match.")];
  return suzulmus.map((m) =>
    h("label", { class: "amac-satir" },
      h("input", {
        type: "checkbox", checked: chat.includes(m.ref),
        onchange: (e) => amacKaydet({ ...amacCfg, chat: { models: e.target.checked ? [...chat, m.ref] : chat.filter((x) => x !== m.ref) } }),
      }),
      h("span", { class: "mono" }, m.ref),
      h("span", { class: "chip" }, m.provider || "")));
}
function amaclarView() {
  amaclarInit();
  const modeller = durum.havuzlar?.models || [];
  const cfg = amacCfg || {};
  const chat = cfg.chat?.models || [];
  const duzenle = durum.ayarDuzenle;
  return h("div", { class: "amac" },
    h("p", { class: "amac-hint" }, "Pick which models the chat may use. Nothing selected means all models."),
    h("div", { class: "amac-kart" },
      h("div", { class: "amac-ust" },
        h("div", null,
          h("b", null, "Chat"),
          h("span", { class: "amac-not" }, chat.length ? `${chat.length} selected` : "All models")),
        duzenle ? h("button", { type: "button", class: "sayfa-btn", onclick: () => { amacAcik = !amacAcik; yeniden(); } }, amacAcik ? "Close" : "Choose models") : null),
      amacAcik && duzenle ? h("div", { class: "amac-secim" },
        h("label", { class: "amac-ara" },
          ikon("ara", 13),
          h("input", {
            value: amacQ, placeholder: "Search models", spellcheck: "false",
            oninput: (e) => { amacQ = e.target.value; const l = document.querySelector(".amac-liste"); if (l) l.replaceChildren(...amacSatirlar()); },
          })),
        h("div", { class: "amac-liste" }, ...amacSatirlar()),
        h("div", { class: "amac-alt" },
          h("span", null, chat.length ? `${chat.length} selected` : "All models"),
          h("button", {
            type: "button", class: "sayfa-btn", disabled: !chat.length,
            onclick: () => amacKaydet({ ...amacCfg, chat: { models: [] } }),
          }, "Use all"))) : null),
    h("p", { class: "amac-hint dar" }, "Tasks use a single model."),
    h("div", { class: "amac-gorevler" },
      ...AMAC_GOREVLER.map((ad) => {
        const seciliRef = cfg[ad]?.models?.[0] || "";
        const ekstra = seciliRef && !modeller.some((m) => m.ref === seciliRef) ? [seciliRef] : [];
        const secenekler = [...modeller.map((m) => m.ref), ...ekstra];
        return h("div", { class: "amac-gorev" },
          h("span", null, ad[0].toUpperCase() + ad.slice(1)),
          duzenle
            ? h("select", {
                onchange: (e) => amacKaydet({ ...amacCfg, [ad]: { models: e.target.value ? [e.target.value] : [] } }),
              },
                h("option", { value: "", selected: !seciliRef }, "Default"),
                ...secenekler.map((ref) => h("option", { value: ref, selected: seciliRef === ref }, refKisa(ref))))
            : h("span", { class: "mono amac-deger" }, seciliRef ? refKisa(seciliRef) : "Default"));
      })));
}

/* ---- Connections ---- */
let bagFormAcik = false;
let bagDuzenlenen = null;
let bagForm = { id: "", adapter: "openai", baseUrl: "", key: "" };
let bagTestler = {};
let bagEkstra = (() => { const v = oku("sakai_baglantilar", []); return Array.isArray(v) ? v : []; })();
function bagKaydetDur() {
  const b = document.querySelector(".bag-kaydet");
  if (b) b.disabled = !bagForm.id.trim() || !bagForm.baseUrl.trim();
}
async function bagTestEt(govde, anahtar) {
  bagTestler[anahtar] = { ok: false, message: "Testing…" };
  yeniden();
  try {
    const r = await api("/api/providers/test", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(govde),
    });
    bagTestler[anahtar] = r.ok
      ? { ok: true, message: `${r.count ?? 0} models found` }
      : { ok: false, message: `Failed: ${r.message ?? ""}`.slice(0, 70) };
  } catch (e) {
    bagTestler[anahtar] = { ok: false, message: `Failed: ${e.message}`.slice(0, 70) };
  }
  yeniden();
}
async function bagKaydet() {
  const id = bagForm.id.trim().toLowerCase();
  const baseUrl = bagForm.baseUrl.trim();
  if (!id || !baseUrl) return;
  try {
    const r = await api("/api/providers", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, adapter: bagForm.adapter, baseUrl, key: bagForm.key.trim() }),
    });
    bagTestler[id] = r.scanError
      ? { ok: false, message: `Failed: ${r.scanError}`.slice(0, 70) }
      : { ok: true, message: `${r.models ?? 0} models found` };
  } catch (e) {
    bagTestler[id] = { ok: false, message: `Failed: ${e.message}`.slice(0, 70) };
  }
  bagFormAcik = false; bagDuzenlenen = null; bagForm = { id: "", adapter: "openai", baseUrl: "", key: "" };
  await veriYukle();
  yeniden();
}
function baglantilarView() {
  const duzenle = durum.ayarDuzenle;
  const liste = durum.havuzlar?.providers || [];
  return h("div", { class: "panel-govde" },
    h("header", { class: "panel-bas" },
      h("h2", null, "Connections"),
      h("p", null, "Model providers and keys.")),
    duzenle ? h("div", { class: "baglanti-arac" },
      h("button", {
        type: "button", class: "btn",
        onclick: () => { bagFormAcik = !bagFormAcik; if (!bagFormAcik) { bagDuzenlenen = null; bagForm = { id: "", adapter: "openai", baseUrl: "", key: "" }; } yeniden(); },
      }, bagFormAcik ? "Cancel" : "Add provider"),
      bagFormAcik ? h("span", { class: "mono baglanti-form-ad" }, bagDuzenlenen || "") : null) : null,
    h("div", { class: "baglantilar" },
      !liste.length ? h("div", { class: "baglanti-bos" }, "No providers yet.") : null,
      ...liste.map((p) =>
        h("div", { class: "baglanti" },
          h("div", { class: "baglanti-ust" },
            h("span", { class: "mono" }, p.id),
            h("span", { class: "chip" }, p.adapter || ""),
            p.builtin ? h("span", { class: "chip soluk" }, "Built-in") : null,
            h("span", { class: `chip ${p.hasKey ? "soluk" : "tehlike"}` }, p.hasKey ? "Key set" : "No key")),
          h("div", { class: "baglanti-adres mono" }, p.baseUrl || ""),
          h("div", { class: "baglanti-alt" },
            h("span", { class: "chip" }, `${p.models || 0} models`),
            bagTestler[p.id] ? h("span", { class: `test-not ${bagTestler[p.id].ok ? "iyi" : "kotu"}` }, bagTestler[p.id].message) : null,
            h("span", { class: "esnek" }),
            duzenle ? h("button", { type: "button", class: "btn mini ghost", onclick: () => bagTestEt({ id: p.id }, p.id) }, "Test") : null,
            duzenle ? h("button", {
              type: "button", class: "btn mini ghost",
              onclick: () => { bagDuzenlenen = p.id; bagForm = { id: p.id, adapter: p.adapter || "openai", baseUrl: p.baseUrl || "", key: "" }; bagFormAcik = true; yeniden(); },
            }, "Edit") : null,
            duzenle && !p.builtin ? h("button", {
              type: "button", class: "btn mini danger", title: "Delete",
              onclick: () => {
              durum.onay = {
                baslik: "Delete provider?", metin: `"${p.id}" and its models will be removed.`, onay: "Delete", tehlike: true,
                islem: async () => {
                  try { await api(`/api/providers/${encodeURIComponent(p.id)}`, { method: "DELETE" }); } catch {}
                  await veriYukle();
                  yeniden();
                },
              };
              yeniden();
            },
            }, ikon("cop", 13)) : null)))),
    duzenle && bagFormAcik ? h("div", { class: "baglanti-ekle" },
      h("div", { class: "baglanti-ekle-ust" }, ikon("plus", 13), h("span", null, bagDuzenlenen ? "Edit provider" : "Add provider")),
      h("div", { class: "form-izgara" },
        h("label", { class: "alan" }, h("span", null, "ID"),
          h("input", {
            class: "girdi", value: bagForm.id, placeholder: "my-provider", spellcheck: "false", disabled: !!bagDuzenlenen,
            oninput: (e) => { bagForm.id = e.target.value; bagKaydetDur(); },
          })),
        h("label", { class: "alan" }, h("span", null, "Adapter"),
          h("select", {
            class: "girdi",
            onchange: (e) => { bagForm.adapter = e.target.value; },
          }, ...["openai", "anthropic", "google"].map((a) => h("option", { value: a, selected: bagForm.adapter === a }, a)))),
        h("label", { class: "alan" }, h("span", null, "Base URL"),
          h("input", {
            class: "girdi", value: bagForm.baseUrl, placeholder: "https://api.example.com/v1", spellcheck: "false",
            oninput: (e) => { bagForm.baseUrl = e.target.value; bagKaydetDur(); },
          })),
        h("label", { class: "alan" }, h("span", null, "API key"),
          h("input", {
            class: "girdi", type: "password", value: bagForm.key, placeholder: "sk-...", spellcheck: "false",
            oninput: (e) => { bagForm.key = e.target.value; },
          }),
          h("em", { class: "alan-not" }, "Stored locally. Never shown again."))),
      bagTestler.__form ? h("div", { class: `test-not ${bagTestler.__form.ok ? "iyi" : "kotu"}` }, bagTestler.__form.message) : null,
      h("div", { class: "form-alt" },
        h("button", { type: "button", class: "btn ghost", onclick: () => bagTestEt({ id: bagForm.id.trim().toLowerCase(), adapter: bagForm.adapter, baseUrl: bagForm.baseUrl.trim(), key: bagForm.key.trim() }, "__form") }, "Test"),
        h("button", {
          type: "button", class: "btn primary bag-kaydet",
          disabled: !bagForm.id.trim() || !bagForm.baseUrl.trim(), onclick: bagKaydet,
        }, "Save"))) : null);
}

/* ---- Persona ---- */
const PERSONA_TEMEL = "You are sakai, a local AI assistant. Be direct and accurate. Answer in the user's language. Do not invent facts; say when you are unsure. Use tools when they help.";
let profiller = (() => {
  const v = oku("sakai_profiller", null);
  const liste = Array.isArray(v) && v.length ? v : [{ id: "default", ad: "Default", not: "" }];
  if (!liste.some((p) => p.id === "default")) liste.unshift({ id: "default", ad: "Default", not: "" });
  return liste;
})();
let aktifProfilId = localStorage.getItem("sakai_profil") || "default";
function profillerKaydet() {
  yaz("sakai_profiller", profiller);
  fetch("/api/pools/personas", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: profiller, aktif: aktifProfilId }),
  }).catch(() => {});
}
function aktifProfil() { return profiller.find((p) => p.id === aktifProfilId) || profiller[0]; }
function personaView() {
  const duzenle = durum.ayarDuzenle;
  const aktif = aktifProfil();
  const varsayilan = !aktif || aktif.id === "default";
  return h("div", { class: "panel-govde" },
    h("header", { class: "panel-bas" },
      h("h2", null, "Persona"),
      h("p", null, "Instruction profiles for chat.")),
    h("div", { class: "persona" },
      h("div", { class: "persona-liste" },
        h("div", { class: "persona-bas" },
          h("span", null, "Profiles"),
          duzenle ? h("button", {
            type: "button", class: "btn mini",
            onclick: () => {
              const yeni = { id: Date.now().toString(36), ad: "New persona", not: "" };
              profiller.push(yeni); profillerKaydet();
              aktifProfilId = yeni.id; localStorage.setItem("sakai_profil", yeni.id);
              yeniden();
            },
          }, ikon("plus", 12), h("span", null, "New")) : null),
        ...profiller.map((p) =>
          h("div", {
            class: "persona-satir" + (p.id === aktif?.id ? " aktif" : ""),
            onclick: () => { aktifProfilId = p.id; localStorage.setItem("sakai_profil", p.id); profillerKaydet(); yeniden(); },
          },
            h("span", { class: "persona-ad" }, p.ad || "Unnamed"),
            p.id === "default" ? h("span", { class: "chip" }, "Base") : null,
            duzenle && p.id !== "default" ? h("button", {
              type: "button", class: "btn mini danger", title: "Delete persona",
              onclick: (e) => {
                e.stopPropagation();
                durum.onay = {
                  baslik: "Delete persona?", metin: `"${p.ad}" will be removed.`, onay: "Delete", tehlike: true,
                  islem: async () => {
                    profiller = profiller.filter((x) => x.id !== p.id); profillerKaydet();
                    if (aktifProfilId === p.id) { aktifProfilId = "default"; localStorage.setItem("sakai_profil", "default"); }
                    yeniden();
                  },
                };
                yeniden();
              },
            }, ikon("cop", 13)) : null))),
      h("div", { class: "persona-duzen" },
        h("label", { class: "alan" }, h("span", null, "Name"),
          h("input", {
            class: "girdi", value: aktif?.ad ?? "", spellcheck: "false",
            disabled: varsayilan || !duzenle,
            oninput: (e) => { aktif.ad = e.target.value; profillerKaydet(); },
            onchange: () => yeniden(),
          })),
        h("label", { class: "alan" }, h("span", null, "Instructions"),
          h("textarea", {
            class: "girdi persona-metin", rows: "11", spellcheck: "false",
            disabled: varsayilan || !duzenle,
            oninput: (e) => { aktif.not = e.target.value; profillerKaydet(); },
          }, varsayilan ? PERSONA_TEMEL : (aktif?.not ?? ""))),
        h("div", { class: "ayar-not" }, varsayilan ? "The default profile uses the base instructions above." : "Appended to the base instructions."),
        !varsayilan && duzenle ? h("div", { class: "form-alt" },
          h("button", { type: "button", class: "btn primary", onclick: () => { profillerKaydet(); yeniden(); } }, "Save")) : null)));
}

function kopyaDugme(metin) {
  return h("button", {
    type: "button", class: "sayfa-btn",
    onclick: async (e) => {
      await kopyala(metin);
      const b = e.currentTarget;
      b.replaceChildren(ikon("isaret", 13), document.createTextNode("Copied"));
      setTimeout(() => b.replaceChildren(ikon("kopya", 13), document.createTextNode("Copy")), 1400);
    },
  }, ikon("kopya", 13), h("span", null, "Copy"));
}

function profilView() {
  const m = durum.meta || { modeller: 0, saglayicilar: 0, anahtarli: 0 };
  const ad = (localStorage.getItem("sakai_isim") || "").trim();
  const harf = ad ? ad[0].toUpperCase() : "";
  const mesajSayisi = durum.threadler.reduce((a, t) => a + (Number(t.count) || 0), 0);
  const kok = localStorage.getItem("sakai_kok") || "";
  const sayilar = durum.havuzlar?.counts || {};
  const kartlar = [
    ["Sessions", durum.threadler.length],
    ["Messages", mesajSayisi],
    ["Models", m.modeller],
    ["Tools", sayilar.tools ?? 0],
    ["Agents", sayilar.agents ?? 0],
    ["Flows", sayilar.workflows ?? 0],
    ["Swarms", sayilar.swarms ?? 0],
  ];
  const bilgi = (ad2, deger) => h("div", null, h("span", null, ad2), h("span", { class: "mono" }, deger));
  return h("div", { class: "profil" },
    h("header", { class: "profil-ust" },
      h("div", { class: "profil-foto" }, harf || logoKelime(30)),
      h("div", { class: "profil-kim" },
        h("h2", null, ad || "No name"),
        h("p", null, "local account"))),
    h("div", { class: "profil-izgara" },
      ...kartlar.map(([ad2, deger]) => h("div", { class: "profil-kart" }, h("b", null, String(deger)), h("span", null, ad2)))),
    h("div", { class: "profil-bilgi" },
      bilgi("Persona", aktifProfil()?.ad || "Default"),
      bilgi("Language", (durum.dil || "en").toUpperCase()),
      bilgi("Gateway", "localhost"),
      bilgi("DB", "Local SQLite"),
      bilgi("Version", "v1.0")));
}

function apiView() {
  const uclar = [
    ["GET", "/api/meta", "Counts and pools"],
    ["GET", "/api/threads", "Sessions"],
    ["POST", "/api/chat", "Send a message"],
    ["GET", "/api/files/list", "Folder items"],
    ["POST", "/api/term", "Run one command"],
    ["GET", "/api/logs", "Local log lines"],
  ];
  const ornek = ['{', '  "threadId": "<thread id>",', '  "text": "hello"', '}'].join("\n");
  return h("div", { class: "api-gomulu" },
    h("div", { class: "api-ust" },
      h("span", { class: "nokta iyi" }),
      h("span", null, "Connected · local")),
    h("section", { class: "api-blok" },
      h("div", { class: "api-bas" }, h("span", null, "Base"), kopyaDugme("sakai://localhost")),
      h("code", { class: "api-kod" }, "sakai://localhost")),
    h("section", { class: "api-blok" },
      h("div", { class: "api-bas" }, h("span", null, "Endpoints")),
      h("div", { class: "api-uclar" },
        ...uclar.map(([yol, ad, not]) =>
          h("div", { class: "api-uc" },
            h("span", { class: `api-yol ${yol.toLowerCase()}` }, yol),
            h("code", null, ad),
            h("span", { class: "api-not" }, not))))),
    h("section", { class: "api-blok" },
      h("div", { class: "api-bas" }, h("span", null, "Example"), kopyaDugme(ornek)),
      h("pre", { class: "api-kod cok" }, ornek)));
}

function ayarlar() {
  const m = durum.meta || { modeller: 0, saglayicilar: 0, anahtarli: 0 };
  const kok = localStorage.getItem("sakai_kok") || "—";
  const bolumler = ["general", "account", "appearance", "models", "purposes", "connections", "persona", "api", "advanced"];

  const icerik = h("div", {
    class: "ayar-icerik",
    onscroll: (e) => {
      const kap = e.currentTarget;
      let aktifId = "general";
      for (const id of bolumler) {
        const el = document.getElementById("ayar-" + id);
        if (el && el.offsetTop <= kap.scrollTop + 140) aktifId = id;
      }
      document.querySelectorAll(".ayar-nokta button").forEach((b) => b.classList.toggle("on", b.dataset.hedef === aktifId));
    },
  },
    h("div", { class: "ayar-kolon" },
      h("div", { class: "ayar-ustbar" },
        h("span", { class: "ayar-ustbar-ad" }, "Settings"),
        h("div", { class: "seg" },
          h("button", { type: "button", class: !durum.ayarDuzenle ? "on" : "", onclick: () => { durum.ayarDuzenle = false; yeniden(); } }, "View"),
          h("button", { type: "button", class: durum.ayarDuzenle ? "on" : "", onclick: () => { durum.ayarDuzenle = true; yeniden(); } }, "Edit"))),

      h("section", { class: "ayar-blok", id: "ayar-general" },
        h("header", { class: "ayar-bas" },
          h("h2", null, "General"),
          h("p", null, "Connection, name and display.")),
        h("div", { class: "ayar-bolum" },
          h("h3", null, "Connection"),
          h("div", { class: "alan" },
            h("div", { class: "alan-ust" }, h("span", null, "Name"), h("em", null, "Shown in the greeting.")),
            h("input", {
              class: "girdi", value: localStorage.getItem("sakai_isim") || "", placeholder: "Your name", spellcheck: "false",
              disabled: !durum.ayarDuzenle,
              oninput: (e) => localStorage.setItem("sakai_isim", e.target.value),
            })),
          ayarSatir("Gateway", "embedded"),
          ayarSatir("Status", durum.durum),
          ayarSatir("Selection", "auto"),
          h("div", { class: "ayar-satir" },
            h("span", null, "Language"),
            segDugme([{ value: "en", label: "EN" }, { value: "tr", label: "TR" }], durum.dil,
              (v) => { durum.dil = v; localStorage.setItem("sakai_lang", v); yeniden(); }, !durum.ayarDuzenle, true)),
          h("div", { class: "ayar-satir" },
            h("span", null, "Terminal shell"),
            kabukSecimi(!durum.ayarDuzenle)),
          h("div", { class: "ayar-satir" },
            h("span", null, "Start at login"),
            switchDugme(durum.giris, (v) => {
              durum.giris = v;
              localStorage.setItem("sakai_giris", String(v));
              window.sakaiWin?.prefsSetLogin(v);
              yeniden();
            }, !durum.ayarDuzenle)))),

      h("section", { class: "ayar-blok", id: "ayar-account" },
        h("header", { class: "ayar-bas" },
          h("h2", null, "Account"),
          h("p", null, "Your local profile.")),
        profilView()),

      h("section", { class: "ayar-blok", id: "ayar-appearance" },
        h("header", { class: "ayar-bas" },
          h("h2", null, "Appearance"),
          h("p", null, "Themes change colors only. Layout stays the same.")),
        temalarView()),

      h("section", { class: "ayar-blok", id: "ayar-models" },
        h("header", { class: "ayar-bas" },
          h("h2", null, "Models"),
          h("p", null, "All models in one panel.")),
        modellerView()),

      h("section", { class: "ayar-blok", id: "ayar-purposes" },
        h("header", { class: "ayar-bas" },
          h("h2", null, "Purposes"),
          h("p", null, "Which models each task may use.")),
        amaclarView()),

      h("section", { class: "ayar-blok", id: "ayar-connections" },
        baglantilarView()),

      h("section", { class: "ayar-blok", id: "ayar-persona" },
        personaView()),

      h("section", { class: "ayar-blok", id: "ayar-api" },
        h("header", { class: "ayar-bas" },
          h("h2", null, "API"),
          h("p", null, "Embedded local API. No server, no port.")),
        apiView()),

      h("section", { class: "ayar-blok", id: "ayar-advanced" },
        h("header", { class: "ayar-bas" },
          h("h2", null, "Advanced"),
          h("p", null, "Technical details of this install.")),
        h("div", { class: "ayar-istat" },
          h("div", null, h("span", null, "Version"), h("b", null, "v1.0")),
          h("div", null, h("span", null, "API"), h("b", null, "embedded")),
          h("div", null, h("span", null, "DB"), h("b", null, "Local SQLite"))))));

  return h("div", { class: "ayar-sayfa" },
    icerik,
    h("nav", { class: "ayar-nokta", "aria-label": "Sections" },
      ...bolumler.map((id, i) =>
        h("button", {
          type: "button", class: i === 0 ? "on" : "", title: anahtarAd(id)[1], "data-hedef": id,
          onclick: () => document.getElementById("ayar-" + id)?.scrollIntoView({ behavior: "smooth" }),
        }))));
}

/* ---- diyaloglar + palet ---- */
function onayDialog() {
  const o = durum.onay;
  const kapat = () => { durum.onay = null; yeniden(); };
  return h("div", {
    class: "perde",
    onmousedown: (e) => { if (e.target === e.currentTarget) kapat(); },
  },
    h("div", { class: "diyalog", role: "dialog", "aria-label": o.baslik },
      h("button", { type: "button", class: "diyalog-kapat", title: "Close", onclick: kapat }, ikon("x", 15)),
      h("h3", null, o.baslik),
      o.metin ? h("p", null, o.metin) : null,
      h("div", { class: "diyalog-eylem" },
        h("button", { type: "button", class: "sayfa-btn", onclick: kapat }, "Cancel"),
        h("button", {
          type: "button", class: "sayfa-btn " + (o.tehlike === false ? "dolu" : "tehlike"),
          onclick: () => { const islem = o.islem; durum.onay = null; yeniden(); Promise.resolve(islem?.()).catch(() => {}); },
        }, o.onay || "OK"))));
}

function bilgiDialog() {
  const kapat = () => { durum.bilgiAcik = false; yeniden(); };
  const kbd = (...tus) => h("span", null, ...tus.map((t) => h("kbd", null, t)), " ");
  const kisayol = (tusler, ad) => h("span", null, ...tusler.map((t) => h("kbd", null, t)), " " + ad);
  const satir = (ad, deger) => h("div", null, h("span", null, ad), h("span", { class: "mono" }, deger));
  return h("div", {
    class: "perde",
    onmousedown: (e) => { if (e.target === e.currentTarget) kapat(); },
  },
    h("div", { class: "diyalog hakkinda", role: "dialog", "aria-label": "About sakai" },
      h("button", { type: "button", class: "diyalog-kapat", title: "Close", onclick: kapat }, ikon("x", 13)),
      h("div", { class: "hakkinda-logo" }, logoKelime(112)),
      h("p", { class: "hakkinda-not" }, "A local workstation. Chats, files and settings stay on this device."),
      h("div", { class: "hakkinda-tablo" },
        satir("Version", "v1.0"),
        satir("Gateway", "localhost"),
        satir("Database", "Local SQLite"),
        satir("Data", "local")),
      h("div", { class: "hakkinda-kisa" },
        h("span", { class: "hakkinda-bas" }, "Shortcuts"),
        h("div", { class: "kisa-izgara" },
          kisayol(["Ctrl", "K"], "Command palette"),
          kisayol(["Ctrl", "T"], "New chat"),
          kisayol(["Ctrl", "W"], "Close tab"),
          kisayol(["Ctrl", ","], "Settings"),
          kisayol(["Ctrl", "Shift", "S"], "Sessions"),
          kisayol(["Ctrl", "Shift", "E"], "Logs")))));
}

function ayarBolumAc(id) {
  sekmeAc("settings");
  setTimeout(() => document.getElementById("ayar-" + id)?.scrollIntoView({ behavior: "smooth" }), 80);
}

function paletKomutlari() {
  return [
    { ad: "New chat", ipucu: "Chat", run: () => yeniSohbet() },
    { ad: "Home", ipucu: "Tab", run: () => sekmeAc("home") },
    { ad: "Sessions", ipucu: "Tab", run: () => sekmeAc("sessions") },
    { ad: "Browser", ipucu: "Tab", run: () => sekmeAc("browser") },
    { ad: "Terminal", ipucu: "Tab", run: () => sekmeAc("terminal") },
    { ad: "Files", ipucu: "Tab", run: () => sekmeAc("files") },
    { ad: "Logs", ipucu: "Tab", run: () => sekmeAc("logs") },
    { ad: "Settings", ipucu: "Tab", run: () => sekmeAc("settings") },
    { ad: "Account", ipucu: "Settings", run: () => ayarBolumAc("account") },
    { ad: "Models", ipucu: "Settings", run: () => ayarBolumAc("models") },
    { ad: "Purposes", ipucu: "Settings", run: () => ayarBolumAc("purposes") },
    { ad: "Connections", ipucu: "Settings", run: () => ayarBolumAc("connections") },
    { ad: "Persona", ipucu: "Settings", run: () => ayarBolumAc("persona") },
    { ad: "API", ipucu: "Settings", run: () => ayarBolumAc("api") },
    ...tumTemalar().map((t) => ({ ad: `Appearance: ${t.ad}`, ipucu: "Theme", run: () => temaSec(t.id) })),
    ...SEVIYELER.map((v) => ({
      ad: `Intelligence: ${seviyeEtiket("intelligence", v)}`, ipucu: "Level",
      run: () => { durum.seviye.intelligence = v; localStorage.setItem("sakai_tier", v); },
    })),
    { ad: "Shortcuts", ipucu: "Info", run: () => { durum.bilgiAcik = true; } },
  ];
}
function paletFiltre() {
  const q = durum.paletQ.trim().toLowerCase();
  const liste = paletKomutlari();
  return q ? liste.filter((k) => k.ad.toLowerCase().includes(q)) : liste;
}
function paletSatirlar() {
  const liste = paletFiltre();
  if (!liste.length) return [h("div", { class: "palet-bos" }, "No commands.")];
  durum.paletSec = Math.min(durum.paletSec, liste.length - 1);
  return liste.map((k, i) =>
    h("button", {
      type: "button", class: "palet-satir" + (i === durum.paletSec ? " secili" : ""),
      onmouseenter: () => { durum.paletSec = i; document.querySelectorAll(".palet-satir").forEach((el, j) => el.classList.toggle("secili", j === i)); },
      onclick: () => paletCalistir(k),
    }, h("span", null, k.ad), h("em", null, k.ipucu)));
}
function paletCalistir(k) {
  durum.paletAcik = false;
  durum.paletQ = "";
  durum.paletSec = 0;
  k?.run();
  yeniden();
}
function paletDialog() {
  const kapat = () => { durum.paletAcik = false; durum.paletQ = ""; yeniden(); };
  return h("div", {
    class: "perde palet-perde",
    onmousedown: (e) => { if (e.target === e.currentTarget) kapat(); },
  },
    h("div", { class: "palet", role: "dialog", "aria-label": "Command palette" },
      h("div", { class: "palet-ara" },
        ikon("ara", 15),
        h("input", {
          value: durum.paletQ, placeholder: "Search commands", spellcheck: "false",
          oninput: (e) => {
            durum.paletQ = e.target.value;
            durum.paletSec = 0;
            const l = document.querySelector(".palet-liste");
            if (l) l.replaceChildren(...paletSatirlar());
          },
          onkeydown: (e) => {
            const liste = paletFiltre();
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!liste.length) return;
              durum.paletSec = e.key === "ArrowDown"
                ? Math.min(durum.paletSec + 1, liste.length - 1)
                : Math.max(durum.paletSec - 1, 0);
              document.querySelectorAll(".palet-satir").forEach((el, j) => el.classList.toggle("secili", j === durum.paletSec));
            } else if (e.key === "Enter") {
              e.preventDefault();
              paletCalistir(liste[durum.paletSec]);
            }
          },
        })),
      h("div", { class: "palet-liste" }, ...paletSatirlar()),
      h("div", { class: "palet-alt" },
        h("span", null, "Enter to open · Esc to close"),
        h("span", null, h("kbd", null, "Ctrl"), " ", h("kbd", null, "K")))));
}

/* ---- veri + baslat ---- */
async function veriYukle() {
  try {
    const [meta, th] = await Promise.all([api("/api/meta"), api("/api/threads")]);
    durum.meta = meta;
    durum.threadler = th.items || [];
    if (durum.durum === "error") durum.durum = "ready";
  } catch (e) {
    durum.durum = "error";
  }
  try {
    durum.havuzlar = await api("/api/pools");
    const md = durum.havuzlar?.modelDurum;
    if (md && typeof md === "object") {
      if (md.kapali && typeof md.kapali === "object") modelKapali = md.kapali;
      if (md.butce && typeof md.butce === "object") modelButce = md.butce;
    }
    const pers = durum.havuzlar?.personas;
    if (pers && Array.isArray(pers.items) && pers.items.length) {
      profiller = pers.items;
      if (typeof pers.aktif === "string" && pers.aktif) aktifProfilId = pers.aktif;
      if (!profiller.some((p) => p.id === "default")) profiller.unshift({ id: "default", ad: "Default", not: "" });
    }
  } catch { /* havuzlar arka planda kalir */ }
  try {
    const sh = await api("/api/shells");
    if (Array.isArray(sh.items) && sh.items.length) {
      durum.kabuklar = sh.items;
      if (!durum.kabuk || !durum.kabuklar.some((k) => k.id === durum.kabuk)) {
        durum.kabuk = durum.kabuklar.find((k) => k.id === "pwsh")?.id || durum.kabuklar[0].id;
        localStorage.setItem("sakai_kabuk", durum.kabuk);
      }
      window.sakaiWin?.termKabuk(durum.kabuk);
    }
  } catch { /* kabuklar arka planda kalir */ }
}
function kabukSec(v) {
  durum.kabuk = v;
  localStorage.setItem("sakai_kabuk", v);
  window.sakaiWin?.termKabuk(v);
  yeniden();
}
function kabukSecimi(engelli = false, sinif = "ayar-sec") {
  const liste = durum.kabuklar.length ? durum.kabuklar : [{ id: "powershell", ad: "Windows PowerShell" }];
  return h("select", {
    class: sinif, "aria-label": "Terminal shell", disabled: engelli,
    onchange: (e) => kabukSec(e.target.value),
  }, ...liste.map((k) => h("option", { value: k.id, selected: durum.kabuk === k.id }, k.ad)));
}

function genelDinleyiciler() {
  window.addEventListener("resize", () => setTimeout(() => { browserSenkr(); termBoyutGonder(); }, 0));
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      durum.paletAcik = !durum.paletAcik;
      if (durum.paletAcik) { durum.paletQ = ""; durum.paletSec = 0; }
      yeniden();
      if (durum.paletAcik) setTimeout(() => document.querySelector(".palet-ara input")?.focus(), 0);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "s") {
      e.preventDefault();
      sekmeAc("sessions");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "e") {
      e.preventDefault();
      sekmeAc("logs");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "t") {
      e.preventDefault();
      yeniSohbet();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "w") {
      e.preventDefault();
      const aktif = durum.sekmeler[durum.aktif];
      if (aktif) sekmeKapat(aktif.id);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === ",") {
      e.preventDefault();
      sekmeAc("settings");
      return;
    }
    if (e.key === "Escape") {
      let degisti = false;
      if (durum.paletAcik) { durum.paletAcik = false; degisti = true; }
      if (durum.bilgiAcik) { durum.bilgiAcik = false; degisti = true; }
      if (durum.onay) { durum.onay = null; degisti = true; }
      if (durum.kisiAcik) { durum.kisiAcik = false; degisti = true; }
      if (durum.menuAcik) { durum.menuAcik = false; degisti = true; }
      if (durum.pencereAcik) { durum.pencereAcik = false; degisti = true; }
      if (degisti) yeniden();
    }
  });
  document.addEventListener("mousedown", (e) => {
    let degisti = false;
    if (durum.menuAcik && !e.target.closest(".sekme-ekle-kap")) { durum.menuAcik = false; degisti = true; }
    if (durum.kisiAcik && !e.target.closest(".durum-menu-kap")) { durum.kisiAcik = false; degisti = true; }
    if (durum.pencereAcik && !e.target.closest(".pencere")) { durum.pencereAcik = false; degisti = true; }
    if (degisti) yeniden();
  });
  KOK.addEventListener("click", (e) => {
    const b = e.target.closest(".kod-kopya");
    if (b) kopyala(b.parentElement.querySelector("code")?.innerText || "");
  });
}

async function baslat() {
  const lg = SORGU.get("lang");
  if (lg === "tr" || lg === "en") {
    durum.dil = lg;
    localStorage.setItem("sakai_lang", lg);
  }
  genelDinleyiciler();
  sekmeleriYukle();
  await veriYukle();
  const tab = SORGU.get("tab");
  if (tab && ADLAR[tab]) sekmeAc(tab);
  const br = SORGU.get("browser");
  if (br) sekmeAc("browser", { url: br });
  const tc = SORGU.get("term");
  if (tc) {
    sekmeAc("terminal");
    setTimeout(() => {
      termGirdi = tc;
      termGonder();
    }, 900);
  }
  yeniden();
  window.sakaiWin?.prefsGet();
  if (OTO) {
    sekmeAc("chat");
    const s = durum.sekmeler[durum.aktif];
    s.girdi = OTO;
    yeniden();
    gonder(s);
  }
}

temaDegiskenleri(aktifTema());
baslat();
