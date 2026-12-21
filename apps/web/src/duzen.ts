// duzen.ts - duzenleme modu tuvali: parcalarin serbest konumu/boyutu, yapisma ve komsuluk.
import type { Komsu } from "./parca";

export type ParcaKind =
  | "logo"
  | "kontrol"
  | "alan"
  | "satir"
  | "sutun"
  | "bosluk"
  | "saat"
  | "not"
  | "sohbet";

export type DuzenParca = { kind: ParcaKind; x: number; y: number; w?: number; h?: number };

export type Boyut = { w: number; h: number };

export type Yon = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export type Oran = { ad: string; deger: number };

/** Fixed aspect ratios every resized component snaps to. */
export const STANDART_ORANLAR: Oran[] = [
  { ad: "1:1", deger: 1 / 1 },
  { ad: "2:1", deger: 2 / 1 },
  { ad: "1:2", deger: 1 / 2 },
  { ad: "3:1", deger: 3 / 1 },
  { ad: "1:3", deger: 1 / 3 },
  { ad: "4:1", deger: 4 / 1 },
  { ad: "1:4", deger: 1 / 4 },
  { ad: "3:2", deger: 3 / 2 },
  { ad: "2:3", deger: 2 / 3 },
  { ad: "4:3", deger: 4 / 3 },
  { ad: "3:4", deger: 3 / 4 },
  { ad: "16:9", deger: 16 / 9 },
  { ad: "9:16", deger: 9 / 16 },
];

/** Nearest standard ratio (scale-invariant comparison). */
export function oranSec(w: number, h: number): Oran {
  const ham = Math.log(Math.max(0.0001, w) / Math.max(0.0001, h));
  let sonuc = STANDART_ORANLAR[0]!;
  let fark = Infinity;
  for (const o of STANDART_ORANLAR) {
    const d = Math.abs(ham - Math.log(o.deger));
    if (d < fark) {
      fark = d;
      sonuc = o;
    }
  }
  return sonuc;
}

export const IZGARA = 8;
export const KENAR = 16;
export const YAPISMA = 7;

/** Layout primitives: empty placement areas that shape the interface. */
export const YERLESIM_PARCA: ParcaKind[] = ["alan", "satir", "sutun", "bosluk"];

/** Content widgets and window chrome parts. */
export const ICERIK_PARCA: ParcaKind[] = ["logo", "kontrol", "saat", "not", "sohbet"];

/** Every component available in edit mode (order = right-click menu order). */
export const KOMPONENTLER: ParcaKind[] = [...YERLESIM_PARCA, ...ICERIK_PARCA];

/** Header parts keep a natural minimum size; widgets render at their default size. */
export const BASLIK_PARCA: ParcaKind[] = ["logo", "kontrol"];

/** Empty layout areas are drawn with dashed borders. */
export const YERLESIM_KUMESI: ParcaKind[] = YERLESIM_PARCA;

export const VARSAYILAN_BOYUT: Record<ParcaKind, Boyut> = {
  logo: { w: 112, h: 36 },
  kontrol: { w: 102, h: 36 },
  // Layout and content widgets default to fixed standard ratios (3:2, 3:1, 1:2, ...).
  alan: { w: 240, h: 160 },
  satir: { w: 360, h: 120 },
  sutun: { w: 120, h: 240 },
  bosluk: { w: 120, h: 40 },
  saat: { w: 224, h: 112 },
  not: { w: 256, h: 192 },
  sohbet: { w: 360, h: 480 },
};

export const MIN_BOYUT: Record<ParcaKind, Boyut> = {
  logo: { w: 112, h: 36 },
  kontrol: { w: 102, h: 36 },
  alan: { w: 80, h: 60 },
  satir: { w: 120, h: 40 },
  sutun: { w: 60, h: 120 },
  bosluk: { w: 32, h: 32 },
  saat: { w: 140, h: 80 },
  not: { w: 160, h: 120 },
  sohbet: { w: 280, h: 260 },
};

