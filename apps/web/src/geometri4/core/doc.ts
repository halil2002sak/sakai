// geometri4/core/shapes.ts - NESNE ÜRETİMİ (saf): çizgi, dikdörtgen, daire, sayfa kutusu
import type { Page, Point, Wall, Doc, Pt } from "./model";
import { uid, newPage } from "./model";
import { snapAxis } from "./grid";

export function lineItem(a: Point, b: Point, sw?: number): { points: Point[]; walls: Wall[] } {
  const p: Point = { id: uid("n"), x: a.x, y: a.y }, q: Point = { id: uid("n"), x: b.x, y: b.y };
  return { points: [p, q], walls: [{ id: uid("w"), a: p.id, b: q.id, ...(sw && sw > 0 ? { sw } : {}) }] };
}

export function rectItem(x0: number, y0: number, x1: number, y1: number, sw?: number) {
  const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
  const corners: Pt[] = [[xa, ya], [xb, ya], [xb, yb], [xa, yb]];
  const points: Point[] = corners.map(([x, y]) => ({ id: uid("n"), x, y }));
  const walls: Wall[] = [0, 1, 2, 3].map((i) => ({ id: uid("w"), a: points[i]!.id, b: points[(i + 1) % 4]!.id, ...(sw && sw > 0 ? { sw } : {}) }));
  return { points, walls };
}

/** Daire: 8 yay parçası, her biri quadratic bezier kontrol noktalı (kusursuz görünüm). */
export function circleItem(cx: number, cy: number, r: number, sw?: number) {
  const N = 8;
  const pts: Pt[] = [];
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  const points: Point[] = pts.map(([x, y]) => ({ id: uid("n"), x, y }));
  const walls: Wall[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, m = (a + b) / 2;
    const mx = cx + Math.cos(m) * r, my = cy + Math.sin(m) * r;
    const A = pts[i]!, B = pts[(i + 1) % N]!;
    const ctrl: Pt = [2 * mx - (A[0] + B[0]) / 2, 2 * my - (A[1] + B[1]) / 2];
    walls.push({ id: uid("w"), a: points[i]!.id, b: points[(i + 1) % N]!.id, ctrl, ...(sw && sw > 0 ? { sw } : {}) });
  }
  return { points, walls };
}

/** Sayfa kutusu (dünya) — grid'e oturur. */
export function pageRectItem(doc: Doc, x0: number, y0: number, x1: number, y1: number): Page {
  const z = doc.zoom / 100;
  const xa = snapAxis(Math.min(x0, x1), doc.grid, z, "x"), xb = snapAxis(Math.max(x0, x1), doc.grid, z, "x");
  const ya = snapAxis(Math.min(y0, y1), doc.grid, z, "y"), yb = snapAxis(Math.max(y0, y1), doc.grid, z, "y");
  return newPage(doc.pages.length + 1, Math.round(xa), Math.round(ya), Math.max(60, Math.round(xb - xa)), Math.max(60, Math.round(yb - ya)));
}
