// markdown.js - kucuk ve guvenli markdown -> DOM
import { h } from "./h.js";

// satir ici: **kalin**, *egik*, `kod`, [ad](url)
function satirIci(metin) {
  const parcalar = [];
  let kalan = metin;
  const kural = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/;
  while (kalan.length) {
    const m = kalan.match(kural);
    if (!m) { parcalar.push(document.createTextNode(kalan)); break; }
    if (m.index > 0) parcalar.push(document.createTextNode(kalan.slice(0, m.index)));
    const p = m[0];
    if (p.startsWith("**")) parcalar.push(h("strong", null, p.slice(2, -2)));
    else if (p.startsWith("`")) parcalar.push(h("code", { class: "satir-kod" }, p.slice(1, -1)));
    else if (p.startsWith("*")) parcalar.push(h("em", null, p.slice(1, -1)));
    else {
      const mm = p.match(/\[([^\]]+)\]\(([^)]+)\)/);
      parcalar.push(h("a", { href: mm[2], target: "_blank", rel: "noreferrer" }, mm[1]));
    }
    kalan = kalan.slice(m.index + p.length);
  }
  return parcalar;
}

export function markdown(metin) {
  const kok = document.createDocumentFragment();
  const satirlar = String(metin || "").split("\n");
  let i = 0;
  while (i < satirlar.length) {
    const s = satirlar[i];
    // kod bloku
    if (s.trimStart().startsWith("```")) {
      const dil = s.trim().slice(3).trim();
      const kod = [];
      i++;
      while (i < satirlar.length && !satirlar[i].trimStart().startsWith("```")) {
        kod.push(satirlar[i]);
        i++;
      }
      i++;
      const govde = kod.join("\n");
      const blok = h("pre", { class: "kod" }, h("code", null, govde));
      const kopyala = h("button", { class: "kod-kopyala", title: "Copy", onclick: () => navigator.clipboard.writeText(govde) }, "copy");
      const sar = h("div", { class: "kod-sar" + (dil ? " dilli" : "") }, dil ? h("div", { class: "kod-dil" }, dil) : null, blok, kopyala);
      kok.appendChild(sar);
      continue;
    }
    // baslik
    const bas = s.match(/^(#{1,6})\s+(.*)$/);
    if (bas) {
      const seviye = Math.min(6, bas[1].length);
      kok.appendChild(h(`h${seviye}`, { class: "md-baslik" }, ...satirIci(bas[2])));
      i++;
      continue;
    }
    // liste
    if (/^\s*([-*•]|\d+\.)\s+/.test(s)) {
      const ul = h("ul", { class: "md-liste" });
      while (i < satirlar.length && /^\s*([-*•]|\d+\.)\s+/.test(satirlar[i])) {
        const icerik = satirlar[i].replace(/^\s*([-*•]|\d+\.)\s+/, "");
        ul.appendChild(h("li", null, ...satirIci(icerik)));
        i++;
      }
      kok.appendChild(ul);
      continue;
    }
    // bos satir
    if (!s.trim()) { i++; continue; }
    // paragraf (ardisik satirlar)
    const parca = [];
    while (i < satirlar.length && satirlar[i].trim() && !satirlar[i].trimStart().startsWith("```") && !/^(#{1,6})\s/.test(satirlar[i]) && !/^\s*([-*•]|\d+\.)\s+/.test(satirlar[i])) {
      parca.push(satirlar[i]);
      i++;
    }
    kok.appendChild(h("p", { class: "md-p" }, ...satirIci(parca.join(" "))));
  }
  return kok;
}