/** Default spots: window controls sits flush against the logo's right edge. */
export const VARSAYILAN_KONUM: Record<ParcaKind, { x: number; y: number }> = {
  logo: { x: KENAR, y: KENAR },
  kontrol: { x: KENAR + 112 - 1, y: KENAR },
  alan: { x: 160, y: 360 },
  satir: { x: 160, y: 120 },
  sutun: { x: 544, y: 120 },
  bosluk: { x: 160, y: 240 },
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
      const parca: DuzenParca = { kind, x: Math.round(p.x as number), y: Math.round(p.y as number) };
      if (Number.isFinite(p.w) && Number.isFinite(p.h)) {
        parca.w = Math.max(MIN_BOYUT[kind].w, Math.round(p.w as number));
        parca.h = Math.max(MIN_BOYUT[kind].h, Math.round(p.h as number));
      }
      liste.push(parca);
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

function izgaraya(deger: number): number {
  return Math.round(deger / IZGARA + 1e-9) * IZGARA;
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
  let x = sx ?? izgaraya(ham.x);
  let y = sy ?? izgaraya(ham.y);
  const enBuyukX = Math.max(KENAR, alan.w - boyut.w - KENAR);
  const enBuyukY = Math.max(KENAR, alan.h - boyut.h - KENAR);
  x = Math.max(KENAR, Math.min(enBuyukX, x));
  y = Math.max(KENAR, Math.min(enBuyukY, y));
  return { x, y };
}

/**
 * Resize a part while keeping its own aspect ratio fixed (clock stays 2:1, area 3:2...).
 * The dragged edge snaps to other parts / canvas margins first, then to the 8px grid;
 * the opposite edge stays anchored. Dimensions are derived from the fixed ratio.
 */
export function boyutla(
  p: { x: number; y: number; w: number; h: number },
  yon: Yon,
  dx: number,
  dy: number,
  kendisi: ParcaKind,
  digerleri: (DuzenParca & Boyut)[],
  alan: Boyut,
): { x: number; y: number; w: number; h: number; oran: string } {
  const left0 = p.x;
  const top0 = p.y;
  const right0 = p.x + p.w;
  const bottom0 = p.y + p.h;
  const min = MIN_BOYUT[kendisi];
  const r = p.w / p.h;
  const oran = oranSec(p.w, p.h).ad;
  const yatayKenar = yon.includes("e") || yon.includes("w");
  const dikeyKenar = yon.includes("n") || yon.includes("s");
  const kose = yatayKenar && dikeyKenar;

  const sagAday = [alan.w - KENAR];
  const solAday = [KENAR];
  const altAday = [alan.h - KENAR];
  const ustAday = [KENAR];
  for (const o of digerleri) {
    if (o.kind === kendisi) continue;
    solAday.push(o.x, o.x + o.w - 1);
    sagAday.push(o.x + 1, o.x + o.w);
    ustAday.push(o.y, o.y + o.h - 1);
    altAday.push(o.y + 1, o.y + o.h);
  }
  const wAday = yon.includes("e") ? sagAday.map((c) => c - left0) : solAday.map((c) => right0 - c);
  const hAday = yon.includes("s") ? altAday.map((c) => c - top0) : ustAday.map((c) => bottom0 - c);

  let surukYatay: boolean;
  let w: number;
  let h: number;
  if (kose) {
    // Average the relative change on both axes, snapped on the dominant one.
    const relW = (p.w + (yon.includes("e") ? dx : -dx)) / p.w;
    const relH = (p.h + (yon.includes("s") ? dy : -dy)) / p.h;
    const factor = Math.max(0.05, (relW + relH) / 2);
    surukYatay = Math.abs(relW - 1) >= Math.abs(relH - 1);
    if (surukYatay) {
      w = Math.max(1, izgaraya(p.w * factor));
      const sec = enYakin(w, wAday, YAPISMA);
      if (sec !== null && sec > 0) w = sec;
      h = w / r;
    } else {
      h = Math.max(1, izgaraya(p.h * factor));
      const sec = enYakin(h, hAday, YAPISMA);
      if (sec !== null && sec > 0) h = sec;
      w = h * r;
    }
  } else if (yatayKenar) {
    surukYatay = true;
    const ham = Math.max(1, p.w + (yon.includes("e") ? dx : -dx));
    w = Math.max(1, izgaraya(ham));
    const sec = enYakin(w, wAday, YAPISMA);
    if (sec !== null && sec > 0) w = sec;
    h = w / r;
  } else {
    surukYatay = false;
    const ham = Math.max(1, p.h + (yon.includes("s") ? dy : -dy));
    h = Math.max(1, izgaraya(ham));
    const sec = enYakin(h, hAday, YAPISMA);
    if (sec !== null && sec > 0) h = sec;
    w = h * r;
  }

  const maxW = Math.max(min.w, yon.includes("w") ? right0 - KENAR : alan.w - KENAR - left0);
  const maxH = Math.max(min.h, yon.includes("n") ? bottom0 - KENAR : alan.h - KENAR - top0);
  const up = Math.max(1, min.w / w, min.h / h);
  w *= up;
  h *= up;
  const down = Math.min(1, maxW / w, maxH / h);
  w *= down;
  h *= down;

  let wI = Math.max(1, Math.round(w));
  let hI = Math.max(1, Math.round(h));
  if (surukYatay) hI = Math.max(1, Math.round(wI / r));
  else wI = Math.max(1, Math.round(hI * r));

  if (wI < min.w || hI < min.h) {
    if (surukYatay) {
      wI = Math.max(min.w, wI);
      hI = Math.round(wI / r);
      if (hI < min.h) {
        hI = min.h;
        wI = Math.max(min.w, Math.round(hI * r));
      }
    } else {
      hI = Math.max(min.h, hI);
      wI = Math.round(hI * r);
      if (wI < min.w) {
        wI = min.w;
        hI = Math.max(min.h, Math.round(wI / r));
      }
    }
  }
  if (wI > maxW || hI > maxH) {
    if (surukYatay) {
      wI = Math.max(1, Math.min(wI, Math.floor(maxW)));
      hI = Math.max(1, Math.round(wI / r));
      if (hI > maxH) {
        hI = Math.max(1, Math.floor(maxH));
        wI = Math.max(1, Math.round(hI * r));
      }
    } else {
      hI = Math.max(1, Math.min(hI, Math.floor(maxH)));
      wI = Math.max(1, Math.round(hI * r));
      if (wI > maxW) {
        wI = Math.max(1, Math.floor(maxW));
        hI = Math.max(1, Math.round(wI / r));
      }
    }
  }

  let x = yon.includes("w") ? right0 - wI : left0;
  let y = yon.includes("n") ? bottom0 - hI : top0;
  x = Math.max(KENAR, Math.min(alan.w - KENAR - wI, x));
  y = Math.max(KENAR, Math.min(alan.h - KENAR - hI, y));
  return { x: Math.round(x), y: Math.round(y), w: wI, h: hI, oran };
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
      const pw = p.w ?? o.w;
      const ph = p.h ?? o.h;
      return x < p.x + pw + 8 && x + b.w + 8 > p.x && y < p.y + ph + 8 && y + b.h + 8 > p.y;
    });
  const adim = 24;
  for (let i = 0; i < 200; i++) {
    const x = Math.min(maxX, Math.max(KENAR, bas.x + (i % 10) * adim));
    const y = Math.min(maxY, Math.max(KENAR, bas.y + Math.floor(i / 10) * adim));
    if (bos(x, y)) return { x, y };
  }
  return { x: Math.max(KENAR, Math.min(maxX, bas.x)), y: Math.max(KENAR, Math.min(maxY, bas.y)) };
}
