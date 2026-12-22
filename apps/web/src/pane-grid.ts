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
