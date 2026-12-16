// geometri3/boolean.ts - duvar dongulerinden bolge cikar; polygon-clipping ile birlestir/cikar/kes
import polygonClipping from "polygon-clipping";
import type { Page, Pt, Wall } from "./model";
import { findPoint, uid, wallCtrl, wallPts, wallAt } from "./model";

type Ring = Pt[];
export type MultiPoly = Ring[][];

// kapali duvar dongulerini nokta id zinciri olarak bul (her noktada 2 duvar = dongu)
export function findLoops(page: Page): string[][] {
  const adj = new Map<string, string[]>();
  for (const w of page.walls) { if (!findPoint(page, w.a) || !findPoint(page, w.b)) continue; (adj.get(w.a) ?? adj.set(w.a, []).get(w.a)!).push(w.b); (adj.get(w.b) ?? adj.set(w.b, []).get(w.b)!).push(w.a); }
  const used = new Set<string>(); const loops: string[][] = [];
  for (const [start, nb] of adj) {
    if (nb.length !== 2 || used.has(start)) continue;
    const path: string[] = [start]; let prev = ""; let cur = start;
    while (true) {
      const ns = adj.get(cur) ?? []; const nxt = ns.find((n) => n !== prev) ?? "";
      if (!nxt || nxt === start || path.includes(nxt)) break;
      path.push(nxt); prev = cur; cur = nxt; used.add(cur);
    }
    if (path.length >= 3 && adj.get(path[path.length - 1]!)?.includes(start)) loops.push(path);
  }
  return loops;
}

// dongu kenarlarini (duvarlari) egriyi 12 parca ornekleyerek ring'e cevir
function loopRing(page: Page, loop: string[]): Ring | null {
  const pts: Pt[] = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]!, b = loop[(i + 1) % loop.length]!;
    const w = page.walls.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a)); if (!w) return null;
    const pp = wallPts(page, w); if (!pp) return null;
    const cp = wallCtrl(page, w);
    const N = cp ? 10 : 1;
    for (let k = 0; k < N; k++) { const t = k / N; pts.push(wallAt(page, w, t)!); }
  }
  if (pts.length < 3) return null;
  pts.push([pts[0]![0], pts[0]![1]]);
  return pts;
}

export function pageToMP(page: Page): MultiPoly | null {
  const loops = findLoops(page); const rings: Ring[] = [];
  for (const lp of loops) { const r = loopRing(page, lp); if (r) rings.push(r); }
  if (!rings.length) return null;
  // en buyuk ring dis, digerleri delik (basit yaklasim: alana gore)
  rings.sort((a, b) => Math.abs(area(a)) - Math.abs(area(b)));
  const outer = rings[rings.length - 1]!; const holes = rings.slice(0, -1);
  return [[outer, ...holes]];
}
function area(r: Ring) { let a = 0; for (let i = 0; i < r.length - 1; i++) { const p = r[i]!, q = r[i + 1]!; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }

export type BoolOp = "union" | "minus" | "xor";
export function applyBool(pageA: Page, pageB: Page, op: BoolOp): MultiPoly | null {
  const a = pageToMP(pageA), b = pageToMP(pageB);
  if (!a || !b) return null;
  try {
    const A = a as unknown as Parameters<typeof polygonClipping.union>[0], B = b as unknown as Parameters<typeof polygonClipping.union>[0];
    if (op === "union") return polygonClipping.union(A, B) as unknown as MultiPoly;
    if (op === "minus") return polygonClipping.difference(A, B) as unknown as MultiPoly;
    return polygonClipping.xor(A, B) as unknown as MultiPoly;
  } catch { return null; }
}

// MultiPoly -> nokta/duvar listesi (basit poly, delikler atilir; her dis ring kapali dongu)
export function mpToWalls(mp: MultiPoly, page: Page): { points: { id: string; x: number; y: number }[]; walls: Wall[] } {
  const points: { id: string; x: number; y: number }[] = []; const walls: Wall[] = [];
  const polys = mp as unknown as Pt[][][];
  for (const poly of polys) {
    const outer = poly[0] as unknown as Pt[] | undefined; if (!outer || outer.length < 4) continue;
    const r = outer.map((p) => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100] as Pt).slice(0, -1);
    if (r.length < 3) continue;
    // ayni yerde nokta birlestir
    const ids: string[] = r.map((p) => { const id = uid("n"); points.push({ id, x: p[0], y: p[1] }); return id; });
    for (let i = 0; i < ids.length; i++) walls.push({ id: uid("w"), a: ids[i]!, b: ids[(i + 1) % ids.length]! });
  }
  void page;
  return { points, walls };
}

