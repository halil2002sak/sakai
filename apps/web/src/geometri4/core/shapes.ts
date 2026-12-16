// geometri4/core/shapes.ts - ŞEKİL BİRLEŞTİRME (shape builder): polygon-clipping ile döngüleri birleştir
import polygonClipping from "polygon-clipping";
import type { Page, Pt, Point, Wall } from "./model";
import { uid } from "./model";
import { findLoops, loopRing, wallBetween } from "./loops";

type Ring = Pt[];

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

/** Döngüleri birleştir (union) → yeni nokta/duvarlar. En az 2 döngü gerek. */
export function unionShapes(pg: Page, loops: string[][]): { points: Point[]; walls: Wall[] } | null {
  if (loops.length < 2) return null;
  const rings = loops.map((lp) => loopRing(pg, lp)).filter((r): r is Ring => !!r);
  if (rings.length < 2) return null;
  let res: unknown;
  try {
    const args = rings.map((r) => [[r]] as unknown as Parameters<typeof polygonClipping.union>[0]);
    res = (polygonClipping.union as unknown as (...a: unknown[]) => unknown)(...args);
  } catch { return null; }
  const polys = res as unknown as Pt[][][];
  if (!polys?.length) return null;
  const points: Point[] = []; const walls: Wall[] = [];
  for (const poly of polys) {
    const outer = poly[0]; if (!outer || outer.length < 4) continue;
    const ring = outer.slice(0, -1).map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100] as Pt);
    if (ring.length < 3) continue;
    const ids = ring.map((p) => { const id = uid("n"); points.push({ id, x: p[0], y: p[1] }); return id; });
    for (let i = 0; i < ids.length; i++) walls.push({ id: uid("w"), a: ids[i]!, b: ids[(i + 1) % ids.length]! });
  }
  return walls.length ? { points, walls } : null;
}

/** Bölgeleri ayır (shape builder "ayır"): seçili döngülerin duvarlarını sil (sadece o bölgenin sınırı). */
export function detachLoops(pg: Page, loops: string[][]): Set<string> {
  const out = new Set<string>();
  for (const lp of loops) for (let i = 0; i < lp.length; i++) {
    const w = wallBetween(pg, lp[i]!, lp[(i + 1) % lp.length]!);
    if (w) out.add(w.id);
  }
  return out;
}
