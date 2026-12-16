// geometri3/view.ts - zoom + snap
import type { Grid, Page } from "./model";

// z: zoom yüzdesi (100 = 1:1 gerçek boyut; yukarısı yakın, aşağısı uzak)
export function scaleFor(z: number, _W: number, _H: number, _page: Page) {
  return Math.max(1, z) / 100;
}
// sayfayı ekrana tam sığdıran yüzde
export function fitZoom(W: number, H: number, page: Page) {
  const pad = 60;
  return Math.floor(Math.min((W - pad * 2) / page.w, (H - pad * 2) / page.h) * 100);
}
export function originFor(W: number, H: number, page: Page, scale: number) {
  return { ox: (W - page.w * scale) / 2 - page.x * scale, oy: (H - page.h * scale) / 2 - page.y * scale };
}
export function gridStep(cell: number, scale: number, minPx: number) {
  let s = Math.max(1, Math.floor(cell));
  while (s * scale < minPx) s *= 2;
  return s;
}
// snap: gridin cizdigi adimla TAM ayni (gorunen grid cizgilerine oturur)
export function snapStep(len: number, g: Grid, axis: "x" | "y", scale: number, minPx: number) {
  const st0 = gridStep(axis === "x" ? g.cellW : g.cellH, scale, minPx);
  const n = Math.max(1, Math.floor(len / st0 + 1e-9));
  return len / n;
}
// yumusak snap: ekran ~8 px icindeyken grid cizgisine oturur, uzaksa serbest birakir (zorlamaz)
export function snapVal(v: number, len: number, g: Grid, axis: "x" | "y", scale: number, minPx: number) {
  if (!g.snap) return v;
  if (g.fine && g.fine > 0) { const step = g.fine; return Math.round(v / step) * step; }
  // GÖRÜNEN sonsuz grid adımına TAM yapış (yapıştır açıkken her nokta en yakın çizgiye oturur)
  const step = gridStep(axis === "x" ? g.cellW : g.cellH, scale, minPx);
  return Math.round(v / step) * step;
}
// yerel grid adimi (kantli hucre)
export function gridStepFor(len: number, g: Grid, axis: "x" | "y", scale: number, minPx: number) {
  return snapStep(len, g, axis, scale, minPx);
}
// yon kilidi: (x0,y0)->(x,y) vektoru ekran ~6 derece icinde 0/45/90/135... acisina yakinsa o yone kilitlenir (boy korunur)
export function lockAngle(x0: number, y0: number, x: number, y: number, scale: number, tolDeg = 6, stepDeg = 45): [number, number] {
  if (!stepDeg || stepDeg <= 0) return [x, y]; // serbest aci
  const dx = x - x0, dy = y - y0, len = Math.hypot(dx, dy);
  if (len * scale < 10) return [x, y]; // cok kisa: kilitleme
  const a = Math.atan2(dy, dx), step = (stepDeg * Math.PI) / 180;
  const near = Math.round(a / step) * step;
  if (Math.abs(a - near) > (tolDeg * Math.PI) / 180) return [x, y];
  const c = Math.cos(near), s = Math.sin(near);
  return [x0 + c * len, y0 + s * len];
}
