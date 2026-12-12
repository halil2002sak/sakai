// app.js - sakai arayuzu (saf JS)
import { h, ciz } from "./h.js";

const KOK = document.getElementById("kok");
const SORGU = new URLSearchParams(location.search);
const OTO = SORGU.get("prompt") || "";

const durum = {
  sekmeler: [{ id: 1, tur: "home", mesajlar: [], girdi: "", mesgul: false }],
  aktif: 0,
  sonraki: 2,
  meta: null,
  threadler: [],
  durum: "ready",
};

const ADLAR = {
  home: "Home", chat: "Chat", sessions: "Sessions", files: "Files",
  terminal: "Terminal", browser: "Browser", settings: "Settings",
};

function temaUygula(ad) {
  document.documentElement.dataset.tema = ad;
  localStorage.setItem("sakai_tema", ad);
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

async function api(yol, secenek) {
  const r = await fetch(yol, secenek);
  const t = await r.text();
  let v = null;
  try { v = t ? JSON.parse(t) : null; } catch { v = null; }
  if (!r.ok) throw new Error((v && v.message) || `HTTP ${r.status}`);
  return v;
}

function yeniden() {
  ciz(KOK, gorunum());
}

function sekmeAc(tur) {
  const v = durum.sekmeler.findIndex((s) => s.tur === tur);
  if (v >= 0) durum.aktif = v;
  else {
    durum.sekmeler.push({ id: durum.sonraki++, tur, mesajlar: [], girdi: "", mesgul: false });
    durum.aktif = durum.sekmeler.length - 1;
  }
  yeniden();
  const s = durum.sekmeler[durum.aktif];
  if (tur === "files") dosyaListele(s);
}

function sekmeKapat(id) {
  const i = durum.sekmeler.findIndex((s) => s.id === id);
  if (i < 0) return;
  durum.sekmeler.splice(i, 1);
  if (!durum.sekmeler.length) durum.sekmeler.push({ id: durum.sonraki++, tur: "home", mesajlar: [], girdi: "", mesgul: false });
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
      h("span", null, ADLAR[s.tur] || s.tur),
      h("button", { class: "sekme-kapat", onclick: (e) => { e.stopPropagation(); sekmeKapat(s.id); } }, "×")
    )
  );
  return h("div", { class: "baslik" },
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
  const m = durum.meta;
  return h("div", { class: "durum" },
    h("div", { class: "nokta" }),
    h("span", null, "local"),
    h("span", null, "·"),
    h("span", null, durum.durum),
    h("div", { class: "ara" }),
    h("span", null, m ? `${m.modeller} models` : "—"),
    h("span", null, "·"),
    h("span", null, `${durum.sekmeler.length} tabs`)
  );
}

function ekran(s) {
  switch (s.tur) {
    case "home": return home();
    case "chat": return sohbet(s);
    case "sessions": return oturumlar();
    case "files": return dosyalar(s);
    case "terminal": return terminal(s);
    case "settings": return ayarlar();
    case "browser": return tarayici(s);
    default: return yer(ADLAR[s.tur] || s.tur);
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

  const satirlar = durum.threadler.length
    ? durum.threadler.slice(0, 8).map((t) =>
        h("button", { class: "liste-satir", onclick: () => sohbetAc(t.id) },
          h("div", null,
            h("div", { class: "liste-ad" }, t.title || "Chat"),
            h("div", { class: "liste-alt" }, t.summary || `${t.count} messages`)
          )
        )
      )
    : [h("div", { class: "bos" }, "No sessions yet. Start a chat.")];

  const m = durum.meta || { modeller: 0, saglayicilar: 0, anahtarli: 0 };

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
        h("div", { class: "kart" }, h("div", { class: "liste" }, ...satirlar)),
        h("div", { class: "kart" },
          h("div", { class: "bolum", style: { marginTop: "0" } }, "System"),
          kv("Models", String(m.modeller)),
          kv("Providers", `${m.anahtarli}/${m.saglayicilar}`),
          kv("Chats", String(durum.threadler.length))
        )
      )
    )
  );
}

function kv(ad, deger) {
  return h("div", { class: "kv" }, h("span", null, ad), h("b", null, deger));
}

