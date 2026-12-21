// duzen.ts - duzenleme modu tuvali: parcalarin serbest konumu, yapisma ve komsuluk.
import type { Komsu } from "./parca";

export type ParcaKind = "logo" | "kontrol" | "saat" | "not" | "sohbet";

export type DuzenParca = { kind: ParcaKind; x: number; y: number };

export type Boyut = { w: number; h: number };

export const IZGARA = 8;
export const KENAR = 16;
export const YAPISMA = 7;

/** Basic components available in edit mode (order = right-click menu order). */
export const KOMPONENTLER: ParcaKind[] = ["logo", "kontrol", "saat", "not", "sohbet"];

/** Header parts keep their natural size; widgets render at their default size. */
export const BASLIK_PARCA: ParcaKind[] = ["logo", "kontrol"];

export const VARSAYILAN_BOYUT: Record<ParcaKind, Boyut> = {
  logo: { w: 112, h: 36 },
  kontrol: { w: 102, h: 36 },
  saat: { w: 220, h: 104 },
  not: { w: 280, h: 200 },
  sohbet: { w: 380, h: 460 },
};

/** Default spots: window controls sits flush against the logo's right edge. */
export const VARSAYILAN_KONUM: Record<ParcaKind, { x: number; y: number }> = {
  logo: { x: KENAR, y: KENAR },
  kontrol: { x: KENAR + 112 - 1, y: KENAR },
  saat: { x: 160, y: 120 },
  not: { x: 420, y: 120 },
  sohbet: { x: 160, y: 260 },
};

const ANAHTAR = "sakai_duzen";

export function varsayilanDuzen(): DuzenParca[] {
  return [
    { kind: "logo", ...VARSAYILAN_KONUM.logo },
    { kind: "kontrol", ...VARSAYILAN_KONUM.kontrol },
  ];
}

export function okuDuzen(): DuzenParca[] {
  try {
    const ham = localStorage.getItem(ANAHTAR);
    if (!ham) return varsayilanDuzen();
    const v = JSON.parse(ham) as unknown;
    if (!Array.isArray(v)) return varsayilanDuzen();
    const liste: DuzenParca[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const p = x as Record<string, unknown>;
      if (typeof p.kind !== "string" || !KOMPONENTLER.includes(p.kind as ParcaKind)) continue;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const kind = p.kind as ParcaKind;
      if (liste.some((q) => q.kind === kind)) continue;
      liste.push({ kind, x: Math.round(p.x as number), y: Math.round(p.y as number) });
    }
    return liste;
  } catch {
    return varsayilanDuzen();
  }
}

export function yazDuzen(parcalar: DuzenParca[]): void {
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(parcalar));
  } catch {
    /* kota */
  }
}

function enYakin(hedef: number, adaylar: number[], esik: number): number | null {
  let sonuc: number | null = null;
  let fark = esik + 1;
  for (const a of adaylar) {
    const d = Math.abs(hedef - a);
    if (d <= esik && d < fark) {
      fark = d;
      sonuc = a;
    }
  }
  return sonuc;
}

/**
 * Snap a dragged part: edge-touch / align with other parts and canvas margins first,
 * otherwise fall back to the 8px grid. Result stays inside the canvas margin.
 */
export function snapKonum(
  ham: { x: number; y: number },
  boyut: Boyut,
  kendisi: ParcaKind,
  digerleri: (DuzenParca & Boyut)[],
  alan: Boyut,
): { x: number; y: number } {
  const dxAday: number[] = [KENAR, alan.w - boyut.w - KENAR];
  const dyAday: number[] = [KENAR, alan.h - boyut.h - KENAR];
  for (const o of digerleri) {
    if (o.kind === kendisi) continue;
    dxAday.push(o.x + o.w - 1, o.x - boyut.w + 1, o.x + Math.round((o.w - boyut.w) / 2));
    dyAday.push(o.y + o.h - 1, o.y - boyut.h + 1, o.y + Math.round((o.h - boyut.h) / 2));
  }
  const sx = enYakin(ham.x, dxAday, YAPISMA);
  const sy = enYakin(ham.y, dyAday, YAPISMA);
  let x = sx ?? Math.round(ham.x / IZGARA) * IZGARA;
  let y = sy ?? Math.round(ham.y / IZGARA) * IZGARA;
  const enBuyukX = Math.max(KENAR, alan.w - boyut.w - KENAR);
  const enBuyukY = Math.max(KENAR, alan.h - boyut.h - KENAR);
  x = Math.max(KENAR, Math.min(enBuyukX, x));
  y = Math.max(KENAR, Math.min(enBuyukY, y));
  return { x, y };
}

/** Which sides of a part touch another part's border (1px shared edge tolerated). */
export function komsuluk(p: DuzenParca & Boyut, hepsi: (DuzenParca & Boyut)[]): Komsu {
  const k: Komsu = {};
  for (const o of hepsi) {
    if (o.kind === p.kind) continue;
    const yKesisim = Math.min(p.y + p.h, o.y + o.h) - Math.max(p.y, o.y);
    const xKesisim = Math.min(p.x + p.w, o.x + o.w) - Math.max(p.x, o.x);
    if (Math.abs(o.x + o.w - 1 - p.x) <= 1 && yKesisim > 1) k.sol = true;
    if (Math.abs(p.x + p.w - 1 - o.x) <= 1 && yKesisim > 1) k.sag = true;
    if (Math.abs(o.y + o.h - 1 - p.y) <= 1 && xKesisim > 1) k.ust = true;
    if (Math.abs(p.y + p.h - 1 - o.y) <= 1 && xKesisim > 1) k.alt = true;
  }
  return k;
}

/** First free spot near the part's default position, clamped to the canvas margin. */
export function bosKonum(
  kind: ParcaKind,
  parcalar: DuzenParca[],
  boyutlar: Record<ParcaKind, Boyut>,
  alan: Boyut,
): { x: number; y: number } {
  const b = boyutlar[kind];
  const bas = VARSAYILAN_KONUM[kind];
  const maxX = Math.max(KENAR, alan.w - b.w - KENAR);
  const maxY = Math.max(KENAR, alan.h - b.h - KENAR);
  const bos = (x: number, y: number) =>
    !parcalar.some((p) => {
      const o = boyutlar[p.kind];
      return x < p.x + o.w + 8 && x + b.w + 8 > p.x && y < p.y + o.h + 8 && y + b.h + 8 > p.y;
    });
  const adim = 24;
  for (let i = 0; i < 200; i++) {
    const x = Math.min(maxX, Math.max(KENAR, bas.x + (i % 10) * adim));
    const y = Math.min(maxY, Math.max(KENAR, bas.y + Math.floor(i / 10) * adim));
    if (bos(x, y)) return { x, y };
  }
  return { x: Math.max(KENAR, Math.min(maxX, bas.x)), y: Math.max(KENAR, Math.min(maxY, bas.y)) };
}
