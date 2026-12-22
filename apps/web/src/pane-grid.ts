// pane-grid.ts - calisma alani ve tarayici bolmeleri icin ortak pane izgarasi (en fazla 16 pane).

export const MAKS_PANE = 16;

const IZGARA: Record<number, [number, number]> = {
  1: [1, 1],
  2: [2, 1],
  3: [2, 2],
  4: [2, 2],
  5: [3, 2],
  6: [3, 2],
  7: [4, 2],
  8: [4, 2],
  9: [3, 3],
  10: [5, 2],
  11: [4, 3],
  12: [4, 3],
  13: [5, 3],
  14: [5, 3],
  15: [5, 3],
  16: [4, 4],
};

export function paneGrid(n: number): { cols: number; rows: number } {
  const bulunan = IZGARA[n];
  if (bulunan) return { cols: bulunan[0], rows: bulunan[1] };
  const cols = 4;
  return { cols, rows: Math.max(1, Math.ceil(n / cols)) };
}

export function paneGridStil(n: number): { gridTemplateColumns: string; gridTemplateRows: string } {
  const { cols, rows } = paneGrid(n);
  return {
    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
  };
}

/** 3 panede ilk pane solda 2 satir kaplar; digerlerinde otomatik akis. */
export function paneOzelSinif(idx: number, say: number): string {
  if (say === 3 && idx === 0) return "col-start-1 row-start-1 row-span-2";
  if (say === 3 && idx === 1) return "col-start-2 row-start-1";
  if (say === 3 && idx === 2) return "col-start-2 row-start-2";
  return "";
}


// --- 4x4 slot izgarasi: paneler slot koordinatlariyla yerlestirilir ve yeniden boyutlandirilir ---
export type PaneSlot = { x: number; y: number; w: number; h: number };
export const SLOT_COLS = 48;
export const SLOT_ROWS = 48;
export const MIN_SLOT = 4;
const ESKI_OLCEK = 12; // eski 4x4 slotlari 48x48'e olcekle

export function slotGecerli(s: unknown): s is PaneSlot {
  if (!s || typeof s !== "object") return false;
  const r = s as Record<string, unknown>;
  return (
    typeof r.x === "number" &&
    typeof r.y === "number" &&
    typeof r.w === "number" &&
    typeof r.h === "number" &&
    Number.isInteger(r.x) &&
    Number.isInteger(r.y) &&
    Number.isInteger(r.w) &&
    Number.isInteger(r.h) &&
    r.x >= 0 &&
    r.y >= 0 &&
    r.w >= 1 &&
    r.h >= 1 &&
    r.x + r.w <= SLOT_COLS &&
    r.y + r.h <= SLOT_ROWS
  );
}

export function slotCakisma(a: PaneSlot, b: PaneSlot): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function slotHucreleri(s: PaneSlot): string[] {
  const out: string[] = [];
  for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) out.push(`${x},${y}`);
  return out;
}

