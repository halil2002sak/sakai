// geometri2/boolean.ts - boolean islemler (birlestir / cikar / kesisim) - polygon-clipping
import polygonClipping from "polygon-clipping";
import type { Pt, Shape } from "./model";
import { r2, sBBox, uid } from "./model";

type Ring = Pt[];
type Poly = { outer: Ring; holes: Ring[] };
type MultiPoly = Ring[][];

function closeRing(pts: Pt[]): Ring {
  const r = pts.map((p) => [p[0], p[1]] as Pt);
  if (r.length && (r[0]![0] !== r[r.length - 1]![0] || r[0]![1] !== r[r.length - 1]![1])) r.push([r[0]![0], r[0]![1]]);
  return r;
}
export function shapeToMP(s: Shape): MultiPoly | null {
  if (s.kind === "rect") {
    const b = sBBox(s);
    return [[[[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h], [b.x, b.y]]]];
  }
  if (s.kind === "circle") {
    const N = Math.max(48, Math.min(240, Math.round((Math.PI * 2 * (s.r ?? 0)) / 4)));
    const ring: Ring = [];
    for (let i = 0; i <= N; i++) { const a = ((i % N) / N) * Math.PI * 2; ring.push([(s.cx ?? 0) + Math.cos(a) * (s.r ?? 0), (s.cy ?? 0) + Math.sin(a) * (s.r ?? 0)]); }
    return [[ring]];
  }
  if (s.kind === "poly" && s.closed && (s.pts?.length ?? 0) >= 3) return [[closeRing(s.pts!)]];
  if (s.kind === "line" && (s.pts?.length ?? 0) >= 2) {
    // cizgiyi cok ince bir dikdortgene cevir (boolean icin)
    const [a, b] = [s.pts![0]!, s.pts![1]!];
    const th = Math.max(0.5, (s.sw || 1) / 2);
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
    const nx = (-dy / l) * th, ny = (dx / l) * th;
    return [[closeRing([[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]])]];
  }
  return null;
}
function polyArea(pts: Pt[]) { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i]!, q = pts[(i + 1) % pts.length]!; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; }
function mpToShapes(mp: MultiPoly, style: Pick<Shape, "fill" | "stroke" | "sw" | "opacity" | "look" | "layer">): Shape[] {
  // polygon-clipping cikti: MultiPolygon = [Polygon] ; Polygon = [Ring (dis), ...delikler] ; Ring = [Pt, ...]
  // Yani dis ring = mp[i][0] ; noktalar = dis ring'in elemanlari.
  const out: Shape[] = [];
  const arr = mp as unknown as { rings: Pt[][] }[];
  for (const poly of arr as unknown as Pt[][]) {
    const outer = poly[0] as unknown as Pt[] | undefined;
    if (!outer || outer.length < 4) continue;
    const pts: Pt[] = outer.slice(0, -1).map((p) => [r2(p[0]), r2(p[1])]);
    if (pts.length < 3 || polyArea(pts) < 0.5) continue;
    out.push({ id: uid("s"), kind: "poly", closed: true, pts, ...style, name: "Bileşik" });
  }
  void arr;
  return out;
}

export type BoolOp = "union" | "difference" | "intersection" | "xor";
export function applyBool(shapes: Shape[], op: BoolOp): Shape[] {
  const mps = shapes.map(shapeToMP).filter((m): m is MultiPoly => !!m);
  if (mps.length < 2) return shapes;
  let res: MultiPoly;
  try {
    const a = mps[0]!, b = mps[1]!;
    if (op === "union") res = polygonClipping.union(a as never, ...(mps.slice(1) as never[])) as unknown as MultiPoly;
    else if (op === "difference") res = polygonClipping.difference(a as never, ...(mps.slice(1) as never[])) as unknown as MultiPoly;
    else if (op === "intersection") res = polygonClipping.intersection(a as never, ...(mps.slice(1) as never[])) as unknown as MultiPoly;
    else { const u = polygonClipping.union(a as never, ...(mps.slice(1) as never[])) as unknown as MultiPoly; const i = polygonClipping.intersection(a as never, ...(mps.slice(1) as never[])) as unknown as MultiPoly; res = polygonClipping.difference(u as never, i as never) as unknown as MultiPoly; }
    void b;
  } catch { return shapes; }
  const base = shapes[0]!;
  const st = { fill: base.fill, stroke: base.stroke, sw: base.sw, opacity: base.opacity, look: base.look, layer: base.layer };
  return mpToShapes(res, st);
}
