// geometri3/model.ts - CAD çekirdeği: nokta + duvar nesneleri (kalem/silgi)
export type Pt = [number, number];

export type Layer = { id: string; name: string; visible: boolean; locked: boolean };
export type Point = { id: string; x: number; y: number; groupId?: string; layer?: string; selected?: boolean };
export type Wall = { id: string; a: string; b: string; bulge?: number; ctrl?: Pt; sw?: number; fill?: string; fillAlpha?: number; groupId?: string; layer?: string; selected?: boolean }; // ctrl: quadratic bezier kontrol noktasi (egim tutamaci); bulge: eski kayit uyumlulugu
export type Grid = { on: boolean; cellW: number; cellH: number; snap: boolean; guides: boolean; color: string; fine?: number; angle?: number }; // fine: hassas snap px (0/undefined = görünen grid) ; angle: yön kilidi açı adımı derece (0 = serbest)
export type GroupStyle = { fill?: string; fillAlpha?: number; hidden?: boolean };
export type Page = { id: string; name: string; x: number; y: number; w: number; h: number; bg: "black" | "white"; points: Point[]; walls: Wall[]; groupStyles?: Record<string, GroupStyle>; layers?: Layer[]; activeLayer?: string };
// world: tum sayfalar ayni sonsuz duzlemde x/y ile; nokta/duvar koordinatlari DUNYA koordinati (sayfa ofsetinden bagimsiz)
export type Doc = { pages: Page[]; activePage: string; grid: Grid; zoom: number; color: string; fillColor?: string; sw: number };

let seq = 0;
export const uid = (p = "o") => p + Date.now().toString(36) + (seq++).toString(36);
export const r2 = (v: number) => Math.round(v * 100) / 100;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

