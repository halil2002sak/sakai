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
    s.mesajlar.push({ rol: "assistant", metin: v.metin || "" });
    durum.durum = "ready";
  } catch (e) {
    s.mesajlar.push({ rol: "assistant", metin: `hata: ${e.message}` });
    durum.durum = "error";
  }
  s.mesgul = false;
  await veriYukle();
  yeniden();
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
  yeniden();
  if (OTO) {
    const s = durum.sekmeler[0];
    durum.sekmeler[0] = { id: s.id, tur: "chat", mesajlar: [], girdi: OTO, mesgul: false };
    gonder(durum.sekmeler[0]);
  }
}

baslat();