// ---------- Chat ----------
function sohbetAc(id) {
  const v = durum.sekmeler.find((s) => s.tur === "chat" && s.threadId === id);
  if (v) { durum.aktif = durum.sekmeler.indexOf(v); yeniden(); return; }
  durum.sekmeler.push({ id: durum.sonraki++, tur: "chat", threadId: id, mesajlar: [], girdi: "", mesgul: false });
  durum.aktif = durum.sekmeler.length - 1;
  yeniden();
  sohbetYukle(durum.sekmeler[durum.aktif]);
}

function sohbet(s) {
  const akis = h("div", { class: "sohbet-akis" });
  if (!s.mesajlar.length) {
    akis.appendChild(h("div", { class: "sohbet-bos" },
      h("div", { class: "buyuk" }, "Good afternoon"),
      h("div", { class: "soluk" }, "Ask anything. sakai picks the model.")
    ));
  }
  for (const m of s.mesajlar) {
    if (m.rol === "user") {
      akis.appendChild(h("div", { class: "mesaj kullanici" }, h("div", { class: "balon" }, m.metin)));
    } else {
      akis.appendChild(h("div", { class: "mesaj asistan" },
        h("div", { class: "mesaj-ust" }, h("span", { class: "etiket" }, "sakai")),
        h("div", { class: "md", html: markdownBasit(m.metin) })
      ));
    }
  }

  const girdi = h("textarea", {
    class: "kompozitor-girdi", rows: "1", placeholder: "Ask anything...", value: s.girdi || "",
    oninput: (e) => { s.girdi = e.target.value; },
    onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); gonder(s); } },
  });

  const govde = h("div", { class: "sohbet" },
    h("div", { class: "sohbet-bas" },
      h("div", { class: "sohbet-ad" }, s.threadId ? `thread ${s.threadId.slice(0, 8)}` : "Chat"),
      h("div", { class: "ara" })
    ),
    akis,
    h("div", { class: "kompozitor" }, girdi,
      h("button", { class: "gonder", disabled: s.mesgul, onclick: () => gonder(s) }, s.mesgul ? "…" : "↑")
    )
  );
  setTimeout(() => { akis.scrollTop = akis.scrollHeight; girdi.focus(); }, 0);
  return govde;
}

function markdownBasit(metin) {
  let out = esc(metin);
  out = out.replace(/```([\s\S]*?)```/g, (_, kod) => `<pre class="kod">${esc(kod.trim())}</pre>`);
  out = out.replace(/`([^`]+)`/g, '<code class="satir-kod">$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/^### (.+)$/gm, '<h3 class="md-baslik">$1</h3>');
  out = out.replace(/^## (.+)$/gm, '<h2 class="md-baslik">$1</h2>');
  out = out.replace(/^# (.+)$/gm, '<h1 class="md-baslik">$1</h1>');
  out = out.replace(/^- (.+)$/gm, "<li>$1</li>");
  out = out.replace(/(<li>[\s\S]*?<\/li>)/g, "<ul>$1</ul>");
  out = out.split(/\n{2,}/).map((p) => (p.trim().startsWith("<") ? p : `<p>${p.replace(/\n/g, "<br>")}</p>`)).join("");
  return out;
}

async function sohbetYukle(s) {
  if (!s.threadId) return;
  try {
    const v = await api(`/api/threads/${encodeURIComponent(s.threadId)}`);
    s.mesajlar = (v.events || [])
      .map((e) => ({
        rol: e.role,
        metin: (e.content || []).filter((b) => b.type === "text").map((b) => b.text).join(""),
      }))
      .filter((m) => m.metin);
  } catch (e) {
    s.hata = String(e.message || e);
  }
  yeniden();
}

async function gonder(s) {
  const metin = (s.girdi || "").trim();
  if (!metin || s.mesgul) return;
  s.girdi = "";
  s.mesgul = true;
  s.mesajlar.push({ rol: "user", metin });
  yeniden();
  try {
    if (!s.threadId) {
      const t = await api("/api/threads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: metin.slice(0, 60) }),
      });
      s.threadId = t.id;
    }
    const v = await api("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ threadId: s.threadId, text: metin }),
    });
    const tam = v.metin || "";
    const mesaj = { rol: "assistant", metin: "" };
    s.mesajlar.push(mesaj);
    yeniden();
    // gorunum akisi: metni parca parca yaz
    await new Promise((bitir) => {
      let i = 0;
      const adim = Math.max(2, Math.ceil(tam.length / 220));
      const zaman = setInterval(() => {
        i = Math.min(tam.length, i + adim);
        mesaj.metin = tam.slice(0, i);
        const son = document.querySelector(".mesaj.asistan:last-of-type .md");
        if (son) son.textContent = mesaj.metin;
        if (i >= tam.length) {
          clearInterval(zaman);
          bitir();
        }
      }, 16);
    });
    durum.durum = "ready";
  } catch (e) {
    s.mesajlar.push({ rol: "assistant", metin: `hata: ${e.message}` });
    durum.durum = "error";
  }
  s.mesgul = false;
  await veriYukle();
  yeniden();
}

// ---------- Browser ----------
function tarayici(s) {
  s.url = s.url || "https://";
  const adres = h("input", { class: "girdi", value: s.url,
    oninput: (e) => { s.url = e.target.value; },
    onkeydown: (e) => { if (e.key === "Enter") tarayiciAc(s); } });
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, "Browser"),
      h("div", { class: "sayfa-alt" }, "Ice gomulu degil; ayri bir WebView2 penceresinde acilir."),
      h("div", { class: "satir", style: { marginTop: "14px" } }, adres,
        h("button", { class: "mini", onclick: () => tarayiciAc(s) }, "open")
      )
    )
  );
}

function tarayiciAc(s) {
  const url = (s.url || "").trim();
  if (!url) return;
  const tam = url.startsWith("http") ? url : `https://${url}`;
  s.url = tam;
  window.sakaiWin?.browser(tam);
}