/** 1..16 pane icin 4x4 slotlari dolduracak varsayilan yerlesim. */
export function varsayilanYerlesim(n: number): PaneSlot[] {
  const K = SLOT_COLS / 4;
  const R = (x: number, y: number, w: number, h: number): PaneSlot => ({ x: x * K, y: y * K, w: w * K, h: h * K });
  const sayi = Math.max(1, Math.min(16, n));
  if (sayi === 1) return [R(0, 0, 4, 4)];
  if (sayi === 2) return [R(0, 0, 2, 4), R(2, 0, 2, 4)];
  if (sayi === 3) return [R(0, 0, 2, 4), R(2, 0, 2, 2), R(2, 2, 2, 2)];
  if (sayi === 4) return [R(0, 0, 2, 2), R(2, 0, 2, 2), R(0, 2, 2, 2), R(2, 2, 2, 2)];
  if (sayi === 5)
    return [R(0, 0, 2, 2), R(2, 0, 2, 2), R(0, 2, 1, 2), R(1, 2, 1, 2), R(2, 2, 2, 2)];
  if (sayi === 6)
    return [R(0, 0, 2, 2), R(2, 0, 2, 2), R(0, 2, 1, 2), R(1, 2, 1, 2), R(2, 2, 1, 2), R(3, 2, 1, 2)];
  if (sayi === 7)
    return [
      R(0, 0, 2, 2),
      R(0, 2, 2, 2),
      R(2, 0, 1, 2),
      R(3, 0, 1, 2),
      R(2, 2, 1, 1),
      R(2, 3, 1, 1),
      R(3, 2, 1, 2),
    ];
  if (sayi === 8) {
    const out: PaneSlot[] = [];
    for (let x = 0; x < 4; x++) out.push(R(x, 0, 1, 2));
    for (let x = 0; x < 4; x++) out.push(R(x, 2, 1, 2));
    return out;
  }
  if (sayi === 9) {
    const out: PaneSlot[] = [];
    for (const y of [0, 2, 3]) {
      for (const x of [0, 2, 3]) out.push(R(x, y, x === 0 ? 2 : 1, y === 0 ? 2 : 1));
    }
    return out;
  }
  if (sayi === 10) {
    return [
      R(0, 0, 2, 2),
      R(2, 0, 1, 2),
      R(3, 0, 1, 2),
      R(0, 2, 2, 1),
      R(2, 2, 1, 1),
      R(3, 2, 1, 1),
      R(0, 3, 1, 1),
      R(1, 3, 1, 1),
      R(2, 3, 1, 1),
      R(3, 3, 1, 1),
    ];
  }
  if (sayi === 11) {
    const out: PaneSlot[] = [R(0, 0, 2, 2), R(2, 0, 1, 2), R(3, 0, 1, 2)];
    for (let x = 0; x < 4; x++) out.push(R(x, 2, 1, 1));
    for (let x = 0; x < 4; x++) out.push(R(x, 3, 1, 1));
    return out;
  }
  if (sayi === 12) {
    const out: PaneSlot[] = [];
    for (let x = 0; x < 4; x++) out.push(R(x, 0, 1, 2));
    for (let x = 0; x < 4; x++) out.push(R(x, 2, 1, 1));
    for (let x = 0; x < 4; x++) out.push(R(x, 3, 1, 1));
    return out;
  }
  // 13..16: sutunlara gore dagit (4,3,3,3 / 4,4,3,3 / 4,4,4,3 / 4x4)
  const hedef = sayi;
  const sayaclar = [4, 0, 0, 0];
  let kalan = hedef - 4;
  for (let c = 1; c < 4 && kalan > 0; c++) {
    const ver = Math.min(3, kalan);
    sayaclar[c] = ver;
    kalan -= ver;
  }
  // kalan varsa sutunlara ekle (max 4)
  for (let c = 1; c < 4 && kalan > 0; c++) {
    while (kalan > 0 && (sayaclar[c] ?? 0) < 4) {
      sayaclar[c] = (sayaclar[c] ?? 0) + 1;
      kalan--;
    }
  }
  const out: PaneSlot[] = [];
  for (let c = 0; c < 4; c++) {
    const adet = sayaclar[c] ?? 0;
    if (adet === 0) continue;
    if (adet === 4) {
      for (let y = 0; y < 4; y++) out.push(R(c, y, 1, 1));
    } else if (adet === 3) {
      out.push(R(c, 0, 1, 2), R(c, 2, 1, 1), R(c, 3, 1, 1));
    } else if (adet === 2) {
      out.push(R(c, 0, 1, 2), R(c, 2, 1, 2));
    } else {
      out.push(R(c, 0, 1, 4));
    }
  }
  return out;
}

/** Panelerin slotlarini dogrular; eksik/cakisan varsa varsayilan yerlesime doner. */
export function yerlesimNormalle(slots: (PaneSlot | undefined)[]): PaneSlot[] {
  if (slots.length && slots.length <= 16 && slots.every((s) => slotGecerli(s))) {
    let gecerli = (slots as PaneSlot[]).map((s) => ({ ...s }));
    // eski 4x4 slot kayitlarini 48x48'e olcekle
    const eskiOlcek = gecerli.every((s) => s.x + s.w <= 4 && s.y + s.h <= 4);
    if (eskiOlcek) {
      gecerli = gecerli.map((s) => ({
        x: s.x * ESKI_OLCEK,
        y: s.y * ESKI_OLCEK,
        w: s.w * ESKI_OLCEK,
        h: s.h * ESKI_OLCEK,
      }));
    }
    let cakisma = false;
    for (let i = 0; i < gecerli.length && !cakisma; i++) {
      for (let j = i + 1; j < gecerli.length; j++) {
        if (slotCakisma(gecerli[i]!, gecerli[j]!)) {
          cakisma = true;
          break;
        }
      }
    }
    if (!cakisma) return gecerli;
  }
  return varsayilanYerlesim(slots.length);
}

/** Bos hucrelerden en buyuk dikdortgen slotu bulur (yeni pane eklemek icin). */
export function enBuyukBosSlot(dolu: Set<string>): PaneSlot | null {
  const yukseklik = new Array<number>(SLOT_COLS).fill(0);
  let enIyi: PaneSlot | null = null;
  let enIyiAlan = 0;
  for (let y = 0; y < SLOT_ROWS; y++) {
    for (let x = 0; x < SLOT_COLS; x++) {
      yukseklik[x] = dolu.has(`${x},${y}`) ? 0 : (yukseklik[x] ?? 0) + 1;
    }
    const yigin: number[] = [];
    for (let x = 0; x <= SLOT_COLS; x++) {
      const h = x === SLOT_COLS ? 0 : (yukseklik[x] ?? 0);
      while (yigin.length) {
        const ust = yigin[yigin.length - 1]!;
        if ((yukseklik[ust] ?? 0) <= h) break;
        yigin.pop();
        const yuk = yukseklik[ust] ?? 0;
        const sol = yigin.length ? yigin[yigin.length - 1]! + 1 : 0;
        const gen = x - sol;
        const alan = yuk * gen;
        if (alan > enIyiAlan || (alan === enIyiAlan && enIyi && gen > enIyi.w)) {
          enIyiAlan = alan;
          enIyi = { x: sol, y: y - yuk + 1, w: gen, h: yuk };
        }
      }
      yigin.push(x);
    }
  }
  return enIyi;
}
