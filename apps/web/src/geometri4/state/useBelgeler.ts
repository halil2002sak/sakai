// geometri4/state/useBelgeler.ts - coklu belge (sekmeli): SVG-Edit tek canvas --> belgeyi "load/unload" ederiz
import { useCallback, useEffect, useState } from "react";

const LS = "sakai_belgeler";
const BOS_SVG = '<svg width="1024" height="1024" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg"></svg>';

export type Belge = { id: string; ad: string; svg: string };

function yeniId() {
  return `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function bosBelge(ad = "Sayfa 1"): Belge {
  return { id: yeniId(), ad, svg: BOS_SVG };
}

function oku(): { belgeler: Belge[]; aktifId: string } | null {
  try {
    const j = JSON.parse(localStorage.getItem(LS) || "null") as { belgeler?: Belge[]; aktifId?: string } | null;
    if (j && Array.isArray(j.belgeler) && j.belgeler.length) {
      const aktifId = j.belgeler.some((b) => b.id === j.aktifId) ? (j.aktifId as string) : j.belgeler[0]!.id;
      return { belgeler: j.belgeler, aktifId };
    }
  } catch { /* yok */ }
  return null;
}

export function useBelgeler() {
  const [durum, setDurum] = useState<{ belgeler: Belge[]; aktifId: string }>(() => oku() ?? { belgeler: [], aktifId: "" });

  // kalici yaz (debounce)
  useEffect(() => {
    const t = window.setTimeout(() => {
      try { localStorage.setItem(LS, JSON.stringify(durum)); } catch { /* */ }
    }, 250);
    return () => window.clearTimeout(t);
  }, [durum]);

  const belgeEkle = useCallback((svg?: string, ad?: string) => {
    const b: Belge = { id: yeniId(), ad: ad ?? `Sayfa ${durum.belgeler.length + 1}`, svg: svg ?? BOS_SVG };
    setDurum((d) => ({ belgeler: [...d.belgeler, b], aktifId: b.id }));
    return b.id;
  }, [durum.belgeler.length]);

  const belgeKapat = useCallback((id: string) => {
    setDurum((d) => {
      const kalan = d.belgeler.filter((b) => b.id !== id);
      const aktifId = d.aktifId === id ? (kalan[kalan.length - 1]?.id ?? "") : d.aktifId;
      return { belgeler: kalan, aktifId };
    });
  }, []);

  const belgeSec = useCallback((id: string) => {
    setDurum((d) => (d.belgeler.some((b) => b.id === id) ? { ...d, aktifId: id } : d));
  }, []);

  const belgeYaz = useCallback((id: string, svg: string, ad?: string) => {
    setDurum((d) => ({ ...d, belgeler: d.belgeler.map((b) => (b.id === id ? { ...b, svg, ...(ad !== undefined ? { ad } : {}) } : b)) }));
  }, []);

  const belgeAd = useCallback((id: string, ad: string) => {
    setDurum((d) => ({ ...d, belgeler: d.belgeler.map((b) => (b.id === id ? { ...b, ad } : b)) }));
  }, []);

  const aktif = durum.belgeler.find((b) => b.id === durum.aktifId) ?? null;
  return { belgeler: durum.belgeler, aktifId: durum.aktifId, aktif, belgeEkle, belgeKapat, belgeSec, belgeYaz, belgeAd };
}
