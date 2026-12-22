// pane-grid.ts - calisma alani ve tarayici bolmeleri icin ortak pane izgarasi (en fazla 12 pane; eski 13-16 kayitlari okunabilir).

export const MAKS_PANE = 12;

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

/** 1..12 pane icin 4x4 slotlari dolduracak varsayilan yerlesim (eski 13-16 kayitlari icin geriye uyumluluk korunur). */
export function varsayilanYerlesim(n: number): PaneSlot[] {
  const K = SLOT_COLS / 4;
  const R = (x: number, y: number, w: number, h: number): PaneSlot => ({ x: x * K, y: y * K, w: w * K, h: h * K });
  const sayi = Math.max(1, Math.min(16, n));
  if (sayi === 1) return [R(0, 0, 4, 4)];
  if (sayi === 2) return [R(0, 0, 2, 4), R(2, 0, 2, 4)];
  // 3: uc esit sutun (48/3 = 16)
  if (sayi === 3) return [0, 1, 2].map((i) => ({ x: i * 16, y: 0, w: 16, h: SLOT_ROWS }));
  if (sayi === 4) return [R(0, 0, 2, 2), R(2, 0, 2, 2), R(0, 2, 2, 2), R(2, 2, 2, 2)];
  // 5: ust sira 3 esit + alt sira 2 esit
  if (sayi === 5) {
    return [
      { x: 0, y: 0, w: 16, h: 24 },
      { x: 16, y: 0, w: 16, h: 24 },
      { x: 32, y: 0, w: 16, h: 24 },
      { x: 0, y: 24, w: 24, h: 24 },
      { x: 24, y: 24, w: 24, h: 24 },
    ];
  }
  // 6: 3 sutun x 2 satir
  if (sayi === 6) {
    const out: PaneSlot[] = [];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) out.push({ x: x * 16, y: y * 24, w: 16, h: 24 });
    return out;
  }
  // 7: ust 4 (12x24) + alt 3 (16x24)
  if (sayi === 7) {
    const out: PaneSlot[] = [];
    for (let x = 0; x < 4; x++) out.push({ x: x * 12, y: 0, w: 12, h: 24 });
    for (let x = 0; x < 3; x++) out.push({ x: x * 16, y: 24, w: 16, h: 24 });
    return out;
  }
  if (sayi === 8) {
    const out: PaneSlot[] = [];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) out.push({ x: x * 12, y: y * 24, w: 12, h: 24 });
    return out;
  }
  // 9: 3x3 esit
  if (sayi === 9) {
    const out: PaneSlot[] = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) out.push({ x: x * 16, y: y * 16, w: 16, h: 16 });
    return out;
  }
  // 10: ust 3 (16x16) + orta 3 (16x16) + alt 4 (12x16)
  if (sayi === 10) {
    const out: PaneSlot[] = [];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) out.push({ x: x * 16, y: y * 16, w: 16, h: 16 });
    for (let x = 0; x < 4; x++) out.push({ x: x * 12, y: 32, w: 12, h: 16 });
    return out;
  }
  // 11: ust 4 + orta 4 + alt 3 (satir yuksekligi 16)
  if (sayi === 11) {
    const out: PaneSlot[] = [];
    for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) out.push({ x: x * 12, y: y * 16, w: 12, h: 16 });
    for (let x = 0; x < 3; x++) out.push({ x: x * 16, y: 32, w: 16, h: 16 });
    return out;
  }
  if (sayi === 12) {
    const out: PaneSlot[] = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) out.push({ x: x * 12, y: y * 16, w: 12, h: 16 });
    return out;
  }
  // 13..16: 4x4 temel hucreleri birlestirerek
  if (sayi === 16) {
    const out: PaneSlot[] = [];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) out.push({ x: x * 12, y: y * 12, w: 12, h: 12 });
    return out;
  }
  if (sayi === 13) {
    // 16 hucreden 3 cift birlestir (13 pane)
    const merged = new Set(["0,0", "2,0", "0,2"]);
    const out: PaneSlot[] = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (merged.has(`${x},${y}`)) {
          out.push({ x: x * 12, y: y * 12, w: 24, h: 12 });
        } else if (merged.has(`${x - 1},${y}`)) {
          continue;
        } else out.push({ x: x * 12, y: y * 12, w: 12, h: 12 });
      }
    }
    return out;
  }
  if (sayi === 14) {
    const merged = new Set(["0,0", "2,0"]);
    const out: PaneSlot[] = [];
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        if (merged.has(`${x},${y}`)) out.push({ x: x * 12, y: y * 12, w: 24, h: 12 });
        else if (merged.has(`${x - 1},${y}`)) continue;
        else out.push({ x: x * 12, y: y * 12, w: 12, h: 12 });
      }
    }
    return out;
  }
  if (sayi === 15) {
    const out: PaneSlot[] = [{ x: 0, y: 0, w: 24, h: 12 }];
    for (let i = 2; i < 16; i++) {
      const x = i % 4;
      const y = Math.floor(i / 4);
      out.push({ x: x * 12, y: y * 12, w: 12, h: 12 });
    }
    return out;
  }
  return [R(0, 0, 4, 4)];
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


function esitPaylas(total: number, adet: number): number[] {
  const taban = Math.floor(total / adet);
  const kalan = total - taban * adet;
  return Array.from({ length: adet }, (_, i) => taban + (i < kalan ? 1 : 0));
}

export function esitSutunlar(n: number): PaneSlot[] | null {
  if (n < 1 || n > SLOT_COLS / MIN_SLOT) return null;
  const genislikler = esitPaylas(SLOT_COLS, n);
  let x = 0;
  return genislikler.map((w) => {
    const slot = { x, y: 0, w, h: SLOT_ROWS };
    x += w;
    return slot;
  });
}

export function esitSatirlar(n: number): PaneSlot[] | null {
  if (n < 1 || n > SLOT_ROWS / MIN_SLOT) return null;
  const yukseklikler = esitPaylas(SLOT_ROWS, n);
  let y = 0;
  return yukseklikler.map((h) => {
    const slot = { x: 0, y, w: SLOT_COLS, h };
    y += h;
    return slot;
  });
}

export function duzenIzgara(n: number): PaneSlot[] | null {
  if (n < 1) return null;
  const cols = Math.ceil(Math.sqrt(n));
  const rows = Math.ceil(n / cols);
  if (cols > SLOT_COLS / MIN_SLOT || rows > SLOT_ROWS / MIN_SLOT) return null;
  const genislikler = esitPaylas(SLOT_COLS, cols);
  const yukseklikler = esitPaylas(SLOT_ROWS, rows);
  const xs: number[] = [];
  const ys: number[] = [];
  let x = 0;
  for (const w of genislikler) {
    xs.push(x);
    x += w;
  }
  let y = 0;
  for (const h of yukseklikler) {
    ys.push(y);
    y += h;
  }
  const out: PaneSlot[] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    out.push({ x: xs[c]!, y: ys[r]!, w: genislikler[c]!, h: yukseklikler[r]! });
  }
  return out;
}
