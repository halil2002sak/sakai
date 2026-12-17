// geometri4/core/split.ts - KESİŞİM NOKTALARI: çizgiler birbirini kestiğinde duvarları orada böl (X → 4 parça)
import type { Page, Point, Wall, Pt } from "./model";
import { curveAt, curveClosest, findPoint, uid } from "./model";


/** Quadratic bezier'i t∈(0,1) noktasında iki parçaya böl (de Casteljau):
 *  dönüş: sol (a→q) kontrol noktası C1, sağ (q→b) kontrol noktası C2. */
export function splitCtrl(a: Pt, ctrl: Pt, b: Pt, t: number): { c1: Pt; c2: Pt } {
  const lerp = (p: Pt, q: Pt, u: number): Pt => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
  const m1 = lerp(a, ctrl, t), m2 = lerp(ctrl, b, t);
  return { c1: m1, c2: m2 };
}

/** İki doğru parçasının kesişimi (t,u ∈ [0,1]) — yalnız düz duvarlar için. */
function segIntersect(p1: Point, p2: Point, p3: Point, p4: Point): { t: number; u: number; x: number; y: number } | null {
  const d1x = p2.x - p1.x, d1y = p2.y - p1.y, d2x = p4.x - p3.x, d2y = p4.y - p3.y;
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) < 1e-9) return null; // paralel
  const t = ((p3.x - p1.x) * d2y - (p3.y - p1.y) * d2x) / den;
  const u = ((p3.x - p1.x) * d1y - (p3.y - p1.y) * d1x) / den;
  if (t <= 1e-4 || t >= 1 - 1e-4 || u <= 1e-4 || u >= 1 - 1e-4) return null; // uçta değil, ortada
  const x = p1.x + d1x * t, y = p1.y + d1y * t;
  return { t, u, x, y };
}

type Split = { t: number; x: number; y: number };

/** Bir duvarın tüm diğer duvarlarla kesişim parametreleri (t ∈ (0,1)) — düz segment veya eğri örnekleme. */
function splitsFor(pg: Page, w: Wall, a: Point, b: Point, all: Page["walls"]): Split[] {
  const out: Split[] = [];
  const N = w.ctrl ? 48 : 1;
  // eğriyi küçük segmentlere böl, her segmenti diğer duvarların segmentleriyle kesiştir
  const path: { x: number; y: number; t: number }[] = [];
  for (let i = 0; i <= N; i++) { const t = i / N; const p = curveAt(a, b, w.ctrl, t); path.push({ x: p[0], y: p[1], t }); }
  for (let k = 0; k < N; k++) {
    const s0 = path[k]!, s1 = path[k + 1]!;
    const p1 = { id: "", x: s0.x, y: s0.y } as Point, p2 = { id: "", x: s1.x, y: s1.y } as Point;
    for (const o of all) {
      if (o.id === w.id) continue;
      const oa = findPoint(pg, o.a), ob = findPoint(pg, o.b); if (!oa || !ob) continue;
      const M = o.ctrl ? 48 : 1;
      for (let m = 0; m < M; m++) {
        const q0 = curveAt(oa, ob, o.ctrl, m / M), q1 = curveAt(oa, ob, o.ctrl, (m + 1) / M);
        const p3 = { id: "", x: q0[0], y: q0[1] } as Point, p4 = { id: "", x: q1[0], y: q1[1] } as Point;
        const hit = segIntersect(p1, p2, p3, p4);
        if (hit) {
          const t = s0.t + (s1.t - s0.t) * hit.t;
          if (t > 1e-4 && t < 1 - 1e-4) out.push({ t, x: hit.x, y: hit.y });
        }
      }
    }
  }
  // aynı kesişimleri birleştir (eğri örneklemesi aynı noktayı birden fazla kez bulabilir)
  out.sort((p, q) => p.t - q.t);
  const merged: Split[] = [];
  for (const s of out) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(prev.t - s.t) < 1e-3) continue;
    merged.push(s);
  }
  return merged;
}

/**
 * Sayfadaki tüm kesişimleri çöz: kesişen duvarları kesişim noktalarında böler (yeni nokta + parçalar).
 * Değişiklik yoksa aynı sayfayı döndürür (referans eşitliği → undo/redraw gerekmez).
 * `onlyWallIds` verilirse sadece o duvarlar bölünür (yeni eklenen duvar için hızlı yol).
 */
