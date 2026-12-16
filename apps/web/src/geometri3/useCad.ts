// geometri3/useCad.ts - CAD durumu: belge, gecmis, zoom, isaretleme (sec), tasima
import { useEffect, useRef, useState } from "react";
import type { Doc, Page, Pt, Point, Wall } from "./model";
import { DEFAULT_GRID, ZOOMS, arcWalls, clamp, clone, expandGroups, migratePage, newDoc, newLayer, newPage, uid } from "./model";
import { drawCanvas, drawMini, drawPreviewPen, type Paint, type View } from "./draw";
import { fitZoom, originFor, gridStepFor, scaleFor, snapVal } from "./view";
import { applyBool, boolSelected, componentOfWall, componentsOfSelection, loopContainingWall, mpToWalls, overlappingLoopWalls, groupLoops, selectedLoops, type BoolOp } from "./boolean";

const LS_KEY = "sakai_svg_cad_v3";
const EMPTY: Set<string> = new Set();

export type Tool = "draw" | "circle" | "rect" | "select" | "eraser" | "pan" | "page";
export type BoolToolOp = "union" | "minus" | "xor";
export type Pending =
  | { kind: "wall"; a: string; b: string }
  | { kind: "move"; id: string; x: number; y: number; ox: number; oy: number }
  | { kind: "movemany"; pts: { id: string; x: number; y: number }[] }
  | { kind: "shape"; kind2: string; x0: number; y0: number; x1: number; y1: number };
export type Drag =
  | { kind: "pan"; sx: number; sy: number; ox: number; oy: number }
  | { kind: "move-pts"; ids: string[]; sx: number; sy: number; orig: Record<string, Pt> }
  | { kind: "bulge"; wall: string; sx: number; sy: number }
  | { kind: "page"; pid: string; sx: number; sy: number; ox: number; oy: number }
  | { kind: "box"; sx: number; sy: number; ox: number; oy: number };

export function loadDoc(): Doc {
  try { const raw = localStorage.getItem(LS_KEY); if (raw) { const d = JSON.parse(raw) as Doc; if (d?.pages?.length) { d.pages = d.pages.map(migratePage); if (d.grid) { d.grid.fine = 0; d.grid.cellW = 64; d.grid.cellH = 64; } return d; } } } catch { /* yok */ }
  return newDoc();
}