// bir grup icindeki kapali donguler -> MultiPoly (dolgu icin); her noktada 2 duvar olmali
export function groupLoops(page: Page, gid: string): string[][] {
  const gw = page.walls.filter((w) => w.groupId === gid);
  const adj = new Map<string, string[]>();
  for (const w of gw) { if (!findPoint(page, w.a) || !findPoint(page, w.b)) continue; (adj.get(w.a) ?? adj.set(w.a, []).get(w.a)!).push(w.b); (adj.get(w.b) ?? adj.set(w.b, []).get(w.b)!).push(w.a); }
  const used = new Set<string>(); const loops: string[][] = [];
  for (const [start, nb] of adj) {
    if (nb.length !== 2 || used.has(start)) continue;
    const path: string[] = [start]; let prev = ""; let cur = start;
    while (true) {
      const ns = adj.get(cur) ?? []; const nxt = ns.find((n) => n !== prev) ?? "";
      if (!nxt || nxt === start || path.includes(nxt)) break;
      path.push(nxt); prev = cur; cur = nxt; used.add(cur);
    }
    if (path.length >= 3 && adj.get(path[path.length - 1]!)?.includes(start)) loops.push(path);
  }
  return loops;
}
export function groupMP(page: Page, gid: string): MultiPoly | null {
  const loops = groupLoops(page, gid); if (!loops.length) return null;
  const gw = page.walls.filter((w) => w.groupId === gid);
  const rings: Ring[] = [];
  for (const lp of loops) {
    const pts: Pt[] = [];
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b2 = lp[(i + 1) % lp.length]!;
      const w = gw.find((x) => (x.a === a && x.b === b2) || (x.a === b2 && x.b === a)); if (!w) { pts.length = 0; break; }
      const cp = wallCtrl(page, w); const N = cp ? 10 : 1;
      for (let k = 0; k < N; k++) pts.push(wallAt(page, w, k / N)!);
    }
    if (pts.length < 3) continue; pts.push([pts[0]![0], pts[0]![1]]); rings.push(pts);
  }
  if (!rings.length) return null;
  rings.sort((a, b) => Math.abs(area(a)) - Math.abs(area(b)));
  return [[rings[rings.length - 1]!, ...rings.slice(0, -1)]];
}

