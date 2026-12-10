// app.js - arayuz. Sadece gateway ile konusur.

const el = {
  durum: document.getElementById("durum"),
  model: document.getElementById("model"),
  yeni: document.getElementById("yeni"),
  mesajlar: document.getElementById("mesajlar"),
  form: document.getElementById("form"),
  girdi: document.getElementById("girdi"),
  gonder: document.getElementById("gonder"),
  olaylar: document.getElementById("olaylar"),
  temizle: document.getElementById("temizle"),
  bilgi: document.getElementById("bilgi"),
  modelListe: document.getElementById("modelListe"),
  saglayiciListe: document.getElementById("saglayiciListe"),
  digerListe: document.getElementById("digerListe"),
  mSayi: document.getElementById("mSayi"),
  pSayi: document.getElementById("pSayi"),
  ayar: document.getElementById("ayar"),
  ayarAc: document.getElementById("ayarAc"),
  adres: document.getElementById("adres"),
  kaydet: document.getElementById("kaydet"),
};

let GATEWAY = localStorage.getItem("sakai_url") || "http://127.0.0.1:8520";
let oturum = localStorage.getItem("sakai_session") || crypto.randomUUID();
localStorage.setItem("sakai_session", oturum);

let gecmis = [];
try {
  gecmis = JSON.parse(localStorage.getItem("sakai_history") || "[]");
  if (!Array.isArray(gecmis)) gecmis = [];
} catch {
  gecmis = [];
}

let mesgul = false;

// --- yardimcilar ---

function kaydetGecmis() {
  localStorage.setItem("sakai_history", JSON.stringify(gecmis.slice(-60)));
}

function olay(yazi) {
  const d = document.createElement("div");
  d.className = "olay";
  d.textContent = `${new Date().toLocaleTimeString()} ${yazi}`;
  el.olaylar.prepend(d);
  while (el.olaylar.childElementCount > 120) el.olaylar.lastElementChild.remove();
}

function durum(yazi, sinif) {
  el.durum.textContent = yazi;
  el.durum.className = `durum ${sinif}`;
}

function bosGoster() {
  el.mesajlar.innerHTML =
    '<div class="bos"><div class="buyuk">sakai</div>bir şey yaz, gerisini bırak</div>';
}

function balon(rol, metin) {
  const b = el.mesajlar.querySelector(".bos");
  if (b) b.remove();

  const d = document.createElement("div");
  d.className = `msg ${rol}`;
  const kim = document.createElement("span");
  kim.className = "kim";
  kim.textContent = rol === "kullanici" ? "sen" : "sakai";
  const govde = document.createElement("span");
  govde.textContent = metin;

  d.append(kim, govde);
  el.mesajlar.appendChild(d);
  el.mesajlar.scrollTop = el.mesajlar.scrollHeight;
  return govde;
}

// --- gecmis ---