export const ZOOMS: number[] = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200, 250, 300, 400, 500, 600, 800, 1000, 1500, 2000, 3000, 4000];
export const DEFAULT_GRID: Grid = { on: true, cellW: 64, cellH: 64, snap: true, guides: false, color: "#ffffff", fine: 0, angle: 15 };
export function newLayer(i: number): Layer { return { id: uid("l"), name: `Katman ${i}`, visible: true, locked: false }; }
export function newPage(i: number, x = 0, y = 0): Page {
  // boş katman yok: katmanlar sayfadaki nesnelerden oluşur (her nesne bir katman)
  return { id: uid("p"), name: `Sayfa ${i}`, x, y, w: 1920, h: 1080, bg: "black", points: [], walls: [], layers: [], activeLayer: undefined };
}
// eski kayit uyumu: katman yoksa olustur, elemanlara aktif katmani ata
export function migratePage(p: Page): Page {
  let layers = p.layers ?? [];
  // boş (nesnesiz) katmanları at — "Katman 1" gibi boş katmanlar olmasın
  const used = new Set<string>();
  for (const q of p.points) if (q.layer) used.add(q.layer);
  for (const w of p.walls) if (w.layer) used.add(w.layer);
  layers = layers.filter((l) => used.has(l.id));
  // katmanı olmayan nesneleri tek bir "Katman"a topla (eski kayıtlar)
  const orphans = [...p.points, ...p.walls].some((x) => !x.layer || !layers.some((l) => l.id === x.layer));
  if (orphans) { const l = newLayer(1); layers = [...layers, l]; p = { ...p, points: p.points.map((q) => (layers.some((x) => x.id === q.layer) ? q : { ...q, layer: l.id })), walls: p.walls.map((w) => (layers.some((x) => x.id === w.layer) ? w : { ...w, layer: l.id })) }; }
  const activeLayer = p.activeLayer && layers.some((l) => l.id === p.activeLayer) ? p.activeLayer : layers[layers.length - 1]?.id;
  return { ...p, layers, activeLayer };
}
// gorunur + kilitli olmayan katmanlar: cizilir/secilebilir
export function layerOf(page: Page, id?: string): Layer | undefined { return page.layers?.find((l) => l.id === id) ?? page.layers?.[0]; }
export function isVisible(page: Page, id?: string) { const l = layerOf(page, id); return !l || l.visible; }
export function isLocked(page: Page, id?: string) { const l = layerOf(page, id); return !!l?.locked; }
export function visiblePoints(page: Page) { return page.points.filter((q) => isVisible(page, q.layer)); }
export function visibleWalls(page: Page) { return page.walls.filter((w) => isVisible(page, w.layer)); }
export function isGroupHidden(page: Page, gid?: string) { return !!gid && !!page.groupStyles?.[gid]?.hidden; }
export function selectablePoints(page: Page) { return page.points.filter((q) => isVisible(page, q.layer) && !isLocked(page, q.layer) && !isGroupHidden(page, q.groupId)); }
export function selectableWalls(page: Page) { return page.walls.filter((w) => isVisible(page, w.layer) && !isLocked(page, w.layer) && !isGroupHidden(page, w.groupId)); }
export function newDoc(): Doc {
  const p = newPage(1);
  return { pages: [p], activePage: p.id, grid: { ...DEFAULT_GRID }, zoom: 40, color: "#f1efe8", fillColor: "#4a7fc0", sw: 2 };
}
// nokta arama
export function findPoint(page: Page, id: string): Point | undefined { return page.points.find((p) => p.id === id); }
export function wallPts(page: Page, w: Wall): { a: Point; b: Point } | null {
  const a = findPoint(page, w.a), b = findPoint(page, w.b);
  return a && b ? { a, b } : null;
}
// duvar orta noktasi (bulge dahil) - egim tutamaci
// egim tutamacı konumu: ctrl varsa o; eski bulge varsa dik sapmadan; yoksa duvar ortası
export function wallMid(page: Page, w: Wall): Pt | null {
  const pp = wallPts(page, w); if (!pp) return null;
  if (w.ctrl) return [w.ctrl[0], w.ctrl[1]];
  const mx = (pp.a.x + pp.b.x) / 2, my = (pp.a.y + pp.b.y) / 2;
  if (!w.bulge) return [mx, my];
  const dx = pp.b.x - pp.a.x, dy = pp.b.y - pp.a.y, l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  return [mx + nx * w.bulge, my + ny * w.bulge];
}
// quadratic bezier kontrol noktasi: ctrl varsa ctrl; eski bulge varsa egri ortasi=mid olacak sekilde 2*mid - (a+b)/2
export function wallCtrl(page: Page, w: Wall): Pt | null {
  const pp = wallPts(page, w); if (!pp) return null;
  if (w.ctrl) return [w.ctrl[0], w.ctrl[1]];
  if (w.bulge) { const mid = wallMid(page, w)!; return [2 * mid[0] - (pp.a.x + pp.b.x) / 2, 2 * mid[1] - (pp.a.y + pp.b.y) / 2]; }
  return null;
}
// duvar noktasi: a->b arasindaki egri (quadratic: kontrol = egim noktasinin aynalisi)
export function wallPath(c: CanvasRenderingContext2D, page: Page, w: Wall) {
  const pp = wallPts(page, w); if (!pp) return;
  c.moveTo(pp.a.x, pp.a.y);
  const cp = wallCtrl(page, w);
  if (!cp) { c.lineTo(pp.b.x, pp.b.y); return; }
  c.quadraticCurveTo(cp[0], cp[1], pp.b.x, pp.b.y);
}
// noktaya en yakin nokta (dunya koordinati, tol)
export function nearestPoint(page: Page, x: number, y: number, tol: number): Point | null {
  let best: Point | null = null, bd = tol;
  for (const p of selectablePoints(page)) { const d = Math.hypot(p.x - x, p.y - y); if (d <= bd) { bd = d; best = p; } }
  return best;
}
// duvara en yakin nokta (ortalamada kenar) - duvar isabet
// quadratic bezier egrisine en yakin mesafe (gorunen cizgi = secilecek sey)
export function bezierDist(px: number, py: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) {
  let best = Infinity, bt = 0;
  const N = 16;
  for (let i = 0; i <= N; i++) {
    const t = i / N, u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const d = (x - px) * (x - px) + (y - py) * (y - py);
    if (d < best) { best = d; bt = t; }
  }
  // yerel rafine (ucgen arama)
  let lo = Math.max(0, bt - 1 / N), hi = Math.min(1, bt + 1 / N);
  for (let k = 0; k < 14; k++) {
    const t1 = lo + (hi - lo) / 3, t2 = hi - (hi - lo) / 3;
    const d1 = qDist(px, py, t1, x0, y0, cx, cy, x1, y1), d2 = qDist(px, py, t2, x0, y0, cx, cy, x1, y1);
    if (d1 < d2) hi = t2; else lo = t1;
  }
  return Math.sqrt(Math.min(best, qDist(px, py, (lo + hi) / 2, x0, y0, cx, cy, x1, y1)));
}
function qDist(px: number, py: number, t: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) {
  const u = 1 - t;
  const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
  return (x - px) * (x - px) + (y - py) * (y - py);
}
// duvar uzerindeki t parametresindeki nokta (quadratic bezier)
export function wallAt(page: Page, w: Wall, t: number): Pt | null {
  const pp = wallPts(page, w); if (!pp) return null;
  const cp = wallCtrl(page, w);
  if (!cp) return [pp.a.x + (pp.b.x - pp.a.x) * t, pp.a.y + (pp.b.y - pp.a.y) * t];
  const u = 1 - t;
  return [u * u * pp.a.x + 2 * u * t * cp[0] + t * t * pp.b.x, u * u * pp.a.y + 2 * u * t * cp[1] + t * t * pp.b.y];
}
// duvara en yakin nokta (gorunen egri uzerinde) - duvar isabet
export function nearestWall(page: Page, x: number, y: number, tol: number): Wall | null {
  let best: Wall | null = null, bd = tol;
  for (const w of selectableWalls(page)) {
    const pp = wallPts(page, w); if (!pp) continue;
    const cp = wallCtrl(page, w);
    const d = cp ? bezierDist(x, y, pp.a.x, pp.a.y, cp[0], cp[1], pp.b.x, pp.b.y) : segDist(x, y, pp.a.x, pp.a.y, pp.b.x, pp.b.y);
    if (d <= bd) { bd = d; best = w; }
  }
  return best;
}
// duvar uzerindeki en yakin noktanin t'si ve konumu (ekleme icin)
export function wallClosest(page: Page, w: Wall, x: number, y: number): { t: number; x: number; y: number } | null {
  const pp = wallPts(page, w); if (!pp) return null;
  const cp = wallCtrl(page, w);
  if (!cp) {
    const dx = pp.b.x - pp.a.x, dy = pp.b.y - pp.a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? clamp(((x - pp.a.x) * dx + (y - pp.a.y) * dy) / l2, 0, 1) : 0;
    return { t, x: pp.a.x + dx * t, y: pp.a.y + dy * t };
  }
  let bt = 0, bd = Infinity; const N = 32;
  for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t; const qx = u * u * pp.a.x + 2 * u * t * cp[0] + t * t * pp.b.x, qy = u * u * pp.a.y + 2 * u * t * cp[1] + t * t * pp.b.y; const d = (qx - x) ** 2 + (qy - y) ** 2; if (d < bd) { bd = d; bt = t; } }
  let lo = Math.max(0, bt - 1 / N), hi = Math.min(1, bt + 1 / N);
  for (let k = 0; k < 16; k++) { const t1 = lo + (hi - lo) / 3, t2 = hi - (hi - lo) / 3
    const u1 = 1 - t1, q1 = (u1 * u1 * pp.a.x + 2 * u1 * t1 * cp[0] + t1 * t1 * pp.b.x - x) ** 2 + (u1 * u1 * pp.a.y + 2 * u1 * t1 * cp[1] + t1 * t1 * pp.b.y - y) ** 2;
    const u2 = 1 - t2, q2 = (u2 * u2 * pp.a.x + 2 * u2 * t2 * cp[0] + t2 * t2 * pp.b.x - x) ** 2 + (u2 * u2 * pp.a.y + 2 * u2 * t2 * cp[1] + t2 * t2 * pp.b.y - y) ** 2;
    if (q1 < q2) hi = t2; else lo = t1; }
  const t = (lo + hi) / 2, u = 1 - t;
  return { t, x: u * u * pp.a.x + 2 * u * t * cp[0] + t * t * pp.b.x, y: u * u * pp.a.y + 2 * u * t * cp[1] + t * t * pp.b.y };
}
export function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / l2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
// tum noktalarin bbox (tasaryum eksen)
export function pageBBox(page: Page) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of page.points) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
// ekran->dunya, dunya->sayfa yerel: nokta koordinatlari dunya (sayfa.x/y offsetli) mi yerel mi? -> YEREL sayfa koordinati olsun (sayfa x/y ile degismez, tasirken noktalar da tasinmaz; sayfa tasindiginda icerik de onunla gelir)
export function newId(pre: string) { return uid(pre); }

