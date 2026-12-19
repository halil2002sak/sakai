// geometri4/state/useDefterler.ts - kitaplik/defter: defter = YAPRAKLAR; her yaprak 2 yuz (on + arka), A4 (px)
import { useCallback, useEffect, useState } from "react";

const LS = "sakai_defterler";

/** A4 @ 96dpi — yuz olcusu (dunya birimi = px) */
export const SAYFA_W = 794;
export const SAYFA_H = 1123;

export type Kagit = "bos" | "noktali" | "kareli" | "cizgili" | "axonometrik";

export type Sayfa = {
  id: string;
  /** Paper.js JSON (bos sayfa: "") */
  veri: string;
  /** pasif yuz onizlemesi (data:image/png) */
  onizleme: string;
  /** kagit turu (izgara gorunumu) — varsayilan noktali */
  kagit?: Kagit;
};

/** bir yaprak = on yuz + arka yuz (ikisi ayri icerik) */
export type Yaprak = { id: string; on: Sayfa; arka: Sayfa };

export type Defter = {
  id: string;
  ad: string;
  renk: string;
  /** kapakta yazı alanları (başlık = ad, alt yazı serbest) */
  altYazi?: string;
  yapraklar: Yaprak[];
};

const RENKLER = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#e0457b", "#1b1b19"];

function yeniId(onek: string) {
  return `${onek}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function bosSayfa(): Sayfa {
  return { id: yeniId("s"), veri: "", onizleme: "", kagit: "noktali" };
}

/** yuzun kagit turunu degistir */

/** bir yaprak = 2 yuz (bos) */
export function bosYaprak(): Yaprak {
  return { id: yeniId("y"), on: bosSayfa(), arka: bosSayfa() };
}

/** defterin tum yuzleri soldan saga (yaprak on, yaprak arka, ...) */
export function yuzler(defter: Defter): Sayfa[] {
  const out: Sayfa[] = [];
  for (const y of defter.yapraklar) { out.push(y.on, y.arka); }
  return out;
}

/** eski sayfa-listesi bicimini yapraklara cevir (uyumluluk) */
function eskiDonustur(d: unknown): Defter | null {
  if (!d || typeof d !== "object") return null;
  const o = d as { id?: string; ad?: string; renk?: string; sayfalar?: Sayfa[]; yapraklar?: Yaprak[] };
  if (!o.id || !o.ad) return null;
  if (Array.isArray(o.yapraklar)) return o as Defter;
  const sayfalar = Array.isArray(o.sayfalar) ? o.sayfalar : [];
  const yapraklar: Yaprak[] = [];
  for (let i = 0; i < sayfalar.length; i += 2) {
    yapraklar.push({
      id: yeniId("y"),
      on: sayfalar[i] ?? bosSayfa(),
      arka: sayfalar[i + 1] ?? bosSayfa(),
    });
  }
  if (!yapraklar.length) yapraklar.push(bosYaprak());
  return { id: o.id, ad: o.ad, renk: o.renk ?? RENKLER[0]!, yapraklar };
}

function oku(): Defter[] | null {
  try {
    const j = JSON.parse(localStorage.getItem(LS) || "null") as unknown;
    if (Array.isArray(j) && j.length) {
      const out: Defter[] = [];
      for (const d of j) { const c = eskiDonustur(d); if (c) out.push(c); }
      if (out.length) return out;
    }
  } catch { /* yok */ }
  return null;
}

export function useDefterler() {
  const [defterler, setDefterler] = useState<Defter[]>(() => oku() ?? []);

  // kalici yaz (debounce)
  useEffect(() => {
    const t = window.setTimeout(() => {
      try { localStorage.setItem(LS, JSON.stringify(defterler)); } catch { /* */ }
    }, 250);
    return () => window.clearTimeout(t);
  }, [defterler]);

  /** yeni defter: 1 yaprak (on + arka yuz) */
  const defterEkle = useCallback((ad?: string) => {
    const d: Defter = {
      id: yeniId("d"),
      ad: ad?.trim() || `Defter ${defterler.length + 1}`,
      renk: RENKLER[defterler.length % RENKLER.length]!,
      yapraklar: [bosYaprak()],
    };
    setDefterler((ds) => [...ds, d]);
    return d.id;
  }, [defterler.length]);

  const defterAd = useCallback((id: string, ad: string) => {
    setDefterler((ds) => ds.map((d) => (d.id === id ? { ...d, ad } : d)));
  }, []);

  const defterRenk = useCallback((id: string, renk: string) => {
    setDefterler((ds) => ds.map((d) => (d.id === id ? { ...d, renk } : d)));
  }, []);

  const defterAltYazi = useCallback((id: string, altYazi: string) => {
    setDefterler((ds) => ds.map((d) => (d.id === id ? { ...d, altYazi } : d)));
  }, []);

  const defterSil = useCallback((id: string) => {
    setDefterler((ds) => ds.filter((d) => d.id !== id));
  }, []);

  /** yeni yaprak (2 yuz) ekler; yeni yaprağin on yuz id'sini doner */
  const yaprakEkle = useCallback((defterId: string) => {
    const y = bosYaprak();
    setDefterler((ds) => ds.map((d) => (d.id === defterId ? { ...d, yapraklar: [...d.yapraklar, y] } : d)));
    return y.on.id;
  }, []);

  /** yaprağı (iki yuzu birden) sil */
  const yaprakSil = useCallback((defterId: string, yaprakId: string) => {
    setDefterler((ds) => ds.map((d) => (d.id === defterId ? { ...d, yapraklar: d.yapraklar.filter((y) => y.id !== yaprakId) } : d)));
  }, []);

  /** yuz icerigi (+ onizleme) yaz — yaprakId + on/arka */
  const yuzYaz = useCallback((defterId: string, yaprakId: string, yuz: "on" | "arka", veri: string, onizleme?: string) => {
    setDefterler((ds) => ds.map((d) => {
      if (d.id !== defterId) return d;
      return {
        ...d,
        yapraklar: d.yapraklar.map((y) => {
          if (y.id !== yaprakId) return y;
          const s = y[yuz];
          return { ...y, [yuz]: { ...s, veri, ...(onizleme !== undefined ? { onizleme } : {}) } };
        }),
      };
    }));
  }, []);

  /** yuzun kagit turunu degistir */
  const yuzKagit = useCallback((defterId: string, yaprakId: string, yuz: "on" | "arka", kagit: Kagit) => {
    setDefterler((ds) => ds.map((d) => {
      if (d.id !== defterId) return d;
      return {
        ...d,
        yapraklar: d.yapraklar.map((y) => (y.id !== yaprakId ? y : { ...y, [yuz]: { ...y[yuz], kagit } })),
      };
    }));
  }, []);

  /** yuz icerigini temizle (yaprak kalir; diger yuz etkilenmez, kagit korunur) */
  const yuzTemizle = useCallback((defterId: string, yaprakId: string, yuz: "on" | "arka") => {
    setDefterler((ds) => ds.map((d) => {
      if (d.id !== defterId) return d;
      return {
        ...d,
        yapraklar: d.yapraklar.map((y) => {
          if (y.id !== yaprakId) return y;
          return { ...y, [yuz]: { ...bosSayfa(), id: y[yuz].id, kagit: y[yuz].kagit } };
        }),
      };
    }));
  }, []);

  return { defterler, defterEkle, defterAd, defterRenk, defterAltYazi, defterSil, yaprakEkle, yaprakSil, yuzYaz, yuzTemizle, yuzKagit };
}