// ---------- Sessions ----------
function oturumlar() {
  const satirlar = durum.threadler.length
    ? durum.threadler.map((t) =>
        h("div", { class: "liste-satir" },
          h("button", { class: "liste-satir", style: { flex: "1" }, onclick: () => sohbetAc(t.id) },
            h("div", null,
              h("div", { class: "liste-ad" }, t.title || "Chat"),
              h("div", { class: "liste-alt" }, t.summary || `${t.count} messages`)
            )
          ),
          h("button", { class: "mini tehlike", onclick: async () => {
            await api(`/api/threads/${encodeURIComponent(t.id)}`, { method: "DELETE" });
            await veriYukle();
            yeniden();
          } }, "delete")
        )
      )
    : [h("div", { class: "bos" }, "No sessions yet.")];

  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, "Sessions"),
      h("div", { class: "bolum" }, "All"),
      h("div", { class: "kart" }, h("div", { class: "liste" }, ...satirlar))
    )
  );
}

// ---------- Files ----------
function dosyalar(s) {
  s.kok = s.kok ?? (localStorage.getItem("sakai_kok") || "");
  s.liste = s.liste || [];
  s.secili = s.secili || "";
  s.icerik = s.icerik || "";

  const yol = h("input", { class: "girdi", value: s.kok, placeholder: "C:\\yol",
    onchange: (e) => { s.kok = e.target.value; localStorage.setItem("sakai_kok", s.kok); dosyaListele(s); } });

  const liste = h("div", { class: "liste" });
  for (const g of s.liste) {
    liste.appendChild(h("button", { class: "liste-satir", onclick: () => g.klasor ? (s.kok = (s.kok.replace(/[\\/]$/, "") + "/" + g.ad), localStorage.setItem("sakai_kok", s.kok), dosyaListele(s)) : dosyaAc(s, g.yol) },
      h("span", null, g.klasor ? "› " + g.ad : "  " + g.ad)
    ));
  }

  const editor = h("textarea", { class: "metin-alan kod-alan", oninput: (e) => { s.icerik = e.target.value; s.kirli = true; } }, s.icerik);

  return h("div", { class: "dosya-ekran" },
    h("div", { class: "satir" }, yol,
      h("button", { class: "mini", onclick: () => { const p = s.kok.split(/[\\/]/); p.pop(); s.kok = p.join("/"); localStorage.setItem("sakai_kok", s.kok); dosyaListele(s); } }, "up"),
      h("button", { class: "mini", onclick: () => dosyaKaydet(s) }, "save")
    ),
    h("div", { class: "dosya-govde" },
      h("div", { class: "kart dosya-agac" }, liste),
      h("div", { class: "kart dosya-editor" },
        h("div", { class: "satir" },
          h("span", { class: "soluk" }, s.secili || "Pick a file"),
          h("div", { class: "ara" }),
          s.kirli ? h("span", { class: "uyari" }, "unsaved") : null
        ),
        editor
      )
    )
  );
}

