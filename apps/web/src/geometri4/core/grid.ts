// geometri4/core/grid.ts - SONSUZ GRID + SNAP (saf)
// Grid düzlemin kendisidir; sayfa içinde çizilmez (çıktı alanı temiz), sayfa dışında görünür.
import type { Doc, Page } from "./model";

/** Ekranda en az minPx kutu olacak şekilde grid adımı (dünya px). */
export function gridStep(cell: number, zoom: number, minPx = 12) {
  let s = Math.max(1, Math.floor(cell));
  let guard = 0;
  while (s * zoom < minPx && guard++ < 40) s *= 2;
  return s;
}

/** Bir eksende snap: dünya koordinatı, görünen grid adımına TAM oturur. */
export function snapAxis(v: number, g: Doc["grid"], zoom: number, axis: "x" | "y") {
  if (!g.snap) return v;
  const step = gridStep(g.cell, zoom, 12);
  void axis;
  return Math.round(v / step) * step;
}

/** Hizalama: sayfa kenarları/merkezi + tüm noktalar (dünya), ekranda 7 px içindeyse oraya otur. */
export function alignTargets(doc: Doc, page: Page, axis: "x" | "y"): number[] {
  const t: number[] = axis === "x"
    ? [page.x, page.x + page.w / 2, page.x + page.w]
    : [page.y, page.y + page.h / 2, page.y + page.h];
  for (const pg of doc.pages) for (const pt of pg.points) t.push(axis === "x" ? pt.x + pg.x : pt.y + pg.y);
  return t;
}

/** Tam snap çözücü: dünya koordinatı → hizalama (7 px ekran) varsa oraya, yoksa grid'e. */
export function snapWorld(v: number, doc: Doc, page: Page, zoom: number, axis: "x" | "y") {
  const g = doc.grid;
  if (!g.snap) return v;
  if (g.guides) {
    let best = Infinity, bv = v;
    for (const t of alignTargets(doc, page, axis)) { const d = Math.abs(t - v); if (d < best) { best = d; bv = t; } }
    if (best * zoom <= 7) return bv;
  }
  return snapAxis(v, g, zoom, axis);
}

/** Yön kilidi: 0,45,90... (veya angle=0 ise kilit yok) — ekran 6° tol. */
export function lockAngle(x0: number, y0: number, x: number, y: number, zoom: number, stepDeg: number, tolDeg = 6): [number, number] {
  if (!stepDeg || stepDeg <= 0) return [x, y];
  const dx = x - x0, dy = y - y0, len = Math.hypot(dx, dy);
  if (len * zoom < 10) return [x, y];
  const a = Math.atan2(dy, dx), step = (stepDeg * Math.PI) / 180;
  const near = Math.round(a / step) * step;
  if (Math.abs(a - near) > (tolDeg * Math.PI) / 180) return [x, y];
  const c = Math.cos(near), s = Math.sin(near);
  return [x0 + c * len, y0 + s * len];
}