// SECIM TABANLI BOOLEAN: secili duvarlardan kapali donguleri bul (her noktada 2 secili duvar), MP uret
export function selectedLoops(page: Page, selWalls: Set<string>): string[][] {
  const walls = page.walls.filter((w) => selWalls.has(w.id));
  const adj = new Map<string, string[]>();
  for (const w of walls) { if (!findPoint(page, w.a) || !findPoint(page, w.b)) continue; (adj.get(w.a) ?? adj.set(w.a, []).get(w.a)!).push(w.b); (adj.get(w.b) ?? adj.set(w.b, []).get(w.b)!).push(w.a); }
  const used = new Set<string>(); const loops: string[][] = [];
  for (const [start, nb] of adj) {
    if (nb.length !== 2 || used.has(start)) continue;
    const path: string[] = [start]; let prev = ""; let cur = start;
    while (true) {
      const ns = adj.get(cur) ?? []; const nxt = ns.find((n) => n !== prev) ?? "";
      if (!nxt || nxt === start || path.includes(nxt)) break;
      path.push(nxt); prev = cur; cur = nxt; used.add(cur);
    }
    if (path.length >= 3 && adj.get(path[path.length - 1]!)?.includes(start)) loops.push(path);
  }
  return loops;
}
// dongu -> MultiPoly (loopRing ile), donguler -> tek dilim listesi
export function loopsToMP(page: Page, loops: string[][]): MultiPoly {
  const out: Pt[][][] = [];
  for (const lp of loops) { const r = loopRing(page, lp); if (r) out.push([r]); }
  return out as unknown as MultiPoly;
}
// secim tabanli islem: >=2 dongu gerek; op: union / minus (ilk - kalanlar) / xor (kesistir kismen)
export function boolSelected(page: Page, selWalls: Set<string>, op: BoolOp): MultiPoly | null {
  const loops = selectedLoops(page, selWalls);
  if (loops.length < 2) return null;
  const mps = loops.map((lp) => { const r = loopRing(page, lp); return r ? [[r]] : null; }).filter((x): x is Pt[][][] => !!x);
  if (mps.length < 2) return null;
  try {
    const cast = (m: Pt[][][]) => m as unknown as Parameters<typeof polygonClipping.union>[0];
    if (op === "union") return polygonClipping.union(cast(mps[0]!), ...mps.slice(1).map(cast)) as unknown as MultiPoly;
    if (op === "minus") return polygonClipping.difference(cast(mps[0]!), ...mps.slice(1).map(cast)) as unknown as MultiPoly;
    // xor: ilk iki + kalanlar xors; "kesistir" icin intersection
    return polygonClipping.intersection(cast(mps[0]!), ...mps.slice(1).map(cast)) as unknown as MultiPoly;
  } catch { return null; }
}

// tiklanan duvarin ait oldugu kapali donguyu bul (tum duvarlar uzerinden: her noktada 2 duvar olan bilesen)
export function loopContainingWall(page: Page, wallId: string): { walls: Set<string>; pts: Set<string> } | null {
  const startW = page.walls.find((w) => w.id === wallId); if (!startW) return null;
  // sadece bu duvarin bulundugu bilesen uzerinde dongu ara (sayfa genelindeki tum donguler)
  const all = findLoops(page);
  for (const lp of all) {
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      if (w && w.id === wallId) {
        const walls = new Set<string>(), pts = new Set<string>(lp);
        for (let k = 0; k < lp.length; k++) {
          const p1 = lp[k]!, p2 = lp[(k + 1) % lp.length]!;
          const ww = page.walls.find((x) => (x.a === p1 && x.b === p2) || (x.a === p2 && x.b === p1));
          if (ww) walls.add(ww.id);
        }
        return { walls, pts };
      }
    }
  }
  return null;
}

