// h.js - kucuk DOM yardimcisi (React yerine)
// Kullanim: h("div", { class: "kart", onclick: fn }, "metin", cocuk)
export function h(etiket, ozellikler, ...cocuklar) {
  if (typeof etiket === "function") {
    return etiket({ ...(ozellikler || {}), cocuklar });
  }
  const el = document.createElement(etiket);
  const oz = ozellikler || {};
  for (const [ad, deger] of Object.entries(oz)) {
    if (deger === null || deger === undefined || deger === false) continue;
    if (ad === "class" || ad === "className") {
      el.className = Array.isArray(deger) ? deger.filter(Boolean).join(" ") : deger;
    } else if (ad === "style" && typeof deger === "object") {
      Object.assign(el.style, deger);
    } else if (ad.startsWith("on") && typeof deger === "function") {
      el.addEventListener(ad.slice(2).toLowerCase(), deger);
    } else if (ad === "html") {
      el.innerHTML = deger;
    } else if (ad === "value") {
      el.value = deger;
    } else if (ad === "checked" || ad === "disabled" || ad === "selected") {
      el[ad] = Boolean(deger);
    } else {
      el.setAttribute(ad, deger === true ? "" : String(deger));
    }
  }
  ekle(el, cocuklar);
  return el;
}

function ekle(ust, cocuklar) {
  for (const c of cocuklar) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) {
      ekle(ust, c);
    } else if (c instanceof Node) {
      ust.appendChild(c);
    } else {
      ust.appendChild(document.createTextNode(String(c)));
    }
  }
}

// kok elemani verilen icerikle degistir
export function ciz(kok, icerik) {
  kok.replaceChildren(icerik);
}

// metni guvenli yaz (HTML yok)
export function metin(s) {
  return document.createTextNode(s == null ? "" : String(s));
}
