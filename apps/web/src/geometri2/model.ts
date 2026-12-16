// geometri2/model.ts - SVG Editor veri modeli (tek belge: sayfalar + katmanlar + sekiller + grid)
export type Pt = [number, number];
export type Look = "dolu" | "cizgi";
export type ShapeType = "rect" | "circle" | "poly" | "line";

export type Shape = {
  id: string;
  kind: ShapeType;
  // rect: x,y,w,h | circle: cx,cy,r | poly/line: pts
  x?: number; y?: number; w?: number; h?: number;
  cx?: number; cy?: number; r?: number;
  pts?: Pt[];
  closed?: boolean;
  corners?: number[];            // nokta basina yuvarlatma yaricapi (0/undefined = kose)
  kinks?: { out?: Pt; in?: Pt }[]; // nokta basina bezier kolu (mutlak konum): out = bu noktadan cikan, in = diger ucun kolu

  // stil
  fill: string | null;       // null = dolgu yok
  stroke: string | null;     // null = cizgi yok
  sw: number;                // cizgi kalinligi (px)
  opacity: number;           // 0.05..1 (5% adim)
  look: Look;                // dolu | cizgi (UI kisayolu; fill/stroke'u turetir)
  // katman
  layer: string;
  locked?: boolean;
  hidden?: boolean;
  name?: string;
};

export type Layer = { id: string; name: string; locked: boolean; hidden: boolean };
export type Grid = { on: boolean; cellW: number; cellH: number; snap: boolean; color: string; alpha: number };
export type Page = {
  id: string; name: string;
  x: number; y: number; w: number; h: number;   // dunya koordinatinda sayfa dikdortgeni
  bg: "black" | "white";
  shapes: Shape[];
  layers: Layer[];
};
export type Doc = { pages: Page[]; activePage: string; grid: Grid; zoom: number };

export const ZOOM_MIN = 5, ZOOM_MAX = 100, ZOOM_STEP = 5;
export const ZOOMS: number[] = [];
for (let z = ZOOM_MIN; z <= ZOOM_MAX; z += ZOOM_STEP) ZOOMS.push(z);

let n = 0;
export const uid = (p = "s") => p + Date.now().toString(36) + (n++).toString(36);
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

export const DEFAULT_GRID: Grid = { on: true, cellW: 1, cellH: 1, snap: true, color: "#ffffff", alpha: 0.16 };
export const DEFAULT_LAYER = (i = 1): Layer => ({ id: "L" + i, name: `Katman ${i}`, locked: false, hidden: false });

export function newPage(i: number, x = 0, y = 0): Page {
  return { id: uid("p"), name: `Sayfa ${i}`, x, y, w: 1920, h: 1080, bg: "black", shapes: [], layers: [DEFAULT_LAYER(1)] };
}
export function newDoc(): Doc {
  const p = newPage(1);
  return { pages: [p], activePage: p.id, grid: { ...DEFAULT_GRID }, zoom: 40 };
}

