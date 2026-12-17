// geometri4/core/loops.ts - kapalı döngü / bölge / bileşen (saf geometri)
import type { Page, Point, Wall, Pt } from "./model";
import { curveAt, findPoint } from "./model";
import { wasmNoktaHalkada } from "./wasm";

/** Her noktada tam 2 duvar olan kapalı halkalar (nokta id zinciri). */
export function findLoops(pg: Page): string[][] {
  const adj = new Map<string, string[]>();
  for (const w of pg.walls) {
    if (!findPoint(pg, w.a) || !findPoint(pg, w.b)) continue;
    (adj.get(w.a) ?? adj.set(w.a, []).get(w.a)!).push(w.b);
    (adj.get(w.b) ?? adj.set(w.b, []).get(w.b)!).push(w.a);
  }
  const used = new Set<string>(); const loops: string[][] = [];
  for (const [start, nb] of adj) {
    if (nb.length !== 2 || used.has(start)) continue;
    const path: string[] = [start]; let prev = "", cur = start;
    while (true) {
      const nxt = (adj.get(cur) ?? []).find((n) => n !== prev) ?? "";
      if (!nxt || nxt === start || path.includes(nxt)) break;
      path.push(nxt); prev = cur; cur = nxt; used.add(cur);
    }
    if (path.length >= 3 && adj.get(path[path.length - 1]!)?.includes(start)) loops.push(path);
  }
  return loops;
}

/** Döngünün noktaları (sırayla) ve kenarları. */
export function loopPoints(pg: Page, loop: string[]): Point[] {
  return loop.map((id) => findPoint(pg, id)!).filter(Boolean);
}
export function wallBetween(pg: Page, a: string, b: string): Wall | undefined {
  return pg.walls.find((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
}

/** Döngüyü poligona çevir (eğri kenarlar 10 parça) — doldurma/seçim için. */
export function loopRing(pg: Page, loop: string[]): Pt[] | null {
  const pts: Pt[] = [];
  for (let i = 0; i < loop.length; i++) {
    const a = findPoint(pg, loop[i]!), b = findPoint(pg, loop[(i + 1) % loop.length]!);
    const w = wallBetween(pg, loop[i]!, loop[(i + 1) % loop.length]!);
    if (!a || !b || !w) return null;
    const N = w.ctrl ? 10 : 1;
    for (let k = 0; k < N; k++) pts.push(curveAt(a, b, w.ctrl, k / N));
  }
  if (pts.length < 3) return null;
  pts.push([pts[0]![0], pts[0]![1]]);
  return pts;
}

/** Nokta poligonun içinde mi (ray casting). */
export function pointInRing(ring: Pt[], x: number, y: number) {
  // Rust/WASM varsa hizli yol (esit sonuc: ray casting)
  const hizli = wasmNoktaHalkada(ring, x, y);
  if (hizli !== null) return hizli;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]![0], yi = ring[i]![1], xj = ring[j]![0], yj = ring[j]![1];
    if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

/** (x,y) noktasını içeren kapalı döngülerin duvarları. */
export function shapeAt(pg: Page, x: number, y: number): Set<string> | null {
  const walls = new Set<string>();
  for (const lp of findLoops(pg)) {
    const ring = loopRing(pg, lp); if (!ring) continue;
    if (!pointInRing(ring, x, y)) continue;
    for (let i = 0; i < lp.length; i++) {
      const w = wallBetween(pg, lp[i]!, lp[(i + 1) % lp.length]!);
      if (w) walls.add(w.id);
    }
  }
  return walls.size ? walls : null;
}

/** Bir duvara bağlı tüm duvarlar (şekil bileşeni) + açık uçlar. */
export function componentOf(pg: Page, wallId: string): { walls: Set<string>; openEnds: string[] } | null {
  const w0 = pg.walls.find((w) => w.id === wallId); if (!w0) return null;
  const adj = new Map<string, string[]>();
  for (const w of pg.walls) { (adj.get(w.a) ?? adj.set(w.a, []).get(w.a)!).push(w.id); (adj.get(w.b) ?? adj.set(w.b, []).get(w.b)!).push(w.id); }
  const walls = new Set<string>(); const stack = [wallId]; walls.add(wallId);
  while (stack.length) {
    const w = pg.walls.find((x) => x.id === stack.pop());
    if (!w) continue;
    for (const n of [w.a, w.b]) for (const wid of adj.get(n) ?? []) if (!walls.has(wid)) { walls.add(wid); stack.push(wid); }
  }
  const deg = new Map<string, number>();
  for (const wid of walls) { const w = pg.walls.find((x) => x.id === wid); if (!w) continue; deg.set(w.a, (deg.get(w.a) ?? 0) + 1); deg.set(w.b, (deg.get(w.b) ?? 0) + 1); }
  const openEnds = [...deg.keys()].filter((n) => deg.get(n) === 1);
  return { walls, openEnds };
}

/** Noktayı içeren TÜM kapalı döngüler, alanı küçükten büyüğe (iç içe şekiller). */
export function loopsAtPoint(pg: Page, x: number, y: number): { loop: string[]; ring: Pt[]; area: number }[] {
  const out: { loop: string[]; ring: Pt[]; area: number }[] = [];
  for (const lp of findLoops(pg)) {
    const ring = loopRing(pg, lp); if (!ring) continue;
    if (!pointInRing(ring, x, y)) continue;
    let a = 0; for (let i = 0; i < ring.length - 1; i++) { const p = ring[i]!, q = ring[i + 1]!; a += p[0] * q[1] - q[0] * p[1]; }
    out.push({ loop: lp, ring, area: Math.abs(a) / 2 });
  }
  out.sort((u, v) => u.area - v.area);
  return out;
}
/** Döngünün duvar id'leri. */
export function loopWalls(pg: Page, loop: string[]): Set<string> {
  const ids = new Set<string>();
  for (let i = 0; i < loop.length; i++) {
    const w = wallBetween(pg, loop[i]!, loop[(i + 1) % loop.length]!);
    if (w) ids.add(w.id);
  }
  return ids;
}