// dikdortgen secim: icindeki noktalar + iki ucu da iceride olan duvarlar (grup varsa grubun tamamini al)
export function boxSelect(page: Page, x0: number, y0: number, x1: number, y1: number) {
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
  const inside = (p: Point) => p.x >= ax && p.x <= bx && p.y >= ay && p.y <= by;
  const pts = selectablePoints(page).filter(inside).map((p) => p.id);
  const set = new Set(pts);
  const walls = selectableWalls(page).filter((w) => set.has(w.a) && set.has(w.b)).map((w) => w.id);
  return { pts, walls };
}
// gruplari genislet: secilen id'lerin grup icindeki tum elemanlari da gelir
export function expandGroups(page: Page, pts: Iterable<string>, walls: Iterable<string>) {
  const gs = new Set<string>();
  for (const p of page.points) if (p.groupId) gs.add(p.groupId);
  for (const w of page.walls) if (w.groupId) gs.add(w.groupId);
  const rp = new Set(pts), rw = new Set(walls);
  for (const p of page.points) if (p.groupId && rp.has(p.id)) gs.add(p.groupId);
  for (const w of page.walls) if (w.groupId && rw.has(w.id)) gs.add(w.groupId);
  for (const p of page.points) if (p.groupId && gs.has(p.groupId)) rp.add(p.id);
  for (const w of page.walls) if (w.groupId && gs.has(w.groupId)) rw.add(w.id);
  return { pts: rp, walls: rw };
}

