// geometri4/core/shapes.ts - SHAPE BUILDER (polygon-clipping): bölge birleştir / çıkar / kesiştir / ayır
import polygonClipping from "polygon-clipping";
import type { Page, Pt, Point, Wall } from "./model";
import { uid } from "./model";
import { findLoops, loopRing, wallBetween } from "./loops";

type Ring = Pt[];
/** Polygon = [dış halka, ...delikler]; MultiPolygon = Polygon[]. */
type Polygon = Ring[];
type MP = Polygon[];
type Op = "union" | "minus" | "intersect";
export type ShapeResult = { points: Point[]; walls: Wall[] };

/** Seçili duvarlardan kapalı döngüleri topla (hepsi seçili olmalı). */
export function selectedLoops(pg: Page, sel: Set<string>): string[][] {
  const out: string[][] = [];
  for (const lp of findLoops(pg)) {
    let ok = true;
    for (let i = 0; i < lp.length; i++) {
      const w = wallBetween(pg, lp[i]!, lp[(i + 1) % lp.length]!);
      if (!w || !sel.has(w.id)) { ok = false; break; }
    }
    if (ok) out.push(lp);
  }
  return out;
}

/** Döngü → halka (kapanmış Pt listesi). */
function loopRingOf(pg: Page, lp: string[]): Ring | null {
  return loopRing(pg, lp);
}

/** Halka → MultiPolygon (dış halka). */
export function ringToMP(ring: Ring): MP {
  return [[ring]];
}

/** İki halka aynı mı (aynı nokta kümesi) — kesişim/çıkarma için sıra normalizasyonu. */
function ringKey(r: Ring): string {
  return r.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(";");
}

/**
 * Shape builder işlemi: seçili bölgeleri `op` ile birleştir/çıkar/kesiştir.
 * - Accent (±) seçimi UI'da ayrı listelenir; burada gelen `loops` = sonuç halkaları (ilk = ana, kalan = işlem).
 */
export function combineShapes(pg: Page, groups: Polygon[], op: Op): ShapeResult | null {
  const polys: Polygon[] = [];
  for (const rings of groups) {
    const valid = rings.filter((r) => r.length >= 4);
    if (!valid.length) continue;
    // aynı gruptaki iç içe halkalar → polygon [dış, ...delikler]
    const [outer, ...holes] = valid;
    polys.push([outer!, ...holes]);
  }
  if (polys.length < 2) return null;
  let res: unknown;
  try {
    const fnName = op === "union" ? "union" : op === "minus" ? "difference" : "intersection";
  const fn = polygonClipping[fnName] as unknown as (...a: unknown[]) => unknown;
    res = fn(...polys);
  } catch { return null; }
  const mp = res as MP;
  if (!mp?.length) return null;
  const points: Point[] = []; const walls: Wall[] = [];
  for (const poly of mp) {
    const outer = poly[0]; if (!outer || outer.length < 4) continue;
    const ring = outer.slice(0, -1).map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100] as Pt);
    if (ring.length < 3) continue;
    const ids = ring.map((p) => { const id = uid("n"); points.push({ id, x: p[0], y: p[1] }); return id; });
    for (let i = 0; i < ids.length; i++) walls.push({ id: uid("w"), a: ids[i]!, b: ids[(i + 1) % ids.length]! });
  }
  return walls.length ? { points, walls } : null;
}

/** Geriye uyum: 2+ döngüyü birleştir (union). */
export function unionShapes(pg: Page, loops: string[][]): ShapeResult | null {
  const rings = loops.map((lp) => loopRingOf(pg, lp)).filter((r): r is Ring => !!r);
  if (rings.length < 2) return null;
  return combineShapes(pg, rings.map((r) => [r]), "union");
}

/** Çıkarma: ilk döngü (ana) − kalan döngüler. */
export function minusShapes(pg: Page, loops: string[][]): ShapeResult | null {
  const rings = loops.map((lp) => loopRingOf(pg, lp)).filter((r): r is Ring => !!r);
  if (rings.length < 2) return null;
  const [base, ...subs] = rings;
  return combineShapes(pg, [[base!], ...subs.map((s) => [s])], "minus");
}

/** Kesişim: tüm döngülerin ortak alanı. */
export function intersectShapes(pg: Page, loops: string[][]): ShapeResult | null {
  const rings = loops.map((lp) => loopRingOf(pg, lp)).filter((r): r is Ring => !!r);
  if (rings.length < 2) return null;
  return combineShapes(pg, rings.map((r) => [r]), "intersect");
}

/** Bölgeleri ayır: seçili döngülerin sınır duvarları (silinecek duvar id'leri). */
export function detachLoops(pg: Page, loops: string[][]): Set<string> {
  const out = new Set<string>();
  for (const lp of loops) for (let i = 0; i < lp.length; i++) {
    const w = wallBetween(pg, lp[i]!, lp[(i + 1) % lp.length]!);
    if (w) out.add(w.id);
  }
  return out;
}

/** Halkanın alanı (mutlak, shoelace). */
export function ringArea(r: Ring): number {
  let a = 0; for (let i = 0; i < r.length - 1; i++) { const p = r[i]!, q = r[i + 1]!; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
void ringKey;
