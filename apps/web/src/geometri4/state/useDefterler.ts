// geometri4/state/useDefterler.ts - kitaplık/defter/sayfa: her yaprak 2 yuz (on/arka) = 2 sayfa, A4 (px)
import { useCallback, useEffect, useState } from "react";

const LS = "sakai_defterler";

/** A4 @ 96dpi — sayfa olcusu (dunya birimi = px) */
export const SAYFA_W = 794;
export const SAYFA_H = 1123;

export type Sayfa = {
  id: string;
  /** Paper.js JSON (bos sayfa: "") */
  veri: string;
  /** pasif sayfa onizlemesi (data:image/png) */
  onizleme: string;
};

export type Defter = { id: string; ad: string; renk: string; sayfalar: Sayfa[] };

const RENKLER = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf"];

function yeniId(onek: string) {
  return `${onek}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function bosSayfa(): Sayfa {
  return { id: yeniId("s"), veri: "", onizleme: "" };
}

/** bir yaprak = 2 yuz = 2 sayfa (cift) */
export function bosYaprak(): Sayfa[] {
  return [bosSayfa(), bosSayfa()];
}

function oku(): Defter[] | null {
  try {
    const j = JSON.parse(localStorage.getItem(LS) || "null") as unknown;
    if (Array.isArray(j) && j.length) return j as Defter[];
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

  /** yeni defter: 1 yaprak = 2 yuz (bos) */
  const defterEkle = useCallback((ad?: string) => {
    const d: Defter = {
      id: yeniId("d"),
      ad: ad?.trim() || `Defter ${defterler.length + 1}`,
      renk: RENKLER[defterler.length % RENKLER.length]!,
      sayfalar: bosYaprak(),
    };
    setDefterler((ds) => [...ds, d]);
    return d.id;
  }, [defterler.length]);

  const defterAd = useCallback((id: string, ad: string) => {
    setDefterler((ds) => ds.map((d) => (d.id === id ? { ...d, ad } : d)));
  }, []);

  const defterSil = useCallback((id: string) => {
    setDefterler((ds) => ds.filter((d) => d.id !== id));
  }, []);

  /** yeni yaprak = 2 yuz (2 sayfa) ekler, ilk yeni sayfanin id'sini doner */
  const sayfaEkle = useCallback((defterId: string) => {
    const yp = bosYaprak();
    setDefterler((ds) => ds.map((d) => (d.id === defterId ? { ...d, sayfalar: [...d.sayfalar, ...yp] } : d)));
    return yp[0]!.id;
  }, []);

  /** tek sayfa sil (yuz) */
  const sayfaSil = useCallback((defterId: string, sayfaId: string) => {
    setDefterler((ds) => ds.map((d) => (d.id === defterId ? { ...d, sayfalar: d.sayfalar.filter((s) => s.id !== sayfaId) } : d)));
  }, []);

  /** sayfa icerigi (+ onizleme) yaz */
  const sayfaYaz = useCallback((defterId: string, sayfaId: string, veri: string, onizleme?: string) => {
    setDefterler((ds) => ds.map((d) => {
      if (d.id !== defterId) return d;
      return {
        ...d,
        sayfalar: d.sayfalar.map((s) => (s.id !== sayfaId ? s : { ...s, veri, ...(onizleme !== undefined ? { onizleme } : {}) })),
      };
    }));
  }, []);

  return { defterler, defterEkle, defterAd, defterSil, sayfaEkle, sayfaSil, sayfaYaz };
}