export function useCad() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const viewRef = useRef<View>({ ox: 0, oy: 0, zoom: 0.5 });
  const viewKeyRef = useRef("");
  const pastRef = useRef<string[]>([]);
  const futureRef = useRef<string[]>([]);
  const [, force] = useState(0);

  const [doc, setDoc] = useState<Doc>(loadDoc);
  const [tool, setTool] = useState<Tool>("draw");
  const [wallSW, setWallSW] = useState(0); // yeni duvar kalinligi (0 = doc.sw)
  const [autoFix, setAutoFix] = useState(false);
  const [boolOp, setBoolOp] = useState<BoolToolOp>("union");
  const [boolPick, setBoolPick] = useState<string | null>(null); // ilk seçilen döngü duvarı id
  const [preview, setPreview] = useState(false); // false = wireframe (çizgi çalışma), true = dolu sonuç
  const [showGrid, setShowGrid] = useState(true);
  const [filletRadius, setFilletRadius] = useState(48);
  const [selPts, setSelPts] = useState<Set<string>>(new Set());
  const [selWalls, setSelWalls] = useState<Set<string>>(new Set());
  const [hoverPoint, setHoverPoint] = useState<string | null>(null);
  const [hoverWall, setHoverWall] = useState<string | null>(null);
  const [hoverMid, setHoverMid] = useState<string | null>(null);
  const [chainFrom, setChainFrom] = useState<string | null>(null);
  const [chainDraft, setChainDraft] = useState<Pt | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [status, setStatus] = useState("");
  const [statusFlash, setStatusFlash] = useState(0); // her mesajda artar (UI vurgu animasyonu için)
  const [cursorStyle, setCursorStyle] = useState("crosshair");

  const page: Page = doc.pages.find((p) => p.id === doc.activePage) ?? doc.pages[0] ?? newDoc().pages[0]!;
  const snapshot = () => JSON.stringify(doc);
  const update = (fn: (d: Doc) => Doc) => setDoc(fn);
  const updatePage = (pid: string, fn: (p: Page) => Page) => setDoc((d) => ({ ...d, pages: d.pages.map((p) => (p.id === pid ? fn(p) : p)) }));
  const pushUndo = (snap?: string) => { pastRef.current.push(snap ?? snapshot()); if (pastRef.current.length > 120) pastRef.current.shift(); futureRef.current = []; };
  const undo = () => { if (!pastRef.current.length) return; futureRef.current.push(snapshot()); setDoc(JSON.parse(pastRef.current.pop()!) as Doc); };
  const redo = () => { if (!futureRef.current.length) return; pastRef.current.push(snapshot()); setDoc(JSON.parse(futureRef.current.pop()!) as Doc); };

  // kayit
  useEffect(() => { try { localStorage.setItem(LS_KEY, JSON.stringify(doc)); } catch { /* dolu */ } }, [doc]);
  // durum mesajı her değişince vurgu (flash) tetikle
  useEffect(() => { if (status) setStatusFlash((n) => n + 1); }, [status]);

  // gorunum
  const scaleForPage = (W: number, H: number) => scaleFor(doc.zoom, W, H, page);
  const zoomFit = () => { const st = stageRef.current; if (!st) return; setDoc((d) => ({ ...d, zoom: clamp(fitZoom(st.clientWidth, st.clientHeight, page), 5, 4000) })); };
  const toWorld = (sx: number, sy: number, v: View) => ({ x: (sx - v.ox) / v.zoom, y: (sy - v.oy) / v.zoom });
  const zoomTo = (z: number) => setDoc((d) => ({ ...d, zoom: clamp(Math.round(z), 5, 4000) }));
  // + = yakinlas (yuzde artar, sayfa buyur) · - = uzaklas (yuzde azalir)
  // zoom adımları: her adım %25 büyür/küçülür (zoom düşükken 5% yerine oransal: 40→50→62→78…)
  const stepZoom = (dir: number) => setDoc((d) => {
    const nz = dir > 0 ? d.zoom * 1.25 : d.zoom / 1.25;
    const snapped = dir > 0 ? Math.ceil(nz / 5) * 5 : Math.floor(nz / 5) * 5;
    return { ...d, zoom: clamp(snapped, 5, 4000) };
  });
  const zoomMin = 5; const zoomMax = 4000;
  // YAPIŞTIRMA — girdi/çıktı SAYFA-YEREL; hesap DÜNYADA yapılır (sayfa taşınsa da grid/hizalama aynı kalır)
  const snapW = (v: number, axis: "x" | "y") => {
    const z = viewRef.current.zoom || 0.4;
    const g = doc.grid;
    const off = axis === "x" ? page.x : page.y;
    const wv = v + off; // dünya
    if (g.guides) {
      const targets: number[] = axis === "x" ? [page.x, page.x + page.w / 2, page.x + page.w] : [page.y, page.y + page.h / 2, page.y + page.h];
      for (const pg2 of doc.pages) for (const pt of pg2.points) targets.push(axis === "x" ? pt.x + pg2.x : pt.y + pg2.y);
      let best = Infinity, bv = wv;
      for (const t of targets) { const d = Math.abs(t - wv); if (d < best) { best = d; bv = t; } }
      if (best * z <= 7) return bv - off;
    }
    return snapVal(wv, axis === "x" ? page.w : page.h, g, axis, z, 12) - off;
  };

  // cizim dongusu
  const buildPaint = (): Paint | null => {
    const cv = canvasRef.current, st = stageRef.current;
    if (!cv || !st) return null;
    const W = st.clientWidth, H = st.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px"; }
    // KAMERA: viewRef serbest (ox, oy, zoom) — pan/zoom kalici; sadece sayfa/boyut/zoom degisince yeniden hesapla
    const vk = `${W}x${H}:${doc.zoom}`;
    if (viewKeyRef.current !== vk) {
      const sc = scaleForPage(W, H);
      const prev = viewRef.current;
      if (viewKeyRef.current && prev.zoom > 0) {
        // zoom/boyut degisti: ekran merkezindeki dunya noktasini sabit tut.
        // Sayfa degisince KAMERA ATLAMAZ (kullanici gordugu yerde kalir).
        const cxw = (W / 2 - prev.ox) / prev.zoom, cyw = (H / 2 - prev.oy) / prev.zoom;
        viewRef.current = { ox: W / 2 - cxw * sc, oy: H / 2 - cyw * sc, zoom: sc };
        // ilk acilista: tam sayfa mantigi degil — sayfa ekranda gorunuyorsa dokunma; gorunmuyorsa ortala
        const v = viewRef.current; const x0 = page.x * sc + v.ox, y0 = page.y * sc + v.oy;
        if (x0 > W || y0 > H || x0 + page.w * sc < 0 || y0 + page.h * sc < 0) {
          const o = originFor(W, H, page, sc); viewRef.current = { ox: o.ox, oy: o.oy, zoom: sc };
        }
      } else {
        const o = originFor(W, H, page, sc);
        viewRef.current = { ox: o.ox, oy: o.oy, zoom: sc };
      }
      viewKeyRef.current = vk;
    }
    const p: Paint = { cv, W, H, doc, page, view: viewRef.current, preview, showGrid, color: doc.color, sw: doc.sw, hoverPoint, hoverWall, hoverMid, chainFrom, chainDraft, selPoints: selPts, selWalls: selWalls, drag: dragRef.current as never, tool, pending, guidesOn: doc.grid.guides, filletRadius, autoFix, cursorWorld: [cursor.x, cursor.y] as [number, number], wire: false };
    drawCanvas(p);
    if (miniRef.current) drawMini(miniRef.current, p);
    if (previewRef.current) drawPreviewPen(previewRef.current, p);
    return p;
  };
  const draw = () => { buildPaint(); };
  // imlec dunya koordinati (kilavuzlar icin)
  const cursorW = cursor;
  const redraw = () => force((n) => n + 1);
  useEffect(() => { draw(); });
  useEffect(() => {
    const st = stageRef.current; if (!st) return;
    const ro = new ResizeObserver(() => draw()); ro.observe(st);
    return () => ro.disconnect();
  }, [doc, tool, preview, showGrid, hoverPoint, hoverWall, hoverMid, chainFrom, chainDraft, pending, page.id]);

  // ---- nesne islemleri ----
  const addPoint = (x: number, y: number): Point => {
    // ayni yerde (0.5 px icinde) nokta varsa yenisini olusturma; var olani dondur
    const exist = page.points.find((p) => Math.abs(p.x - x) < 0.5 && Math.abs(p.y - y) < 0.5);
    if (exist) return exist;
    const pt = { id: uid("n"), x, y, layer: page.activeLayer }; updatePage(page.id, (p) => ({ ...p, points: [...p.points, pt] })); return pt;
  };
  // hiçbir çizgiye bağlı olmayan (yetim) noktaları temizle — noktaları kullanıcı yönetmez
  const prunePoints = (p: Page): Page => {
    let q: Page = p;
    if (!p.walls.length) { if (p.points.length) q = { ...p, points: [] }; }
    else { const used = new Set<string>(); for (const w of p.walls) { used.add(w.a); used.add(w.b); } const pts = p.points.filter((x) => used.has(x.id)); if (pts.length !== p.points.length) q = { ...p, points: pts }; }
    // boş katman kalmasın: hiç nesnesi olmayan katmanları at
    const usedL = new Set<string>(); for (const x of q.points) if (x.layer) usedL.add(x.layer); for (const w of q.walls) if (w.layer) usedL.add(w.layer);
    if (q.layers?.length) {
      const layers = q.layers.filter((l) => usedL.has(l.id));
      if (layers.length !== q.layers.length) {
        const activeLayer = q.activeLayer && layers.some((l) => l.id === q.activeLayer) ? q.activeLayer : layers[layers.length - 1]?.id;
        q = { ...q, layers, activeLayer };
      }
    }
    return q;
  };
  const addWall = (a: string, b: string): Wall => {
    if (a === b) return { id: "", a, b }; // ayni nokta = duvar yok
    // ayni iki nokta arasinda birden fazla duvar olabilir (orn. duz + kavisli yay)
    const w = { id: uid("w"), a, b, layer: page.activeLayer, ...(wallSW > 0 ? { sw: wallSW } : {}) }; updatePage(page.id, (p) => prunePoints({ ...p, walls: [...p.walls, w] })); return w;
  };
  const removePoint = (id: string) => { pushUndo(); updatePage(page.id, (p) => prunePoints({ ...p, points: p.points.filter((q) => q.id !== id), walls: p.walls.filter((w) => w.a !== id && w.b !== id) })); };
  const removeWall = (id: string) => { pushUndo(); updatePage(page.id, (p) => prunePoints({ ...p, walls: p.walls.filter((w) => w.id !== id) })); };
  // sayfayı tamamen temizle (tüm nokta/duvar) — tek undo
  const clearPage = () => {
    if (!page.points.length && !page.walls.length) return;
    pushUndo();
    updatePage(page.id, (p) => ({ ...p, points: [], walls: [], layers: [], activeLayer: undefined, groupStyles: {} }));
    setSelPts(new Set()); setSelWalls(new Set()); setChainFrom(null); setChainDraft(null);
    setStatus("Sayfa temizlendi");
  };
  const clearSel = () => { setChainFrom(null); setChainDraft(null); setSelPts(new Set()); setSelWalls(new Set()); };
  // secim: tekil/çoklu (shift), grup genisletme
  const selectAllIn = (pts: Iterable<string>, walls: Iterable<string>, add = false) => {
    const ex = expandGroups(page, pts, walls);
    if (!add) { setSelPts(new Set(ex.pts)); setSelWalls(new Set(ex.walls)); return; }
    setSelPts((a) => new Set([...a, ...ex.pts])); setSelWalls((a) => new Set([...a, ...ex.walls]));
  };
  const clearSelection = () => { setSelPts(new Set()); setSelWalls(new Set()); };
  const groupSel = (gid?: string) => { if (!selPts.size && !selWalls.size) return; const g = gid ?? uid("g"); pushUndo(); updatePage(page.id, (p) => ({ ...p, points: p.points.map((q) => (selPts.has(q.id) ? { ...q, groupId: g } : q)), walls: p.walls.map((w) => (selWalls.has(w.id) || selPts.has(w.a) || selPts.has(w.b) ? { ...w, groupId: g } : w)) })); setStatus("Grup oluşturuldu"); };
  // grup dolgusu / rengi
  const setGroupStyle = (gid: string, patch: { fill?: string; fillAlpha?: number; hidden?: boolean }) => { pushUndo(); updatePage(page.id, (p) => ({ ...p, groupStyles: { ...(p.groupStyles || {}), [gid]: { ...(p.groupStyles?.[gid] || {}), ...patch } } })); };
  const toggleGroup = (gid: string) => { const cur = page.groupStyles?.[gid]?.hidden; pushUndo(); updatePage(page.id, (p) => ({ ...p, groupStyles: { ...(p.groupStyles || {}), [gid]: { ...(p.groupStyles?.[gid] || {}), hidden: !cur } } })); setStatus(!cur ? "Grup gizlendi" : "Grup gösterildi"); };
  const groupOfSel = (): string | null => { for (const w of selWalls) { const ww = page.walls.find((x) => x.id === w); if (ww?.groupId) return ww.groupId; } for (const id of selPts) { const pp = page.points.find((x) => x.id === id); if (pp?.groupId) return pp.groupId; } return null; };
  // doldur: secili duvarlar kapali dongu olusturuyorsa o donguyu boya (grup sart degil)
  const fillSel = (color: string): boolean => {
    const loops = selectedLoops(page, selWalls);
    if (!loops.length) { setStatus("Doldurmak için kapalı şeklin duvarına tıkla (veya içine tıkla)"); return false; }
    const ids = new Set<string>();
    for (const lp of loops) for (let i = 0; i < lp.length; i++) {
      const a = lp[i]!, b2 = lp[(i + 1) % lp.length]!;
      const w = page.walls.find((q) => (q.a === a && q.b === b2) || (q.a === b2 && q.b === a)); if (w) ids.add(w.id);
    }
    pushUndo();
    updatePage(page.id, (p) => ({ ...p, walls: p.walls.map((w) => (ids.has(w.id) ? { ...w, fill: color } : w)) }));
    setStatus("Şekil dolduruldu"); return true;
  };
  const clearFillSel = () => {
    if (!selWalls.size) return; pushUndo();
    updatePage(page.id, (p) => ({ ...p, walls: p.walls.map((w) => (selWalls.has(w.id) ? { ...w, fill: undefined } : w)) }));
    setStatus("Dolgu kaldırıldı");
  };
  const fillGroup = (gid: string, color: string) => {
    const loops = groupLoops(page, gid); if (!loops.length) { setStatus("Dolgu için grup kapalı döngü olmalı (her noktada 2 duvar)"); return false; }
    setGroupStyle(gid, { fill: color }); setStatus("Grup dolduruldu"); return true;
  };
  const ungroupSel = () => { if (!selPts.size && !selWalls.size) return; pushUndo(); updatePage(page.id, (p) => ({ ...p, points: p.points.map((q) => (selPts.has(q.id) ? { ...q, groupId: undefined } : q)), walls: p.walls.map((w) => (selWalls.has(w.id) ? { ...w, groupId: undefined } : w)) })); setStatus("Grup çözüldü"); };
  // secili açık duvarları kapat: bileşenlerin 2 açık ucunu bir duvarla bağla
  const closeSel = () => {
    if (!selWalls.size) return;
    const comps = componentsOfSelection(page, selWalls);
    const extra: Wall[] = [];
    for (const c of comps) if (c.openEnds.length === 2) extra.push({ id: uid("w"), a: c.openEnds[0]!, b: c.openEnds[1]!, layer: page.activeLayer });
    if (!extra.length) { setStatus("Kapatılacak açık uç yok (açık uçları olan 1 şekil seç)"); return; }
    pushUndo(); updatePage(page.id, (p) => ({ ...p, walls: [...p.walls, ...extra] }));
    setSelWalls((a) => new Set([...a, ...extra.map((w) => w.id)]));
    setStatus(extra.length === 1 ? "Şekil kapatıldı" : `${extra.length} şekil kapatıldı`);
  };
  // secili noktalari (grup halinde) tasi: dx,dy ekle
  const moveSelBy = (dx: number, dy: number) => updatePage(page.id, (p) => ({ ...p, points: p.points.map((q) => (selPts.has(q.id) ? { ...q, x: q.x + dx, y: q.y + dy } : q)) }));
  const deleteSel = () => { if (!selPts.size && !selWalls.size) return; pushUndo(); updatePage(page.id, (p) => prunePoints({ ...p, points: p.points.filter((q) => !selPts.has(q.id)), walls: p.walls.filter((w) => !selWalls.has(w.id) && !selPts.has(w.a) && !selPts.has(w.b)) })); setSelPts(new Set()); setSelWalls(new Set()); setStatus("Seçilenler silindi"); };

  // sayfa
  // sürükleyerek çizilen sayfa: dünya koordinatı (x,y) + boyut
  const addPageRect = (x: number, y: number, w: number, h: number) => {
    pushUndo();
    // sayfa da grid'e oturur (snapW sayfa-yerel; dünya→yerel çevir)
    const x0 = snapW(x - page.x, "x") + page.x, y0 = snapW(y - page.y, "y") + page.y;
    const x1 = snapW(x + w - page.x, "x") + page.x, y1 = snapW(y + h - page.y, "y") + page.y;
    setDoc((d) => {
      const p = newPage(d.pages.length + 1, Math.round(x0), Math.round(y0));
      p.w = Math.max(60, Math.round(x1 - x0)); p.h = Math.max(60, Math.round(y1 - y0));
      return { ...d, pages: [...d.pages, p], activePage: p.id };
    });
    clearSel();
    setStatus("Yeni sayfa eklendi");
  };
  const addPage = () => { pushUndo(); setDoc((d) => { const x = d.pages.length ? Math.max(...d.pages.map((p) => p.x + p.w)) + 160 : 0; const p = newPage(d.pages.length + 1, x, 0); return { ...d, pages: [...d.pages, p], activePage: p.id }; }); clearSel(); };
  const openPage = (pid: string) => { setDoc((d) => ({ ...d, activePage: pid })); clearSel(); setChainFrom(null); setChainDraft(null); };
  const removePage = (pid: string) => {
    pushUndo();
    setDoc((d) => {
      let pages = d.pages.filter((p) => p.id !== pid);
      if (!pages.length) pages = [newPage(1)];
      return { ...d, pages, activePage: d.activePage === pid || !pages.some((p) => p.id === d.activePage) ? pages[Math.min(pages.length - 1, 0)]!.id : d.activePage };
    });
    clearSel();
    setStatus("Sayfa silindi");
  };
  // sayfayı kopyala (içeriğiyle), yeni sayfa aktif olur
  const duplicatePage = (pid: string) => {
    const src = doc.pages.find((p) => p.id === pid); if (!src) return;
    pushUndo();
    const cp = clone(src);
    cp.id = uid("p"); cp.name = `${src.name} kopya`;
    cp.x = Math.max(...doc.pages.map((p) => p.x + p.w)) + 160;
    // nokta/duvar id'leri aynı kalır (kopya sayfa kendi alanında) — katman id'leri de aynı
    setDoc((d) => ({ ...d, pages: [...d.pages, cp], activePage: cp.id }));
    clearSel();
    setStatus(`Kopyalandı: ${cp.name}`);
  };
  const patchPage = (pid: string, patch: Partial<Page>) => updatePage(pid, (p) => ({ ...p, ...patch }));

  const moveSelectedPoints = (ids: string[], dx: number, dy: number) => updatePage(page.id, (p) => ({ ...p, points: p.points.map((q) => (ids.includes(q.id) ? { ...q, x: q.x + dx, y: q.y + dy } : q)) }));
  // kose yuvarlatma (fillet): P noktasina bagli tam 2 duvar varsa, P'yi A'/B' ile degistir ve A'-B' arasina yay (bulge) duvar koy
  const filletCorner = (pointId: string, r: number): boolean => {
    const p = page.points.find((q) => q.id === pointId); if (!p) return false;
    const ws = page.walls.filter((w) => w.a === pointId || w.b === pointId);
    if (ws.length !== 2) { setStatus("Köşe için 2 duvar gerek"); return false; }
    const other = (w: Wall) => page.points.find((q) => q.id === (w.a === pointId ? w.b : w.a));
    const w1 = ws[0]!, w2 = ws[1]!;
    const A = other(w1), B = other(w2);
    if (!A || !B) return false;
    const l1 = Math.hypot(A.x - p.x, A.y - p.y), l2 = Math.hypot(B.x - p.x, B.y - p.y);
    if (l1 < 1 || l2 < 1) return false;
    const rr = Math.max(0.5, Math.min(r, l1 / 2, l2 / 2));
    const u: Pt = [(A.x - p.x) / l1, (A.y - p.y) / l1], v: Pt = [(B.x - p.x) / l2, (B.y - p.y) / l2];
    const A2: Pt = [p.x + u[0] * rr, p.y + u[1] * rr], B2: Pt = [p.x + v[0] * rr, p.y + v[1] * rr];
    // aciortay yonu (u+v normalize) ve acinin yarisi
    const sx2 = u[0] + v[0], sy2 = u[1] + v[1], sl = Math.hypot(sx2, sy2);
    if (sl < 1e-6) { setStatus("Düz köşe — yuvarlanamaz"); return false; }
    const dir: Pt = [sx2 / sl, sy2 / sl];
    const cosT = Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]));
    const half = Math.acos(cosT) / 2; // aci/2
    const dist = rr / Math.max(1e-6, Math.sin(half)); // P'den merkeze
    // yay orta noktasi = P + dir*(dist - rr)
    const mid: Pt = [p.x + dir[0] * (dist - rr), p.y + dir[1] * (dist - rr)];
    // quadratic kontrol noktasi: egri ortasi mid olacak sekilde: ctrl = 2*mid - (A2+B2)/2
    const ctrl: Pt = [Math.round((2 * mid[0] - (A2[0] + B2[0]) / 2) * 100) / 100, Math.round((2 * mid[1] - (A2[1] + B2[1]) / 2) * 100) / 100];
    pushUndo();
    const pA = { id: uid("n"), x: A2[0], y: A2[1] };
    const pB = { id: uid("n"), x: B2[0], y: B2[1] };
    const arc: Wall = { id: uid("w"), a: pA.id, b: pB.id, ctrl };
    updatePage(page.id, (pg) => ({
      ...pg,
      points: [...pg.points.filter((q) => q.id !== pointId), pA, pB],
      walls: [...pg.walls.filter((w) => w.id !== w1.id && w.id !== w2.id),
        { ...w1, a: w1.a === pointId ? pA.id : w1.a, b: w1.b === pointId ? pA.id : w1.b },
        { ...w2, a: w2.a === pointId ? pB.id : w2.a, b: w2.b === pointId ? pB.id : w2.b },
        arc],
    }));
    setStatus(`Köşe yuvarlatıldı (r=${Math.round(rr)})`);
    return true;
  };
  // otomatik birleştirme: verilen duvarların döngüsü başka bir kapalı döngüyle KESİŞİYORSA → union (kesişimler parçalanır)
  const autoUnion = (seedWalls: Set<string>) => {
    if (!seedWalls.size) return;
    const all = overlappingLoopWalls(page, seedWalls);
    if (!all) return;
    const loops = selectedLoops(page, all);
    if (loops.length < 2) return;
    const res = boolSelected(page, all, "union");
    if (!res) return;
    const { points, walls } = mpToWalls(res, page);
    const usedPts = new Set<string>(); for (const w of page.walls) if (all.has(w.id)) { usedPts.add(w.a); usedPts.add(w.b); }
    const fillCol = doc.fillColor || "#4a7fc0";
    pushUndo();
    updatePage(page.id, (pg) => ({
      ...pg,
      points: [...pg.points.filter((q) => !usedPts.has(q.id)), ...points.map((pt) => ({ ...pt, layer: pg.activeLayer }))],
      walls: [...pg.walls.filter((w) => !all.has(w.id) && !usedPts.has(w.a) && !usedPts.has(w.b)), ...walls.map((w) => ({ ...w, layer: pg.activeLayer, ...(pg.walls.some((x) => x.fill) ? { fill: fillCol } : {}) }))],
    }));
    setStatus("Kesişen şekiller birleştirildi");
  };
  // pergel: merkez + yaricap + aci araligi -> yay (daire = 0..2pi)
  const addArc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
    const it = arcWalls(cx, cy, r, a0, a1, page.activeLayer, wallSW > 0 ? wallSW : undefined);
    updatePage(page.id, (p) => ({ ...p, points: [...p.points, ...it.points], walls: [...p.walls, ...it.walls] }));
    return it;
  };
  // secili duvarlarin kalinligi
  const setSelWallSW = (v: number) => { if (!selWalls.size) return; pushUndo(); const val = Math.max(0.5, Math.min(80, v)); updatePage(page.id, (p) => ({ ...p, walls: p.walls.map((w) => (selWalls.has(w.id) ? { ...w, sw: val } : w)) })); };
  const bumpSelWallSW = (d: number) => { if (!selWalls.size) return; const cur = wallSW > 0 ? wallSW : doc.sw; setSelWallSW(cur + d); };
  const setPointPos = (id: string, x: number, y: number) => updatePage(page.id, (p) => ({ ...p, points: p.points.map((q) => (q.id === id ? { ...q, x, y } : q)) }));
  const setBulge = (wid: string, bulge: number) => updatePage(page.id, (p) => ({ ...p, walls: p.walls.map((w) => (w.id === wid ? { ...w, bulge, ctrl: undefined } : w)) }));
  // egim kontrol noktasi (quadratic bezier ctrl) - serbest konum
  const setCtrl = (wid: string, x: number, y: number) => updatePage(page.id, (p) => ({ ...p, walls: p.walls.map((w) => (w.id === wid ? { ...w, ctrl: [Math.round(x * 100) / 100, Math.round(y * 100) / 100], bulge: undefined } : w)) }));
  // ---- katmanlar ----
  // bir bileşenin açık uçlarını kapat (2 uç → araya duvar) ; doldur/seçim için kolaylık
  const closeComponent = (wallIds: string[]): string[] => {
    const set = new Set(wallIds);
    const comps = componentsOfSelection(page, set);
    const extra: Wall[] = [];
    for (const c of comps) if (c.openEnds.length === 2) extra.push({ id: uid("w"), a: c.openEnds[0]!, b: c.openEnds[1]!, layer: page.activeLayer });
    if (extra.length) updatePage(page.id, (p) => ({ ...p, walls: [...p.walls, ...extra] }));
    return [...set, ...extra.map((w) => w.id)];
  };
  // tek seferde nokta+duvar ekle ve kendi katmanına al (prune bir kez, sonunda)
  const addItems = (name: string, points: Omit<Point, "id">[], walls: [number, number][], sw?: number) => {
    pushUndo();
    const pts: Point[] = points.map((p) => ({ ...p, id: uid("n"), layer: undefined as unknown as string }));
    const l = newLayer(0); l.name = name;
    for (const p of pts) p.layer = l.id;
    const ws: Wall[] = walls.map(([i, j]) => ({ id: uid("w"), a: pts[i]!.id, b: pts[j]!.id, layer: l.id, ...(sw && sw > 0 ? { sw } : {}) }));
    updatePage(page.id, (pg) => ({ ...pg, layers: [...(pg.layers ?? []), l], activeLayer: l.id, points: [...pg.points, ...pts], walls: [...pg.walls, ...ws] }));
    return { points: pts, walls: ws, layer: l.id };
  };
  // tek çizgi ekle: uçlar mevcut nokta (id) ya da yeni nokta; kendi katmanına al; tek işlem
  const addLine = (name: string, a: { id?: string; x: number; y: number }, b: { id?: string; x: number; y: number }) => {
    pushUndo();
    updatePage(page.id, (pg) => {
      const l = newLayer(0); l.name = name;
      const pts = [...pg.points];
      const ensure = (p: { id?: string; x: number; y: number }) => {
        if (p.id && pts.some((q) => q.id === p.id)) return p.id;
        const same = pts.find((q) => Math.abs(q.x - p.x) < 0.5 && Math.abs(q.y - p.y) < 0.5);
        if (same) { if (!same.layer) Object.assign(same, { layer: l.id }); return same.id; }
        const np = { id: uid("n"), x: p.x, y: p.y, layer: l.id };
        pts.push(np); return np.id;
      };
      const aId = ensure(a), bId = ensure(b);
      if (aId === bId) return pg;
      const w: Wall = { id: uid("w"), a: aId, b: bId, layer: l.id, ...(wallSW > 0 ? { sw: wallSW } : {}) };
      return { ...pg, layers: [...(pg.layers ?? []), l], activeLayer: l.id, points: pts, walls: [...pg.walls, w] };
    });
  };
  // daire: tek işlemde nokta+yay duvarları+katman
  const addArcNamed = (name: string, cx: number, cy: number, r: number) => {
    pushUndo();
    const it = arcWalls(cx, cy, r, 0, Math.PI * 2, undefined, wallSW > 0 ? wallSW : undefined);
    updatePage(page.id, (pg) => {
      const l = newLayer(0); l.name = name;
      return { ...pg, layers: [...(pg.layers ?? []), l], activeLayer: l.id,
        points: [...pg.points, ...it.points.map((p) => ({ ...p, layer: l.id }))],
        walls: [...pg.walls, ...it.walls.map((w) => ({ ...w, layer: l.id }))] };
    });
  };
  // nesne katmanı: yeni eklenen öğeleri kendi katmanına al (panelde her nesne bir satır)
  const newObjectLayer = (name: string, wallIds: string[], pointIds: string[]) => {
    const l = newLayer(0); l.name = name;
    updatePage(page.id, (p) => {
      const layers = [...(p.layers ?? []), l];
      return {
        ...p, layers, activeLayer: l.id,
        points: p.points.map((q) => (pointIds.includes(q.id) ? { ...q, layer: l.id } : q)),
        walls: p.walls.map((w) => (wallIds.includes(w.id) ? { ...w, layer: l.id } : w)),
      };
    });
  };
  const addLayer = () => { const last = (page.layers ?? [])[(page.layers ?? []).length - 1]; if (last) setActiveLayer(last.id); };
  const removeLayer = (lid: string) => {
    pushUndo();
    updatePage(page.id, (p) => {
      const layers = (p.layers ?? []).filter((l) => l.id !== lid);
      const rest = layers;
      const act = p.activeLayer === lid || !rest.some((l) => l.id === p.activeLayer) ? rest[0]?.id : p.activeLayer;
      return { ...p, layers: rest, activeLayer: act, points: p.points.filter((q) => q.layer !== lid), walls: p.walls.filter((w) => w.layer !== lid) };
    });
    setStatus("Katman silindi");
  };
  const patchLayer = (lid: string, patch: { name?: string; visible?: boolean; locked?: boolean }) => { pushUndo(); updatePage(page.id, (p) => ({ ...p, layers: (p.layers ?? []).map((l) => (l.id === lid ? { ...l, ...patch } : l)) })); };
  const setActiveLayer = (lid: string) => { updatePage(page.id, (p) => ({ ...p, activeLayer: lid })); setStatus(`Aktif katman: ${page.layers?.find((l) => l.id === lid)?.name ?? ""}`); };
  // secili elemanlari aktif katmana tasi
  const moveSelToLayer = (lid: string) => { if (!selPts.size && !selWalls.size) return; pushUndo(); updatePage(page.id, (p) => ({ ...p, points: p.points.map((q) => (selPts.has(q.id) ? { ...q, layer: lid } : q)), walls: p.walls.map((w) => (selWalls.has(w.id) || selPts.has(w.a) || selPts.has(w.b) ? { ...w, layer: lid } : w)) })); setStatus("Seçilenler katmana taşındı"); };
  const movePage = (pid: string, dx: number, dy: number) => updatePage(pid, (p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  const setGrid = (patch: Partial<Doc["grid"]>) => setDoc((d) => ({ ...d, grid: { ...d.grid, ...patch } }));
  // boolean (secim tabanli): secili duvarlarin kapali donguleri -> sonuc secimin yerine yazilir
  const boolSel = (op: BoolOp, wallsIn?: Set<string>): boolean => {
    const useWalls = new Set(wallsIn ?? selWalls);
    // otomatik kapat: secili bilesenlerin acik uclarini (2 uç) bir duvarla birlestir
    const comps = componentsOfSelection(page, useWalls);
    const extraWalls: Wall[] = [];
    for (const c of comps) {
      if (c.openEnds.length === 2) { extraWalls.push({ id: uid("w"), a: c.openEnds[0]!, b: c.openEnds[1]!, layer: page.activeLayer }); }
    }
    if (extraWalls.length) updatePage(page.id, (p) => ({ ...p, walls: [...p.walls, ...extraWalls] }));
    for (const e of extraWalls) useWalls.add(e.id);
    const pg2 = extraWalls.length ? { ...page, walls: [...page.walls, ...extraWalls] } : page;
    const loops = selectedLoops(pg2, useWalls);
    if (loops.length < 2) { setStatus("Boolean için en az 2 şekil seç (kapalı olmayanlar otomatik kapatılır)"); return false; }
    const res = boolSelected(pg2, useWalls, op); if (!res) { setStatus("Kapalı döngü bulunamadı"); return false; }
    const usedPts = new Set<string>(); for (const w of pg2.walls) if (useWalls.has(w.id) || extraWalls.includes(w)) { usedPts.add(w.a); usedPts.add(w.b); }
    const { points, walls } = mpToWalls(res, page);
    const fillCol = doc.fillColor || "#4a7fc0";
    pushUndo();
    updatePage(page.id, (pg) => ({
      ...pg,
      points: [...pg.points.filter((q) => !usedPts.has(q.id)), ...points.map((pt) => ({ ...pt, layer: pg.activeLayer }))],
      walls: [...pg.walls.filter((w) => !useWalls.has(w.id) && !extraWalls.some((e) => e.id === w.id) && !usedPts.has(w.a) && !usedPts.has(w.b)), ...walls.map((w) => ({ ...w, layer: pg.activeLayer, fill: fillCol }))],
    }));
    // sonucu sec
    setSelPts(new Set()); setSelWalls(new Set());
    setStatus(op === "union" ? "Birleştirildi" : op === "minus" ? "Çıkarıldı" : "Kesiştirildi");
    return true;
  };
  // bool araci: iki duvar id (her biri bir kapali donguyu temsil eder) -> dongulari sec ve isle
  const boolTwo = (wall1: string, wall2: string, op: BoolOp): boolean => {
    const a = componentOfWall(page, wall1), b2 = componentOfWall(page, wall2);
    if (!a || !b2) { setStatus("Şekil bulunamadı"); return false; }
    if (a.walls.size === b2.walls.size && [...a.walls].every((x) => b2.walls.has(x))) { setStatus("Aynı şekil — başka bir şekil seç"); return false; }
    const all = new Set([...a.walls, ...b2.walls]);
    return boolSel(op, all);
  };
  // boolean: aktif sayfa ile baska bir sayfanin kapali dongulerini birlestir/cikar/kes -> aktif sayfaya yaz
  const applyBoolPage = (otherId: string, op: BoolOp): boolean => {
    const other = doc.pages.find((p) => p.id === otherId); if (!other || other.id === page.id) { setStatus("Başka bir sayfa seç"); return false; }
    const res = applyBool(page, other, op); if (!res) { setStatus("Kapalı duvar döngüsü bulunamadı (her noktada 2 duvar)"); return false; }
    const { points, walls } = mpToWalls(res, page);
    pushUndo();
    updatePage(page.id, (pg) => ({ ...pg, points, walls }));
    setSelPts(new Set()); setSelWalls(new Set());
    setStatus(op === "union" ? "Birleştirildi" : op === "minus" ? "Çıkarıldı" : "Kesiştirildi");
    return true;
  };

  return {
    confirmPending: undefined as undefined | (() => void),
    cancelPending: undefined as undefined | (() => void),
    refs: { canvasRef, stageRef, miniRef, previewRef, dragRef, viewRef, pastRef, futureRef },
    state: { statusFlash, selPts, setSelPts, selWalls, setSelWalls, doc, setDoc, tool, setTool, wallSW, setWallSW, autoFix, setAutoFix, boolOp, setBoolOp, boolPick, setBoolPick, preview, setPreview, wire: true, showGrid, setShowGrid, filletRadius, setFilletRadius, hoverPoint, setHoverPoint, hoverWall, setHoverWall, hoverMid, setHoverMid, chainFrom, setChainFrom, chainDraft, setChainDraft, pending, setPending, cursor, setCursor, status, setStatus, cursorStyle, setCursorStyle },
    page, snapshot, pushUndo, undo, redo, update, updatePage, draw, redraw, toWorld, snapW, zoomTo, stepZoom, zoomMin, zoomMax, zoomFit,
    addPoint, addWall, removePoint, removeWall, clearPage, clearSel, deleteSel, selectAllIn, clearSelection, groupSel, ungroupSel, moveSelBy, setGroupStyle, groupOfSel, fillGroup, toggleGroup, closeSel, fillSel, clearFillSel,
    addPage, addPageRect, openPage, removePage, duplicatePage, patchPage, moveSelectedPoints, addArc, autoUnion, setSelWallSW, bumpSelWallSW, setPointPos, setBulge, setCtrl, movePage, setGrid, filletCorner, applyBoolPage, boolSel, boolTwo, newObjectLayer, addItems, addLine, addArcNamed, closeComponent, addLayer, removeLayer, patchLayer, setActiveLayer, moveSelToLayer,
  };
}
export type CadApi = ReturnType<typeof useCad>;