// ---- sekil geometrisi ----
export function sBBox(s: Shape) {
  if (s.kind === "circle") return { x: (s.cx ?? 0) - (s.r ?? 0), y: (s.cy ?? 0) - (s.r ?? 0), w: (s.r ?? 0) * 2, h: (s.r ?? 0) * 2 };
  if (s.kind === "rect") { const x = s.x ?? 0, y = s.y ?? 0, w = s.w ?? 0, h = s.h ?? 0; return { x: Math.min(x, x + w), y: Math.min(y, y + h), w: Math.abs(w), h: Math.abs(h) }; }
  const pts = s.pts ?? [];
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export function groupBBox(items: Shape[]) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of items) { const b = sBBox(s); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export function pointInPoly(x: number, y: number, pts: Pt[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!, b = pts[j]!;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
export function distToSeg(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
export function pointInShape(s: Shape, x: number, y: number) {
  if (s.kind === "circle") return Math.hypot(x - (s.cx ?? 0), y - (s.cy ?? 0)) <= (s.r ?? 0);
  if (s.kind === "rect") { const b = sBBox(s); return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }
  if (s.kind === "poly" && s.closed && s.pts) return pointInPoly(x, y, s.pts);
  return false;
}
export function strokeDistance(s: Shape, x: number, y: number) {
  if (s.kind === "circle") return Math.abs(Math.hypot(x - (s.cx ?? 0), y - (s.cy ?? 0)) - (s.r ?? 0));
  if (s.kind === "rect") {
    const b = sBBox(s), x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h;
    return Math.min(distToSeg(x, y, x0, y0, x1, y0), distToSeg(x, y, x1, y0, x1, y1), distToSeg(x, y, x1, y1, x0, y1), distToSeg(x, y, x0, y1, x0, y0));
  }
  const pts = s.pts ?? [];
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) { const a = pts[i]!, b = pts[i + 1]!; d = Math.min(d, distToSeg(x, y, a[0], a[1], b[0], b[1])); }
  if (s.kind === "poly" && s.closed && pts.length > 2) { const a = pts[pts.length - 1]!, b = pts[0]!; d = Math.min(d, distToSeg(x, y, a[0], a[1], b[0], b[1])); }
  return d;
}
// sekil yolu (SVG benzeri) - render ve hit-test ayni kullanir
export function tracePath(c: CanvasRenderingContext2D, s: Shape) {
  c.beginPath();
  if (s.kind === "circle") { c.ellipse(s.cx ?? 0, s.cy ?? 0, Math.abs(s.r ?? 0), Math.abs(s.r ?? 0), 0, 0, Math.PI * 2); return; }
  if (s.kind === "rect") { const b = sBBox(s); c.rect(b.x, b.y, b.w, b.h); return; }
  const pts = s.pts ?? [];
  if (!pts.length) return;
  const closed = s.kind === "poly" && s.closed;
  const n = pts.length;
  const cr = s.corners ?? [];
  const kk = s.kinks ?? [];
  const segCnt = closed ? n : n - 1;
  // her köşe için giriş/çıkış kesim noktaları (yarıçap): yay = [prevDir kesim, köşe ctrl, nextDir kesim]
  // bezier kolu varsa: segment i: A.out -> B.in (yoksa köşe noktası)
  type Seg = { from: Pt; c1?: Pt; c2?: Pt; to: Pt };
  // kesim noktaları: köşe i'de r>0 ise gelen kenar üzerinde 1 nokta, giden kenar üzerinde 1 nokta
  const cutIn: Pt[] = [], cutOut: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const P = pts[i]!; const r = Math.min(cr[i] ?? 0, 1e9);
    if (!r) { cutIn[i] = P; cutOut[i] = P; continue; }
    const hasPrev = closed || i > 0, hasNext = closed || i < n - 1;
    const A = hasPrev ? pts[(i - 1 + n) % n]! : P;
    const B = hasNext ? pts[(i + 1) % n]! : P;
    const l1 = Math.hypot(P[0] - A[0], P[1] - A[1]) || 1, l2 = Math.hypot(B[0] - P[0], B[1] - P[1]) || 1;
    const t1 = Math.min(r, l1 / 2), t2 = Math.min(r, l2 / 2);
    cutIn[i] = hasPrev ? [P[0] - ((P[0] - A[0]) / l1) * t1, P[1] - ((P[1] - A[1]) / l1) * t1] : P;
    cutOut[i] = hasNext ? [P[0] + ((B[0] - P[0]) / l2) * t2, P[1] + ((B[1] - P[1]) / l2) * t2] : P;
  }
  // başlangıç
  const s0 = cutOut[0]!;
  c.moveTo(s0[0], s0[1]);
  for (let i = 0; i < segCnt; i++) {
    const j = (i + 1) % n;
    const A = pts[i]!, B = pts[j]!;
    const from = cutOut[i]!, to = cutIn[j]!;
    const out = kk[i]?.out, inn = kk[j]?.in;
    if (out || inn) c.bezierCurveTo((out ?? from)[0], (out ?? from)[1], (inn ?? to)[0], (inn ?? to)[1], to[0], to[1]);
    else c.lineTo(to[0], to[1]);
    // j köşesinde yuvarlatma varsa: cutIn -> köşe -> cutOut (quadratic)
    const rj = cr[j] ?? 0;
    if (rj) c.quadraticCurveTo(B[0], B[1], cutOut[j]![0], cutOut[j]![1]);
  }
  if (closed) c.closePath();
}
// ---- poly / line duzenleme yardimcilari ----
// kenar orta noktalari (tut-surukle => duvari buk)
export function edgeMids(s: Shape): Handle[] {
  const pts = s.pts ?? []; const out: Handle[] = [];
  const n = s.kind === "poly" && s.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < Math.max(0, n); i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    out.push({ h: "e" + i, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 });
  }
  return out;
}
export function vertexHandles(s: Shape): Handle[] {
  return (s.pts ?? []).map((p, i) => ({ h: "v" + i, x: p[0], y: p[1] }));
}
// kenar i'ye yeni nokta ekle (ortadan bukulur)
export function insertPoint(s: Shape, edge: number, x: number, y: number) {
  const pts = (s.pts ?? []).map((p) => [p[0], p[1]] as Pt);
  const n = s.kind === "poly" && s.closed ? pts.length : pts.length - 1;
  const i = ((edge % n) + n) % n;
  pts.splice(i + 1, 0, [x, y]);
  s.pts = pts;
}
// kose yumusat: nokta ve komsulari arasinda yuvarlatilmis noktalar uret (Chaikin benzeri)
export function smoothVertex(s: Shape, idx: number, k = 0.25) {
  const pts = (s.pts ?? []).map((p) => [p[0], p[1]] as Pt);
  const n = pts.length; if (n < 3) return;
  const i = ((idx % n) + n) % n;
  const P = pts[i]!, A = pts[(i - 1 + n) % n]!, B = pts[(i + 1) % n]!;
  const a: Pt = [P[0] + (A[0] - P[0]) * k, P[1] + (A[1] - P[1]) * k];
  const b: Pt = [P[0] + (B[0] - P[0]) * k, P[1] + (B[1] - P[1]) * k];
  // P'yi degistir: a, P, b -> a, P, b (P yumusak gecis noktasi)
  pts[i] = P;
  pts.splice(i, 0, a);
  pts.splice(i + 2, 0, b);
  s.pts = pts.map((q) => [Math.round(q[0]), Math.round(q[1])] as Pt);
}
// RDP sadeleştirme (nokta sayisini makul tutmak icin)
function rdp(points: Pt[], eps: number): Pt[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length); keep[0] = 1; keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let maxD = -1, idx = -1;
    const ax = points[a]![0], ay = points[a]![1], bx = points[b]![0], by = points[b]![1];
    for (let i = a + 1; i < b; i++) {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      let t = l2 ? ((points[i]![0] - ax) * dx + (points[i]![1] - ay) * dy) / l2 : 0;
      t = clamp(t, 0, 1);
      const d = Math.hypot(points[i]![0] - (ax + t * dx), points[i]![1] - (ay + t * dy));
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > eps && idx !== -1) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  const out: Pt[] = []; for (let i = 0; i < points.length; i++) if (keep[i]) out.push(points[i]!);
  return out;
}
// tum sekli yumusat: kapali egriler icin dongu Chaikin (4 gecis) -> yumusak egriler; acik hatlar icin 2 gecis
export function smoothAll(s: Shape, k = 0.25): Shape {
  let pts = (s.pts ?? []).map((p) => [p[0], p[1]] as Pt);
  if (pts.length < 3) return s;
  const closed = s.kind === "poly" && s.closed;
  const passes = closed ? 4 : 2;
  for (let pass = 0; pass < passes; pass++) {
    const out: Pt[] = [];
    const n = pts.length;
    const m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const A = pts[i]!, B = pts[(i + 1) % n]!;
      out.push([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k]);
      out.push([B[0] + (A[0] - B[0]) * k, B[1] + (A[1] - B[1]) * k]);
    }
    if (!closed) { out.unshift(pts[0]!); out.push(pts[n - 1]!); }
    pts = out;
  }
  // nokta sayisini makul tut (edit tutamac sayisi icin): RDP ile sadeleştir
  const eps = Math.max(0.3, Math.min(sBBox({ ...s, pts } as Shape).w, sBBox({ ...s, pts } as Shape).h) * 0.0015);
  if (closed) {
    const ring = [...pts, pts[0]!];
    const simp = rdp(ring, eps); simp.pop();
    if (simp.length >= 3) pts = simp;
  } else {
    pts = rdp(pts, eps);
  }
  const cp = clone(s); cp.pts = pts.map((q) => [Math.round(q[0]), Math.round(q[1])] as Pt); return cp;
}
// rect/circle -> poly (dikdortgen koseleri; daire 24 noktali)
export function toPoly(s: Shape, k = 0.22): Shape {
  if (s.kind === "poly" || s.kind === "line") return smoothAll(s, k);
  if (s.kind === "rect") {
    const b = sBBox(s);
    const q: Shape = { ...clone(s), kind: "poly", closed: true, x: undefined, y: undefined, w: undefined, h: undefined, pts: [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]] } as Shape;
    return smoothAll(q, k);
  }
  if (s.kind === "circle") {
    const p: Pt[] = []; const N = 24; const cx = s.cx ?? 0, cy = s.cy ?? 0, r = s.r ?? 0;
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    return { ...clone(s), kind: "poly", closed: true, cx: undefined, cy: undefined, r: undefined, pts: p } as Shape;
  }
  return s;
}
export function shapeLabel(s: Shape) {
  return ({ rect: "Dikdörtgen", circle: "Daire", poly: s.closed ? "Çokgen" : "Yol", line: "Çizgi" } as const)[s.kind] ?? "Şekil";
}
export function moveShape(s: Shape, dx: number, dy: number) {
  if (s.kind === "rect") { s.x = (s.x ?? 0) + dx; s.y = (s.y ?? 0) + dy; }
  else if (s.kind === "circle") { s.cx = (s.cx ?? 0) + dx; s.cy = (s.cy ?? 0) + dy; }
  else s.pts = (s.pts ?? []).map((p) => [p[0] + dx, p[1] + dy]);
}
// ---- handle'lar ----
export type Handle = { h: string; x: number; y: number };
export function boxHandles(b: { x: number; y: number; w: number; h: number }): Handle[] {
  const { x, y, w, h } = b, mx = x + w / 2, my = y + h / 2;
  return [
    { h: "nw", x, y }, { h: "n", x: mx, y }, { h: "ne", x: x + w, y }, { h: "e", x: x + w, y: my },
    { h: "se", x: x + w, y: y + h }, { h: "s", x: mx, y: y + h }, { h: "sw", x, y: y + h }, { h: "w", x, y: my },
  ];
}
export function handlesFor(sel: Shape[], b: { x: number; y: number; w: number; h: number }): Handle[] {
  if (sel.length === 1) {
    const s = sel[0]!;
    if (s.kind === "circle") return [{ h: "e", x: (s.cx ?? 0) + (s.r ?? 0), y: s.cy ?? 0 }, { h: "w", x: (s.cx ?? 0) - (s.r ?? 0), y: s.cy ?? 0 }, { h: "n", x: s.cx ?? 0, y: (s.cy ?? 0) - (s.r ?? 0) }, { h: "s", x: s.cx ?? 0, y: (s.cy ?? 0) + (s.r ?? 0) }];
    if (s.kind === "rect") return boxHandles(sBBox(s));
    if ((s.pts?.length ?? 0) <= 12) return (s.pts ?? []).map((p, i) => ({ h: "v" + i, x: p[0], y: p[1] }));
  }
  return boxHandles(b);
}
export function resizeBox(b: { x: number; y: number; w: number; h: number }, handle: string, wx: number, wy: number, kare: boolean) {
  let x0 = b.x, x1 = b.x + b.w, y0 = b.y, y1 = b.y + b.h;
  if (handle.includes("w")) x0 = wx;
  if (handle.includes("e")) x1 = wx;
  if (handle.includes("n")) y0 = wy;
  if (handle.includes("s")) y1 = wy;
  if (kare && handle.length === 2) {
    const m = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    if (handle.includes("w")) x0 = x1 - m; else x1 = x0 + m;
    if (handle.includes("n")) y0 = y1 - m; else y1 = y0 + m;
  }
  return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
}
export function scaleShape(s: Shape, ob: { x: number; y: number; w: number; h: number }, nb: { x: number; y: number; w: number; h: number }) {
  const sx = nb.w / Math.max(1e-6, ob.w), sy = nb.h / Math.max(1e-6, ob.h);
  const mp = (x: number, y: number): Pt => [nb.x + (x - ob.x) * sx, nb.y + (y - ob.y) * sy];
  if (s.kind === "rect") {
    const b = sBBox(s); const a = mp(b.x, b.y), c = mp(b.x + b.w, b.y + b.h);
    s.x = Math.min(a[0], c[0]); s.y = Math.min(a[1], c[1]); s.w = Math.abs(c[0] - a[0]); s.h = Math.abs(c[1] - a[1]);
  } else if (s.kind === "circle") {
    const c = mp(s.cx ?? 0, s.cy ?? 0); s.cx = c[0]; s.cy = c[1]; s.r = Math.max(0.01, (s.r ?? 0) * ((Math.abs(sx) + Math.abs(sy)) / 2));
  } else s.pts = (s.pts ?? []).map((p) => mp(p[0], p[1]));
}
