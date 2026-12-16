// geometri4/core/model.ts - SAF VERİ MODELİ (React yok, canvas yok, UI yok)
// Tek kural: nokta = çizginin ucu (sayfa-yerel), duvar = iki nokta arası çizgi, sayfa = kutu (dünya).
export type Pt = [number, number];

export type Point = { id: string; x: number; y: number; layer?: string };
export type Wall = { id: string; a: string; b: string; ctrl?: Pt; sw?: number; fill?: string; layer?: string };
export type Layer = { id: string; name: string; visible: boolean; locked: boolean };
export type Grid = { on: boolean; snap: boolean; guides: boolean; cell: number; angle: number };
/** Sayfa = sadece bir kutu (dünya koordinatı). İçerik nokta/duvar koordinatları sayfa-YERELdir. */
export type Page = { id: string; name: string; x: number; y: number; w: number; h: number; bg: "black" | "white"; points: Point[]; walls: Wall[]; layers: Layer[]; activeLayer?: string };
export type Doc = { pages: Page[]; activePage: string; grid: Grid; zoom: number; sw: number; fillColor: string };

let seq = 0;
export const uid = (p = "o") => p + Date.now().toString(36) + (seq++).toString(36);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

export const DEFAULT_GRID: Grid = { on: true, snap: true, guides: false, cell: 64, angle: 15 };
export const ZOOMS = [5, 10, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90, 100, 125, 150, 200, 300, 400, 600, 800, 1000, 1500, 2000, 3000, 4000];

export function newPage(i: number, x = 0, y = 0, w = 1920, h = 1080): Page {
  // boş katman yok: katman = sayfadaki nesne (çizgi/daire/dikdörtgen)
  return { id: uid("p"), name: `Sayfa ${i}`, x, y, w, h, bg: "black", points: [], walls: [], layers: [] };
}
export function newDoc(): Doc {
  const p = newPage(1);
  return { pages: [p], activePage: p.id, grid: { ...DEFAULT_GRID }, zoom: 40, sw: 2, fillColor: "#4a7fc0" };
}
export function activePage(doc: Doc): Page {
  return doc.pages.find((p) => p.id === doc.activePage) ?? doc.pages[0]!;
}

// ---- SAYFA içi saf işlemler ----
export function findPoint(pg: Page, id: string) { return pg.points.find((q) => q.id === id); }

/** Hiçbir çizgiye bağlı olmayan noktaları ve nesnesiz katmanları temizle (noktalar kullanıcıya görünmez). */
export function prune(pg: Page): Page {
  const used = new Set<string>();
  for (const w of pg.walls) { used.add(w.a); used.add(w.b); }
  const points = pg.walls.length ? pg.points.filter((q) => used.has(q.id)) : [];
  const usedL = new Set<string>();
  for (const q of points) if (q.layer) usedL.add(q.layer);
  for (const w of pg.walls) if (w.layer) usedL.add(w.layer);
  const layers = pg.layers.filter((l) => usedL.has(l.id));
  const activeLayer = pg.activeLayer && layers.some((l) => l.id === pg.activeLayer) ? pg.activeLayer : layers[layers.length - 1]?.id;
  return { ...pg, points, walls: pg.walls, layers, activeLayer };
}

/** Tek nesne katmanı aç (ad verilmiş) — noktaları/duvarları o katmana bağla. */
export function withNewLayer(pg: Page, name: string, points: Point[], walls: Wall[]): Page {
  const l: Layer = { id: uid("l"), name, visible: true, locked: false };
  return {
    ...pg, layers: [...pg.layers, l], activeLayer: l.id,
    points: [...pg.points, ...points.map((p) => ({ ...p, layer: l.id }))],
    walls: [...pg.walls, ...walls.map((w) => ({ ...w, layer: l.id }))],
  };
}

/** Duvarın iki ucu (sayfa-yerel). */
export function wallEnds(pg: Page, w: Wall): { a: Point; b: Point } | null {
  const a = findPoint(pg, w.a), b = findPoint(pg, w.b);
  return a && b ? { a, b } : null;
}

/** Düz parça mesafesi (sayfa-yerel). */
export function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
/** Quadratic bezier üzerindeki nokta (ctrl yoksa düz). */
export function curveAt(a: Point, b: Point, ctrl: Pt | undefined, t: number): Pt {
  if (!ctrl) return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
  const u = 1 - t;
  return [u * u * a.x + 2 * u * t * ctrl[0] + t * t * b.x, u * u * a.y + 2 * u * t * ctrl[1] + t * t * b.y];
}
/** Eğriye (veya düz parçaya) en yakın nokta. */
export function curveClosest(a: Point, b: Point, ctrl: Pt | undefined, x: number, y: number): { t: number; x: number; y: number; d: number } {
  if (!ctrl) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? clamp(((x - a.x) * dx + (y - a.y) * dy) / l2, 0, 1) : 0;
    const cx = a.x + dx * t, cy = a.y + dy * t;
    return { t, x: cx, y: cy, d: Math.hypot(cx - x, cy - y) };
  }
  let bt = 0, bd = Infinity; const N = 24;
  for (let i = 0; i <= N; i++) { const t = i / N; const [qx, qy] = curveAt(a, b, ctrl, t); const d = (qx - x) ** 2 + (qy - y) ** 2; if (d < bd) { bd = d; bt = t; } }
  let lo = Math.max(0, bt - 1 / N), hi = Math.min(1, bt + 1 / N);
  for (let k = 0; k < 14; k++) {
    const t1 = lo + (hi - lo) / 3, t2 = hi - (hi - lo) / 3;
    const [x1, y1] = curveAt(a, b, ctrl, t1), [x2, y2] = curveAt(a, b, ctrl, t2);
    if ((x1 - x) ** 2 + (y1 - y) ** 2 < (x2 - x) ** 2 + (y2 - y) ** 2) hi = t2; else lo = t1;
  }
  const t = (lo + hi) / 2, [qx, qy] = curveAt(a, b, ctrl, t);
  return { t, x: qx, y: qy, d: Math.hypot(qx - x, qy - y) };
}