// duvarin gorunen kalinligi (kendi sw'si yoksa varsayilan)
export function wallSW(w: { sw?: number }, def: number) { return w.sw && w.sw > 0 ? w.sw : def; }
// quadratic bezier: iki ucu ve egri orta noktasindan 3 nokta gecirecek ctrl? (pergel yay icin: aci-ornekleme)
// daire yay: merkez (cx,cy), yaricap r, baslangic aci a0, bitis a1 (radyan); nokta+duvar+ctrl uret
export function arcWalls(cx: number, cy: number, r: number, a0: number, a1: number, layer?: string, sw?: number) {
  const span = a1 - a0;
  const N = Math.max(1, Math.ceil(Math.abs(span) / (Math.PI / 4))); // her yay <= 45 derece (trigonometrik kusursuzluk)
  const pts: { id: string; x: number; y: number; layer?: string }[] = [];
  for (let i = 0; i <= N; i++) { const a = a0 + (span * i) / N; pts.push({ id: uid("n"), x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, layer }); }
  const walls: Wall[] = [];
  for (let i = 0; i < N; i++) {
    const a = a0 + (span * i) / N, b = a0 + (span * (i + 1)) / N, m = (a + b) / 2;
    // yay orta noktasi (daire uzerinde) -> quadratic ctrl = 2*mid - (A+B)/2
    const A = pts[i]!, B = pts[i + 1]!;
    const mx = cx + Math.cos(m) * r, my = cy + Math.sin(m) * r;
    const ctrlX = 2 * mx - (A.x + B.x) / 2, ctrlY = 2 * my - (A.y + B.y) / 2;
    walls.push({ id: uid("w"), a: A.id, b: B.id, ctrl: [Math.round(ctrlX * 100) / 100, Math.round(ctrlY * 100) / 100], sw, layer });
  }
  return { points: pts, walls };
}
