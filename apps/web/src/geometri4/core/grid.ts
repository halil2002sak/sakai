// geometri4/core/grid.ts - SAYFA (içerik) ve TUVAL (sayfa) için AYRI hizalama + ortak grid
import type { Doc, Page } from "./model";

/** Ekranda en az minPx kutu olacak şekilde grid adımı (dünya px). */
export function gridStep(cell: number, zoom: number, minPx = 12) {
  let s = Math.max(1, Math.floor(cell));
  let guard = 0;
  while (s * zoom < minPx && guard++ < 40) s *= 2;
  return s;
}

/** Yumuşak snap: hedefe ekran uzaklığı `R` px'in içindeyse orantılı çekim (uzaktayken serbest, yakınca tam oturur).
 *  "Mıknatıs gibi" — görünür grid çizgisi yok, his sert değil. R ekran px; tam oturma < 0.35R. */
export function softSnap(v: number, target: number, zoom: number, R: number) {
  const d = (target - v) * zoom;
  if (Math.abs(d) >= R) return v;
  const k = 1 - Math.abs(d) / R; // 0..1 (yaklaştıkça 1)
  // kubik: uzakta neredeyse sıfır çekim, sadece hedefin dibinde oturur (eskiden smoothstep çok yapışıyordu)
  const pull = k * k * k;
  return v + (target - v) * pull;
}

/** Grid'e YUMUŞAK snap (dünya veya sayfa-yerel — origin fark etmez, aynı grid). */
export function snapGrid(v: number, g: Doc["grid"], zoom: number) {
  if (!g.snap) return v;
  const step = gridStep(g.cell, zoom, 16);
  const target = Math.round(v / step) * step;
  // yumuşak mıknatıs: ekranda ~6px yarıçap (eskiden 10 çok yapışıyordu)
  return softSnap(v, target, zoom, 6);
}

// ---- SAYFA (içerik) hizalama: aktif sayfanın kendi koordinat uzayı (0..w, 0..h) ----
/** Sayfa yereli: sayfa kenarları/merkezi + sayfanın noktaları. */
export function alignTargetsPage(page: Page, axis: "x" | "y"): number[] {
  const t: number[] = axis === "x" ? [0, page.w / 2, page.w] : [0, page.h / 2, page.h];
  for (const pt of page.points) t.push(axis === "x" ? pt.x : pt.y);
  return t;
}
/** Sayfa içi snap: sayfa-yerel girdi → sayfa-yerel çıktı (hizalama sayfaya özgü, grid sayfa-yerel). */
export function snapInPage(v: number, doc: Doc, page: Page, zoom: number, axis: "x" | "y") {
  const g = doc.grid;
  if (!g.snap) return v;
  if (g.guides) {
    let best = Infinity, bv = v;
    for (const t of alignTargetsPage(page, axis)) { const d = Math.abs(t - v); if (d < best) { best = d; bv = t; } }
    if (best * zoom <= 7) return bv;
  }
  return snapGrid(v, g, zoom);
}

// ---- TUVAL (sayfalar) hizalama: dünya uzayı — sayfalar + mıknatıs noktaları ----
/** Tuval dünya hedefleri: her sayfanın kenar/merkezi + sayfa köşeleri (sayfa düzenlemek için). */
export function alignTargetsCanvas(doc: Doc, axis: "x" | "y"): number[] {
  const t: number[] = [0];
  for (const p of doc.pages) {
    if (axis === "x") t.push(p.x, p.x + p.w / 2, p.x + p.w); else t.push(p.y, p.y + p.h / 2, p.y + p.h);
  }
  return t;
}
/** Tuval dünya snap: sayfa taşıma/boyutlandırma ve tuvale çizim için (sayfaların kenarları + grid). */
export function snapOnCanvas(v: number, doc: Doc, zoom: number, axis: "x" | "y") {
  const g = doc.grid;
  if (!g.snap) return v;
  if (g.guides) {
    let best = Infinity, bv = v;
    for (const t of alignTargetsCanvas(doc, axis)) { const d = Math.abs(t - v); if (d < best) { best = d; bv = t; } }
    if (best * zoom <= 7) return bv;
  }
  return snapGrid(v, g, zoom);
}

/** Yön kilidi: 0,45,90... (angle=0 ise kilit yok) — ekran 6° tol. */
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