// bir duvara bagli TUM duvarlar (connected component) + acik uc noktalari
export function componentOfWall(page: Page, wallId: string): { walls: Set<string>; openEnds: string[] } | null {
  const w0 = page.walls.find((w) => w.id === wallId); if (!w0) return null;
  const adj = new Map<string, { id: string; other: string }[]>();
  for (const w of page.walls) {
    (adj.get(w.a) ?? adj.set(w.a, []).get(w.a)!).push({ id: w.id, other: w.b });
    (adj.get(w.b) ?? adj.set(w.b, []).get(w.b)!).push({ id: w.id, other: w.a });
  }
  const seen = new Set<string>([wallId]); const stack = [wallId]; const walls = new Set<string>([wallId]); const nodes = new Set<string>([w0.a, w0.b]);
  while (stack.length) {
    const cur = stack.pop()!; const w = page.walls.find((x) => x.id === cur)!;
    for (const n of [w.a, w.b]) {
      nodes.add(n);
      for (const e of adj.get(n) ?? []) { if (!seen.has(e.id)) { seen.add(e.id); walls.add(e.id); stack.push(e.id); } }
    }
  }
  const deg = new Map<string, number>();
  for (const wid of walls) { const w = page.walls.find((x) => x.id === wid)!; deg.set(w.a, (deg.get(w.a) ?? 0) + 1); deg.set(w.b, (deg.get(w.b) ?? 0) + 1); }
  const openEnds = [...nodes].filter((n) => (deg.get(n) ?? 0) === 1);
  return { walls, openEnds };
}
// secili duvarlarin bilesenleri; acik uclari kapatmak icin eklenecek duvarlar (uç id ciftleri)
export function closeWallsFor(selWalls: Set<string>): Set<string> { return selWalls; }
export function componentsOfSelection(page: Page, selWalls: Set<string>): { walls: Set<string>; openEnds: string[] }[] {
  const out: { walls: Set<string>; openEnds: string[] }[] = [];
  const done = new Set<string>();
  for (const wid of selWalls) {
    if (done.has(wid)) continue;
    const c = componentOfWall(page, wid); if (!c) continue;
    // bilesenin secim disi duvarlari varsa: secilen alt kume uzerinden calis
    const sub = new Set<string>();
    for (const w of c.walls) if (selWalls.has(w)) { sub.add(w); done.add(w); }
    // alt kume uzerinde acik uclari bul
    const deg = new Map<string, number>();
    for (const wid2 of sub) { const w = page.walls.find((x) => x.id === wid2)!; deg.set(w.a, (deg.get(w.a) ?? 0) + 1); deg.set(w.b, (deg.get(w.b) ?? 0) + 1); }
    const openEnds = [...deg.keys()].filter((n) => (deg.get(n) ?? 0) === 1);
    out.push({ walls: sub, openEnds });
  }
  return out;
}

// icine tiklama: x,y bir kapali dongunun icinde mi (point-in-polygon); donguyu duvarlariyla dondur
export function shapeAtPoint(page: Page, x: number, y: number): Set<string> | null {
  const loops = findLoops(page);
  const walls = new Set<string>();
  for (const lp of loops) {
    const ring = loopRing(page, lp); if (!ring) continue;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i]![0], yi = ring[i]![1], xj = ring[j]![0], yj = ring[j]![1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    if (inside) for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b2 = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((q) => (q.a === a && q.b === b2) || (q.a === b2 && q.b === a));
      if (w) walls.add(w.id);
    }
  }
  return walls.size ? walls : null;
}

// ---- OTOMATİK BİRLEŞTİRME (kesişen şekiller parçalanır) ----
// verilen duvarları içeren kapalı döngü ile KESİŞEN diğer kapalı döngüleri bul (alan kesişimi > 0)
export function overlappingLoopWalls(page: Page, seedWalls: Set<string>): Set<string> | null {
  const loops = findLoops(page);
  // seed duvarlarını içeren döngü(ler)
  const seeds: string[][] = [];
  for (const lp of loops) {
    let hit = false;
    for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
      if (w && seedWalls.has(w.id)) { hit = true; break; }
    }
    if (hit) seeds.push(lp);
  }
  if (!seeds.length) return null;
  const seedRings = seeds.map((lp) => loopRing(page, lp)).filter((r): r is Ring => !!r);
  if (!seedRings.length) return null;
  const seedMP = seedRings.map((r) => [[r]]) as unknown as Parameters<typeof polygonClipping.union>[0];
  const out = new Set<string>();
  for (const lp of loops) {
    if (seeds.includes(lp)) continue;
    const r = loopRing(page, lp); if (!r) continue;
    let inter: unknown;
    try { inter = polygonClipping.intersection(seedMP, [[r]] as unknown as Parameters<typeof polygonClipping.union>[0]); } catch { continue; }
    // intersection bos mu? (alan > 0)
    const polys = inter as unknown as Pt[][][];
    let areaSum = 0;
    for (const poly of polys ?? []) for (const ring of poly ?? []) { if ((ring?.length ?? 0) >= 4) areaSum += Math.abs(area(ring)); }
    if (areaSum > 1) {
      for (let i = 0; i < lp.length; i++) {
        const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
        const w = page.walls.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
        if (w) out.add(w.id);
      }
    }
  }
  if (!out.size) return null;
  // seed duvarları + kesişenler
  for (const s of seedWalls) out.add(s);
  return out;
}