export function splitCrossings(pg: Page, onlyWallIds?: Set<string>): Page {
  const walls = pg.walls;
  if (walls.length < 2) return pg;
  const targets = onlyWallIds ? walls.filter((w) => onlyWallIds.has(w.id)) : walls;
  // duvar → kesişim listesi (yalnız hedef duvarlar bölünecek; karşı duvarlar kendi kesişimini ayrıca hesaplar)
  const map = new Map<string, Split[]>();
  for (const w of targets) {
    const a = findPoint(pg, w.a), b = findPoint(pg, w.b); if (!a || !b) continue;
    const s = splitsFor(pg, w, a, b, walls);
    if (s.length) map.set(w.id, s);
  }
  if (!map.size) return pg;

  const points: Point[] = [...pg.points];
  const newWalls: Wall[] = [];
  const outWalls: Wall[] = [];
  // kesişim noktalarını var olan noktalarla eşleştir (aynı koordinat → yeni nokta yaratma)
  const ptAt = (x: number, y: number, layer?: string): Point => {
    const ex = points.find((q) => Math.hypot(q.x - x, q.y - y) <= 0.6);
    if (ex) return ex;
    const q: Point = { id: uid("n"), x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, ...(layer ? { layer } : {}) };
    points.push(q); return q;
  };

  for (const w of walls) {
    const sp = map.get(w.id);
    if (!sp || !sp.length) { outWalls.push(w); continue; }
    const a = findPoint(pg, w.a), b = findPoint(pg, w.b); if (!a || !b) { outWalls.push(w); continue; }
    // sırayla: a → kesişimler → b
    const chain: Point[] = [a];
    const bounds: Split[] = [];
    for (const s of sp) {
      const q = ptAt(s.x, s.y, w.layer);
      // aynı noktaya çok yakınsa atla
      const last = chain[chain.length - 1]!;
      if (Math.hypot(q.x - last.x, q.y - last.y) < 0.5) continue;
      if (Math.hypot(q.x - b.x, q.y - b.y) < 0.5) continue;
      chain.push(q); bounds.push(s);
    }
    chain.push(b);
    if (chain.length === 2) { outWalls.push(w); continue; }
    // parçalara böl: parça [t_i, t_{i+1}] aralığı; eğride ctrl de Casteljau ile KORUNUR (daire yayı yay kalır)
    const ts: number[] = [0, ...bounds.map((b2) => b2.t), 1];
    for (let i = 0; i < chain.length - 1; i++) {
      const p = chain[i]!, q = chain[i + 1]!;
      const t0 = ts[i] ?? 0, t1 = ts[i + 1] ?? 1;
      let ctrl: Pt | undefined;
      if (w.ctrl) {
        // orijinal eğrinin [t0,t1] alt parçası: önce t0'da böl → sağ parça, sonra sağ parçayı (t1-t0)/(1-t0) oranında böl → sol parça
        const A: Pt = [a.x, a.y], B: Pt = [b.x, b.y];
        const s1 = splitCtrl(A, w.ctrl, B, t0);           // t0 sol/sağ
        const Q0: Pt = curveAt(a, b, w.ctrl, t0), Q1: Pt = curveAt(a, b, w.ctrl, t1);
        const sub = t1 < 1 ? splitCtrl(Q0, s1.c2, B, (t1 - t0) / (1 - t0)) : null; // sağ parçadan [0, (t1-t0)/(1-t0)] → sol'un kontrolü
        ctrl = sub ? sub.c1 : s1.c2; // t1=1 ise sağ parçanın tamamı (kontrol = s1.c2)
      }
      outWalls.push({
        ...w, id: i === 0 ? w.id : uid("w"), a: p.id, b: q.id,
        ...(ctrl ? { ctrl } : { ctrl: undefined }),
      });
    }
  }
  void newWalls;
  // eğri bölünen duvarların parçaları ctrl'siz kalır; dokunulmayan duvarlar aynen korunur
  return { ...pg, points, walls: outWalls };
}

/** Duvarın bir noktasında yeni nokta oluşturup duvarı ikiye böl (silgiyle tıklanan kişi hariç). */
export function splitWallAt(pg: Page, w: Wall, x: number, y: number): { page: Page; pointId: string } | null {
  const a = findPoint(pg, w.a), b = findPoint(pg, w.b); if (!a || !b) return null;
  // kesişim noktasında zaten nokta var mı?
  let q = pg.points.find((p) => Math.hypot(p.x - x, p.y - y) <= 0.6);
  const points = [...pg.points];
  if (!q) { q = { id: uid("n"), x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000, ...(w.layer ? { layer: w.layer } : {}) }; points.push(q); }
  let ctrl1: Pt | undefined, ctrl2: Pt | undefined;
  if (w.ctrl) { const cl = curveClosest(a, b, w.ctrl, x, y); const sp = splitCtrl([a.x, a.y], w.ctrl, [b.x, b.y], cl.t); ctrl1 = sp.c1; ctrl2 = sp.c2; }
  const q1: Wall = { ...w, id: w.id, a: w.a, b: q.id, ...(ctrl1 ? { ctrl: ctrl1 } : {}) };
  const q2: Wall = { ...w, id: uid("w"), a: q.id, b: w.b, ...(ctrl2 ? { ctrl: ctrl2 } : {}) };
  return { page: { ...pg, points, walls: pg.walls.flatMap((x2) => (x2.id === w.id ? [q1, q2] : [x2])) }, pointId: q.id };
}

void (null as unknown as Pt);
