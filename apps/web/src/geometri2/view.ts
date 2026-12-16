// geometri2/view.ts - gorunum: zoom (%5..%100, %100 = tam sayfa), grid adimlari, yapistirma
import type { Grid, Page } from "./model";

// %100 = tum sayfa ekranda; %5 = sayfanin %5'i ekranda (yakin)
export function scaleFor(z: number, W: number, H: number, page: Page) {
  const pad = 60;
  const fit = Math.min((W - pad * 2) / page.w, (H - pad * 2) / page.h);
  return (fit * z) / 100;
}
export function originFor(W: number, H: number, page: Page, scale: number) {
  return { ox: (W - page.w * scale) / 2 - page.x * scale, oy: (H - page.h * scale) / 2 - page.y * scale };
}
// grid: 1 kutu = 1 px. Kenarlara tam bolunen esit parcalar. Ekranda en az minPx.
export function evenColumns(len: number, cell: number, scale: number, minPx: number) {
  const c = Math.max(1, Math.floor(cell));
  let step = c;
  while (step * scale < minPx) step *= 2;
  return { step, n: Math.floor(len / step) };
}
export function gridStep(cell: number, scale: number, minPx: number) {
  let s = Math.max(1, Math.floor(cell));
  while (s * scale < minPx) s *= 2;
  return s;
}
export function snapVal(v: number, g: Grid, scale: number, axis: "x" | "y", minPx: number) {
  if (!g.on || !g.snap) return v;
  const step = gridStep(axis === "x" ? g.cellW : g.cellH, scale, minPx);
  return Math.round(v / step) * step;
}