function gecmisiCiz() {
  el.mesajlar.innerHTML = "";
  if (!gecmis.length) {
    bosGoster();
    return;
  }
  for (const m of gecmis) {
    const metin = (m.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
    if (!metin) continue;
    balon(m.role === "user" ? "kullanici" : "asistan", metin);
  }
}

// --- havuzlar ---

async function havuzlar() {
  try {
    const m = await fetch(`${GATEWAY}/sakai/v1/pools/models`).then((r) => r.json());
    const p = await fetch(`${GATEWAY}/sakai/v1/pools/providers`).then((r) => r.json());

    el.mSayi.textContent = m.count ?? 0;
    el.pSayi.textContent = p.count ?? 0;

    const secili = el.model.value || localStorage.getItem("sakai_target") || "auto";

    el.model.innerHTML = '<option value="auto">auto</option>';
    el.modelListe.innerHTML = "";

    for (const x of m.items || []) {
      const o = document.createElement("option");
      o.value = x.ref;
      o.textContent = x.ref;
      el.model.appendChild(o);

      const s = document.createElement("div");
      s.className = "satir";
      s.title = (x.caps || []).join(", ");
      s.textContent = x.ref.replace(/^[^/]+\//, "");
      const et = document.createElement("span");
      et.className = "etiket";
      et.textContent = (x.tags || []).slice(0, 2).join(" ");
      s.appendChild(et);
      s.addEventListener("click", () => {
        el.model.value = x.ref;
        localStorage.setItem("sakai_target", x.ref);
        isaretle();
      });
      el.modelListe.appendChild(s);
    }

    el.saglayiciListe.innerHTML = "";
    for (const x of p.items || []) {
      const s = document.createElement("div");
      s.className = "satir";
      s.textContent = `${x.id} · ${x.adapter}`;
      el.saglayiciListe.appendChild(s);
    }

    el.digerListe.innerHTML = "";
    for (const tur of ["tools", "workflows", "agents", "swarms"]) {
      const h = await fetch(`${GATEWAY}/sakai/v1/pools/${tur}`).then((r) => r.json());
      const s = document.createElement("div");
      s.className = "satir";
      s.textContent = `${tur}: ${h.count ?? 0}`;
      el.digerListe.appendChild(s);
    }

    el.model.value = secili;
    isaretle();
    olay(`havuz: ${m.count ?? 0} model, ${p.count ?? 0} saglayici`);
  } catch (e) {
    el.bilgi.textContent = `havuz alinamadi\n${e.message}`;
    olay(`havuz hatasi: ${e.message}`);
  }
}

function isaretle() {
  const hedef = el.model.value;
  for (const s of el.modelListe.children) {
    s.classList.toggle("secili", hedef !== "auto" && s.textContent.startsWith(hedef.split("/")[1] || ""));
  }
  localStorage.setItem("sakai_target", hedef);
}

// --- saglik ---

async function saglik() {
  try {
    const r = await fetch(`${GATEWAY}/health`, { signal: AbortSignal.timeout(2500) });
    if (!r.ok) throw new Error("kotu");
    durum("acik", "acik");
  } catch {
    durum("kapali", "kapali");
  }
}

// --- gonderim ---

async function gonder(metin) {
  if (!metin.trim() || mesgul) return;

  mesgul = true;
  el.gonder.disabled = true;

  el.mesajlar.querySelector(".bos")?.remove();
  balon("kullanici", metin);
  gecmis.push({ role: "user", content: [{ type: "text", text: metin }] });
  kaydetGecmis();

  const hedef = el.model.value || "auto";
  const govde = balon("asistan", "");

  try {
    const r = await fetch(`${GATEWAY}/sakai/v1/calls`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        version: "v1",
        target: hedef,
        session: oturum,
        stream: true,
        messages: gecmis,
      }),
    });

    if (!r.ok || !r.body) {
      const h = await r.json().catch(() => ({}));
      throw new Error(h.message || `HTTP ${r.status}`);
    }

    const okuyucu = r.body.getReader();
    const cozucu = new TextDecoder();
    let tampon = "";
    let toplam = "";
    let modelAd = "";

    while (true) {
      const { done, value } = await okuyucu.read();
      if (done) break;
      tampon += cozucu.decode(value, { stream: true });

      const parcalar = tampon.split("\n\n");
      tampon = parcalar.pop() || "";

      for (const p of parcalar) {
        const satir = p.split("\n").find((s) => s.startsWith("data:"));
        if (!satir) continue;

        let j;
        try {
          j = JSON.parse(satir.slice(5).trim());
        } catch {
          continue;
        }

        if (j.type === "start") {
          modelAd = `${j.provider}/${j.native}`;
          el.bilgi.textContent = [
            `gateway: ${GATEWAY}`,
            `hedef: ${hedef}`,
            `model: ${modelAd}`,
            `oturum: ${oturum.slice(0, 8)}`,
          ].join("\n");
          olay(`basladi: ${modelAd}`);
        } else if (j.type === "text") {
          toplam += j.text;
          govde.textContent = toplam;
          el.mesajlar.scrollTop = el.mesajlar.scrollHeight;
        } else if (j.type === "tool") {
          olay(`arac ${j.phase}: ${j.name ?? j.index}`);
        } else if (j.type === "done") {
          olay(`bitti: ${j.finish} | ${j.usage.input}->${j.usage.output}`);
        } else if (j.type === "error") {
          throw new Error(j.error?.message || "akis hatasi");
        }
      }
    }

    gecmis.push({ role: "assistant", content: [{ type: "text", text: toplam }] });
    kaydetGecmis();
    if (!toplam) govde.textContent = "(bos cevap)";
  } catch (e) {
    govde.parentElement?.classList.add("hata");
    govde.textContent = `hata: ${e.message}`;
    olay(`hata: ${e.message}`);
  } finally {
    mesgul = false;
    el.gonder.disabled = false;
    el.girdi.focus();
  }
}

// --- olaylar ---

el.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const metin = el.girdi.value;
  el.girdi.value = "";
  gonder(metin);
});

el.girdi.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    el.form.requestSubmit();
  }
});

el.model.addEventListener("change", isaretle);

el.yeni.addEventListener("click", () => {
  gecmis = [];
  oturum = crypto.randomUUID();
  localStorage.setItem("sakai_session", oturum);
  kaydetGecmis();
  gecmisiCiz();
  olay("yeni sohbet");
});

el.temizle.addEventListener("click", () => {
  el.olaylar.innerHTML = "";
});

el.ayarAc.addEventListener("click", () => {
  el.adres.value = GATEWAY;
  el.ayar.showModal();
});

el.kaydet.addEventListener("click", () => {
  const v = el.adres.value.trim();
  if (v) {
    GATEWAY = v.replace(/\/+$/, "");
    localStorage.setItem("sakai_url", GATEWAY);
  }
  location.reload();
});

// --- baslat ---

gecmisiCiz();
saglik();
havuzlar();
setInterval(saglik, 5000);