async function dosyaListele(s) {
  try {
    await api("/api/files/root", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path: s.kok }) });
    s.liste = await api(`/api/files/list?rel=`);
  } catch (e) {
    s.liste = [];
  }
  yeniden();
}

async function dosyaAc(s, yol) {
  try {
    const v = await api(`/api/files/read?yol=${encodeURIComponent(yol)}`);
    s.icerik = v.icerik || "";
    s.secili = yol;
    s.kirli = false;
  } catch (e) {
    s.icerik = `hata: ${e.message}`;
  }
  yeniden();
}

async function dosyaKaydet(s) {
  if (!s.secili) return;
  const alan = document.querySelector(".dosya-editor textarea");
  const icerik = alan ? alan.value : s.icerik;
  try {
    await api("/api/files/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ yol: s.secili, icerik }) });
    s.kirli = false;
  } catch (e) {
    alert(e.message);
  }
  yeniden();
}

// ---------- Terminal ----------
function terminal(s) {
  s.cikti = s.cikti || "";
  const cikti = h("pre", { class: "term-cikti" }, s.cikti);
  const girdi = h("input", { class: "girdi term-girdi", placeholder: "command...", value: s.girdi || "",
    oninput: (e) => { s.girdi = e.target.value; },
    onkeydown: (e) => { if (e.key === "Enter") termCalistir(s); } });

  return h("div", { class: "term" },
    h("div", { class: "satir" },
      h("h1", { class: "sayfa-baslik" }, "Terminal"),
      h("div", { class: "ara" }),
      h("button", { class: "mini", onclick: () => { s.cikti = ""; yeniden(); } }, "clear")
    ),
    h("div", { class: "kart term-kutu" }, cikti),
    h("div", { class: "satir" }, h("span", { class: "soluk" }, "›"), girdi,
      h("button", { class: "mini", onclick: () => termCalistir(s) }, "run"))
  );
}

async function termCalistir(s) {
  const komut = (s.girdi || "").trim();
  if (!komut) return;
  s.girdi = "";
  s.cikti += `> ${komut}\n`;
  yeniden();
  try {
    const v = await api("/api/term", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cmd: komut }) });
    s.cikti += (v.cikti || "") + "\n";
  } catch (e) {
    s.cikti += `error: ${e.message}\n`;
  }
  yeniden();
}

// ---------- Settings ----------
function ayarlar() {
  const m = durum.meta || { modeller: 0, saglayicilar: 0, anahtarli: 0 };
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, "Settings"),
      h("div", { class: "bolum" }, "Appearance"),
      h("div", { class: "kart" },
        h("div", { class: "satir", style: { gap: "8px" } },
          ...["graphite", "slate", "paper"].map((ad) =>
            h("button", { class: "mini" + ((localStorage.getItem("sakai_tema") || "graphite") === ad ? " secili" : ""),
              onclick: () => { temaUygula(ad); yeniden(); } }, ad)
          )
        )
      ),
      h("div", { class: "bolum" }, "System"),
      h("div", { class: "kart" },
        kv("Models", String(m.modeller)),
        kv("Providers", `${m.anahtarli}/${m.saglayicilar}`),
        kv("Chats", String(durum.threadler.length))
      )
    )
  );
}

function yer(ad) {
  return h("div", { class: "kaydir" },
    h("div", { class: "orta" },
      h("h1", { class: "sayfa-baslik" }, ad),
      h("div", { class: "bos" }, "yakinda")
    )
  );
}

// ---------- veri ----------
async function veriYukle() {
  try {
    const [meta, th] = await Promise.all([api("/api/meta"), api("/api/threads")]);
    durum.meta = meta;
    durum.threadler = th.items || [];
  } catch (e) {
    durum.durum = "error";
  }
}

async function baslat() {
  await veriYukle();
  const tab = SORGU.get("tab");
  if (tab) sekmeAc(tab);
  yeniden();
  if (OTO) {
    const s = durum.sekmeler[0];
    durum.sekmeler[0] = { id: s.id, tur: "chat", mesajlar: [], girdi: OTO, mesgul: false };
    gonder(durum.sekmeler[0]);
  }
}

temaUygula(localStorage.getItem("sakai_tema") || "graphite");
baslat();
