// geometri4/state/useDefterler.ts - kitaplik/defter: defter = YAPRAKLAR; her yaprak 2 yuz (on + arka)
import { useCallback, useEffect, useState } from "react";

const LS = "sakai_defterler";

/** A4 @ 96dpi — varsayilan sayfa olcusu (dunya birimi = px) */
export const SAYFA_W = 794;
export const SAYFA_H = 1123;

/** defter boyutlari (kağıt oranlari) */
export type Boyut = "A4" | "A5";
export const BOYUTLAR: Record<Boyut, { w: number; h: number; ad: string }> = {
  A4: { w: 794, h: 1123, ad: "A4 · 210×297" },
  A5: { w: 559, h: 794, ad: "A5 · 148×210" },
};

/** desen kutusu (ızgarа) buyuklugu — px adimi */
export type Izgara = "kucuk" | "orta" | "buyuk";
export const IZGARA_ADIM: Record<Izgara, number> = { kucuk: 24, orta: 32, buyuk: 48 };
export const IZGARA_SIRA: Izgara[] = ["kucuk", "orta", "buyuk"];
export const IZGARA_AD: Record<Izgara, string> = { kucuk: "Küçük", orta: "Orta", buyuk: "Büyük" };

/**
 * Sayfa px olcusu: kağıt oranini koruyarak izgara adiminin TAM KATINA yuvarlanir.
 * Böylece kutular sıfıra sıfır dağılır (kenarda kesirli kutu kalmaz).
 */
export function sayfaOlcusu(boyut: Boyut = "A4", izgara: Izgara = "orta"): { w: number; h: number } {
  const st = IZGARA_ADIM[izgara] ?? 32;
  const oran = BOYUTLAR[boyut] ?? BOYUTLAR.A4;
  const h = Math.max(st, Math.round(oran.h / st) * st);
  const w = Math.max(st, Math.round((oran.w / oran.h) * h / st) * st);
  return { w, h };
}

export type Kagit = "bos" | "noktali" | "kareli" | "cizgili" | "axonometrik";

export const KAGIT_SIRA: Kagit[] = ["noktali", "kareli", "cizgili", "axonometrik", "bos"];
export const KAGIT_AD: Record<Kagit, string> = { noktali: "Noktalı", kareli: "Kareli", cizgili: "Çizgili", axonometrik: "Aksonometrik", bos: "Boş" };

/** bir defterde en az yaprak sayisi */
export const MIN_YAPRAK = 1;

export type Sayfa = {
  id: string;
  /** Paper.js JSON (bos sayfa: "") */
  veri: string;
  /** pasif yuz onizlemesi (data:image/png) */
  onizleme: string;
  /** kagit turu — yoksa defter deseni kullanilir */
  kagit?: Kagit;
};

/** bir yaprak = on yuz + arka yuz (ikisi ayri icerik) */
export type Yaprak = { id: string; on: Sayfa; arka: Sayfa };

export type Defter = {
  id: string;
  ad: string;
  /** kapakta kucuk alt yazi (serbest) */
  altYazi?: string;
  renk: string;
  /** defter boyutu (default A4) — olustururken secilir */
  boyut?: Boyut;
  /** yaprak deseni (default noktali) — olustururken secilir */
  desen?: Kagit;
  /** desen kutusu boyu (default orta = 32px) — olustururken secilir */
  izgara?: Izgara;
  yapraklar: Yaprak[];
};

const RENKLER = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#e0457b", "#1b1b19"];

function yeniId(onek: string) {
  return `${onek}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function bosSayfa(kagit: Kagit = "noktali"): Sayfa {
  return { id: yeniId("s"), veri: "", onizleme: "", kagit };
}

/** bir yaprak = 2 yuz (bos) */
export function bosYaprak(kagit: Kagit = "noktali"): Yaprak {
  return { id: yeniId("y"), on: bosSayfa(kagit), arka: bosSayfa(kagit) };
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
  const o = d as { id?: string; ad?: string; renk?: string; sayfalar?: Sayfa[]; yapraklar?: Yaprak[]; boyut?: Boyut; desen?: Kagit; altYazi?: string };
  if (!o.id || !o.ad) return null;
  if (Array.isArray(o.yapraklar)) {
    const de = o as Defter;
    // min yaprak kuralini gecerli kil
    while (de.yapraklar.length < MIN_YAPRAK) de.yapraklar.push(bosYaprak(de.desen ?? "noktali"));
    return de;
  }
  const sayfalar = Array.isArray(o.sayfalar) ? o.sayfalar : [];
  const yapraklar: Yaprak[] = [];
  for (let i = 0; i < sayfalar.length; i += 2) {
    yapraklar.push({ id: yeniId("y"), on: sayfalar[i] ?? bosSayfa(), arka: sayfalar[i + 1] ?? bosSayfa() });
  }
  while (yapraklar.length < MIN_YAPRAK) yapraklar.push(bosYaprak(o.desen ?? "noktali"));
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

  // kalici yaz (debounce) - kapanirken bekleyen degisikligi de yaz
  useEffect(() => {
    const yaz = () => {
      try { localStorage.setItem(LS, JSON.stringify(defterler)); } catch { /* */ }
    };
    const t = window.setTimeout(yaz, 250);
    return () => {
      window.clearTimeout(t);
      yaz();
    };
  }, [defterler]);

  /** yeni defter: boyut + desen + yaprak sayisi (min 3) — sonradan degismez */
  const defterEkle = useCallback((secenek?: { ad?: string; aciklama?: string; renk?: string; boyut?: Boyut; desen?: Kagit; izgara?: Izgara; yaprakSayisi?: number }) => {
    const desen: Kagit = secenek?.desen ?? "noktali";
    const sayi = Math.max(MIN_YAPRAK, Math.min(40, Math.round(secenek?.yaprakSayisi ?? MIN_YAPRAK)));
    const yapraklar: Yaprak[] = [];
    for (let i = 0; i < sayi; i++) yapraklar.push(bosYaprak(desen));
    const d: Defter = {
      id: yeniId("d"),
      ad: secenek?.ad?.trim() || `Defter ${defterler.length + 1}`,
      altYazi: secenek?.aciklama?.trim() || undefined,
      renk: secenek?.renk || RENKLER[defterler.length % RENKLER.length]!,
      boyut: secenek?.boyut ?? "A4",
      desen,
      izgara: secenek?.izgara ?? "orta",
      yapraklar,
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
    const d0 = defterler.find((d) => d.id === defterId);
    const y = bosYaprak(d0?.desen ?? "noktali");
    setDefterler((ds) => ds.map((d) => (d.id === defterId ? { ...d, yapraklar: [...d.yapraklar, y] } : d)));
    return y.on.id;
  }, [defterler]);

  /** yapraga (iki yuzu birden) sil */
  const yaprakSil = useCallback((defterId: string, yaprakId: string) => {
    setDefterler((ds) => ds.map((d) => {
      if (d.id !== defterId) return d;
      return { ...d, yapraklar: d.yapraklar.filter((y) => y.id !== yaprakId) };
    }));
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
          return { ...y, [yuz]: { ...bosSayfa(y[yuz].kagit ?? d.desen ?? "noktali"), id: y[yuz].id, kagit: y[yuz].kagit } };
        }),
      };
    }));
  }, []);

  return { defterler, defterEkle, defterAd, defterRenk, defterAltYazi, defterSil, yaprakEkle, yaprakSil, yuzYaz, yuzTemizle, yuzKagit };
}
