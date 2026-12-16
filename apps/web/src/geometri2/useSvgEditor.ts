// geometri2/useSvgEditor.ts - SVG Editor durum kancasi: belge, gecmis, zoom, kalem, boolean, katman, sayfa
import { useEffect, useRef, useState } from "react";
import type { Doc, Grid, Layer, Look, Page, Pt, Shape } from "./model";
import { DEFAULT_GRID, DEFAULT_LAYER, ZOOMS, clamp, clone, groupBBox, handlesFor, moveShape, newDoc, newPage, resizeBox, sBBox, scaleShape, smoothAll, toPoly, uid } from "./model";
import { drawCanvas, drawMini, drawPreviewPen, type Paint, type View } from "./draw";
import { originFor, scaleFor, snapVal } from "./view";
import { snapBox, type SnapLine, type SnapTarget } from "./snap";
import { applyBool, type BoolOp } from "./boolean";

const LS_KEY = "sakai_svg_editor_v2";

export type PenMode = "free" | "rect" | "circle" | "line" | "triangle";
export type Tool = "select" | "pen" | "node" | "round" | "erase" | "hand";
export type Drag =
  | { kind: "pan"; sx: number; sy: number; ox: number; oy: number }
  | { kind: "move"; sx: number; sy: number; origs: Record<string, Shape> }
  | { kind: "resize"; id: string; handle: string; orig: Shape }
  | { kind: "resize-group"; handle: string; origs: Record<string, Shape>; gbox: { x: number; y: number; w: number; h: number } }
  | { kind: "marquee"; sx: number; sy: number; cx: number; cy: number; add: Set<string> }
  | { kind: "page-move"; pid: string; sx: number; sy: number; ox: number; oy: number }
  | { kind: "page-resize"; pid: string; handle: string; orig: Page }
  | { kind: "vertex"; id: string; index: number; handle?: string; orig?: Shape; sx?: number; sy?: number }
  | { kind: "kink"; id: string; index: number; which: "out" | "in" }
  | { kind: "edge"; id: string; edge: number; sx: number; sy: number; pts0: Pt[] }
  | { kind: "vertex-multi"; id: string; idxs: number[]; sx: number; sy: number; pts0: Pt[] };

export function loadDoc(): Doc {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { const d = JSON.parse(raw) as Doc; if (d?.pages?.length) return d; }
  } catch { /* yok */ }
  return newDoc();
}

export function useSvgEditor() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const viewRef = useRef<View>({ ox: 0, oy: 0, zoom: 0.5 });
  const snapLinesRef = useRef<SnapLine[]>([]);
  const pendingRef = useRef<{ start: Pt } | null>(null);
  const draftRef = useRef<Shape | null>(null);
  const freeRef = useRef<Pt[] | null>(null);
  const pastRef = useRef<string[]>([]);
  const futureRef = useRef<string[]>([]);
  const [, force] = useState(0);

  const [doc, setDoc] = useState<Doc>(loadDoc);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [vertSel, setVertSel] = useState<Record<string, Set<number>>>({}); // sekilId -> secili nokta indeksleri
  const [tool, setTool] = useState<Tool>("select");
  const [penMode, setPenMode] = useState<PenMode>("free");
  const [preview, setPreview] = useState(false);
  const [roundRadius, setRoundRadius] = useState(24);
  const [hover, setHover] = useState<{ kind: "vertex" | "edge" | "body" | "handle"; id: string; idx?: number; h?: string } | null>(null);
  const [cursorStyle, setCursorStyle] = useState("default");
  const [showGrid, setShowGrid] = useState(true);
  const [status, setStatus] = useState("");
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [style, setStyle] = useState<{ fill: string | null; stroke: string | null; sw: number; opacity: number; look: Look }>({ fill: "#f1efe8", stroke: null, sw: 2, opacity: 1, look: "dolu" });

  const page: Page = doc.pages.find((p) => p.id === doc.activePage) ?? doc.pages[0] ?? newDoc().pages[0]!;
  const snapshot = () => JSON.stringify(doc);
  const update = (fn: (d: Doc) => Doc) => setDoc(fn);
  const updatePage = (pid: string, fn: (p: Page) => Page) => setDoc((d) => ({ ...d, pages: d.pages.map((p) => (p.id === pid ? fn(p) : p)) }));

  // kalici kayit
  useEffect(() => { try { localStorage.setItem(LS_KEY, JSON.stringify(doc)); } catch { /* dolu */ } }, [doc]);

  // gecmis
  const pushUndo = (snap?: string) => { pastRef.current.push(snap ?? snapshot()); if (pastRef.current.length > 120) pastRef.current.shift(); futureRef.current = []; };
  const undo = () => { if (!pastRef.current.length) return; futureRef.current.push(snapshot()); setDoc(JSON.parse(pastRef.current.pop()!) as Doc); };
  const redo = () => { if (!futureRef.current.length) return; pastRef.current.push(snapshot()); setDoc(JSON.parse(futureRef.current.pop()!) as Doc); };

  // gorunum
  const scale = (W: number, H: number) => scaleFor(doc.zoom, W, H, page);
  const snapW = (v: number, s: number, axis: "x" | "y") => snapVal(v, doc.grid, s, axis, 12);
  const toWorld = (sx: number, sy: number, v: View) => ({ x: (sx - v.ox) / v.zoom, y: (sy - v.oy) / v.zoom });
  const zoomTo = (z: number) => setDoc((d) => ({ ...d, zoom: clamp(Math.round(z / 5) * 5, 5, 100) }));
  const stepZoom = (dir: number) => setDoc((d) => { const i = ZOOMS.indexOf(clamp(Math.round(d.zoom / 5) * 5, 5, 100)); return { ...d, zoom: ZOOMS[clamp(i + dir, 0, ZOOMS.length - 1)]! }; });

  // cizim dongusu
  const buildPaint = (): Paint | null => {
    const cv = canvasRef.current, st = stageRef.current;
    if (!cv || !st) return null;
    const W = st.clientWidth, H = st.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + "px"; cv.style.height = H + "px"; }
    if (!dragRef.current || dragRef.current.kind !== "pan") {
      const sc = scale(W, H);
      const o = originFor(W, H, page, sc);
      viewRef.current = { ox: o.ox, oy: o.oy, zoom: sc };
    }
    const p: Paint = { cv, W, H, doc, page, view: viewRef.current, selection, draft: draftRef.current, freePts: freeRef.current, preview, showGrid, snapLines: snapLinesRef.current, drag: dragRef.current, tool, vertSel, hover };
    drawCanvas(p);
    if (miniRef.current) drawMini(miniRef.current, p);
    if (previewRef.current) drawPreviewPen(previewRef.current, p);
    return p;
  };
  const draw = () => { buildPaint(); };
  const redraw = () => force((n) => n + 1);
  useEffect(() => { draw(); });
  useEffect(() => {
    const st = stageRef.current; if (!st) return;
    const ro = new ResizeObserver(() => draw()); ro.observe(st);
    return () => ro.disconnect();
  }, [doc, selection, preview, showGrid, tool, penMode, style, page.id, vertSel, hover]);

  // ---- sekil islemleri ----
  const activeLayerId = page.layers[0]?.id ?? "L1";
  const setShapes = (pid: string, shapes: Shape[], undoSnap?: string) => { if (undoSnap) pushUndo(undoSnap); updatePage(pid, (p) => ({ ...p, shapes })); };
  const replaceShapes = (pid: string, shapes: Shape[]) => updatePage(pid, (p) => ({ ...p, shapes }));

  const makeShape = (kind: Shape["kind"], geom: Partial<Shape>): Shape => {
    const look = style.look;
    const filled = style.fill && look === "dolu";
    return {
      id: uid("s"), kind, ...geom, layer: activeLayerId,
      fill: filled ? style.fill : null, stroke: look === "cizgi" ? (style.stroke ?? style.fill) : (style.stroke ?? null),
      sw: style.sw, opacity: style.opacity, look,
    } as Shape;
  };

  // kalem: her sey tek tip (poly/line) uretir -> tasima/boyutlandirma/dugum hepsinde ayni
  const penDraft = (mode: PenMode, start: Pt, px: number, py: number, shift: boolean): Shape | null => {
    const dx = px - start[0], dy = py - start[1];
    if (mode === "line") {
      let ex = px, ey = py;
      if (shift) { const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4); const l = Math.hypot(dx, dy); ex = start[0] + Math.cos(a) * l; ey = start[1] + Math.sin(a) * l; }
      return makeShape("line", { pts: [[start[0], start[1]], [ex, ey]], stroke: style.stroke ?? style.fill, sw: style.sw });
    }
    if (mode === "rect") {
      let x1 = px, y1 = py;
      if (shift) { const m = Math.max(Math.abs(dx), Math.abs(dy)); x1 = start[0] + Math.sign(dx || 1) * m; y1 = start[1] + Math.sign(dy || 1) * m; }
      return makeShape("poly", { pts: [[start[0], start[1]], [x1, start[1]], [x1, y1], [start[0], y1]], closed: true });
    }
    if (mode === "triangle") {
      let x1 = px, y1 = py;
      if (shift) { const m = Math.max(Math.abs(dx), Math.abs(dy)); x1 = start[0] + Math.sign(dx || 1) * m; y1 = start[1] + Math.sign(dy || 1) * m; }
      // taban: baslangic-sag alt; tepe: orta ust (surukleme yonu de verebilir ama sade tut)
      return makeShape("poly", { pts: [[start[0], y1], [x1, y1], [(start[0] + x1) / 2, start[1]]], closed: true });
    }
    // circle: baslangic merkez, bitis yaricap -> 32 noktali poly
    if (mode === "circle") {
      const r = Math.max(0.01, Math.hypot(dx, dy)); const N = 32; const pts: Pt[] = [];
      for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2; pts.push([start[0] + Math.cos(a) * r, start[1] + Math.sin(a) * r]); }
      return makeShape("poly", { pts, closed: true });
    }
    return null;
  };

  const commit = (s: Shape | null, undoSnap?: string) => {
    if (!s || s.id === "__draft") { draftRef.current = null; pendingRef.current = null; draw(); return; }
    draftRef.current = null; pendingRef.current = null;
    if (!s) { draw(); return; }
    if (s.kind === "circle" && (s.r ?? 0) < 0.01) { draw(); return; }
    if (s.kind === "rect" && ((s.w ?? 0) < 0.01 || (s.h ?? 0) < 0.01)) { draw(); return; }
    setShapes(page.id, [...page.shapes, s], undoSnap ?? snapshot());
    setSelection(new Set([s.id]));
  };

  // ---- snap hedefleri: sayfa kenarlari + diger sekiller (bbox) ----
  const snapTargets = (excludeIds: Set<string>): SnapTarget[] => {
    const t: SnapTarget[] = [{ id: "__page__", x: page.x, y: page.y, w: page.w, h: page.h }];
    for (const pg of doc.pages) if (pg.id !== page.id) t.push({ id: pg.id, x: pg.x, y: pg.y, w: pg.w, h: pg.h });
    for (const s of page.shapes) if (!excludeIds.has(s.id)) { const b = sBBox(s); t.push({ id: s.id, x: page.x + b.x, y: page.y + b.y, w: b.w, h: b.h }); }
    return t;
  };
  const pageOrigin = { x: page.x, y: page.y };

  // ---- sayfa islemleri (tek editor: sayfa ekle/sil/sira/sec, tasi/boyutlandir) ----
  const addPage = () => {
    pushUndo();
    const x = doc.pages.length ? Math.max(...doc.pages.map((p) => p.x + p.w)) + 160 : 0;
    const p = newPage(doc.pages.length + 1, x, 0);
    setDoc((d) => ({ ...d, pages: [...d.pages, p], activePage: p.id }));
    setSelection(new Set());
  };
  const openPage = (pid: string) => { setDoc((d) => ({ ...d, activePage: pid })); setSelection(new Set()); };
  const removePage = (pid: string) => {
    if (doc.pages.length <= 1) { setStatus("Son sayfa silinemez"); return; }
    pushUndo();
    setDoc((d) => { const pages = d.pages.filter((p) => p.id !== pid); return { ...d, pages, activePage: d.activePage === pid ? pages[0]!.id : d.activePage }; });
  };
  const patchPage = (pid: string, patch: Partial<Page>) => updatePage(pid, (p) => ({ ...p, ...patch }));
  const movePage = (pid: string, dx: number, dy: number) => updatePage(pid, (p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
  const reorderPage = (pid: string, dir: number) => setDoc((d) => { const i = d.pages.findIndex((p) => p.id === pid); const j = i + dir; if (i < 0 || j < 0 || j >= d.pages.length) return d; const pages = [...d.pages]; [pages[i], pages[j]] = [pages[j]!, pages[i]!]; return { ...d, pages }; });

  // ---- katman islemleri ----
  const addLayer = () => setDoc((d) => ({ ...d, pages: d.pages.map((p) => (p.id === d.activePage ? { ...p, layers: [{ id: uid("L"), name: `Katman ${p.layers.length + 1}`, locked: false, hidden: false }, ...p.layers] } : p)) }));
  const patchLayer = (lid: string, patch: Partial<Layer>) => updatePage(page.id, (p) => ({ ...p, layers: p.layers.map((l) => (l.id === lid ? { ...l, ...patch } : l)) }));
  const moveLayer = (lid: string, dir: number) => updatePage(page.id, (p) => { const i = p.layers.findIndex((l) => l.id === lid), j = i + dir; if (i < 0 || j < 0 || j >= p.layers.length) return p; const ls = [...p.layers]; [ls[i], ls[j]] = [ls[j]!, ls[i]!]; return { ...p, layers: ls }; });
  const removeLayer = (lid: string) => { if (page.layers.length <= 1) return; updatePage(page.id, (p) => ({ ...p, layers: p.layers.filter((l) => l.id !== lid), shapes: p.shapes.filter((s) => s.layer !== lid) })); };
  const assignLayer = (lid: string) => { if (!selection.size) return; pushUndo(); replaceShapes(page.id, page.shapes.map((s) => (selection.has(s.id) ? { ...s, layer: lid } : s))); };

  // ---- stil ----
  const applyStyle = (patch: Partial<Pick<Shape, "fill" | "stroke" | "sw" | "opacity" | "look">>) => {
    setStyle((st) => ({ ...st, ...patch }));
    if (selection.size) { pushUndo(); replaceShapes(page.id, page.shapes.map((s) => (selection.has(s.id) ? applyStyleTo(s, patch) : s))); }
  };
  function applyStyleTo(s: Shape, patch: Partial<Pick<Shape, "fill" | "stroke" | "sw" | "opacity" | "look">>): Shape {
    const n = { ...s, ...patch } as Shape;
    if (patch.look === "dolu") { n.fill = s.fill ?? (style.fill ?? "#f1efe8"); n.stroke = s.stroke ?? null; }
    if (patch.look === "cizgi") { n.fill = null; n.stroke = s.stroke ?? s.fill ?? (style.stroke ?? "#f1efe8"); if (!(n.sw > 0)) n.sw = 2; }
    return n;
  }

  // ---- boolean ----
  const runBool = (op: BoolOp) => {
    const sel = page.shapes.filter((s) => selection.has(s.id));
    if (sel.length < 2) { setStatus("Boolean için en az 2 şekil seç"); return; }
    pushUndo();
    const res = applyBool(sel, op);
    const ids = new Set(sel.map((s) => s.id));
    const others = page.shapes.filter((s) => !ids.has(s.id));
    replaceShapes(page.id, [...others, ...res]);
    setSelection(new Set(res.map((s) => s.id)));
    setStatus(op === "union" ? "Birleştirildi" : op === "difference" ? "Çıkarıldı" : op === "intersection" ? "Kesildi" : "Fark alındı");
  };

  // ---- tasima / boyutlandirma ----
  const applyMove = (origs: Record<string, Shape>, dx: number, dy: number) => replaceShapes(page.id, page.shapes.map((s) => { const o = origs[s.id]; if (!o) return s; const cp = clone(o); moveShape(cp, dx, dy); return cp; }));
  const applyResize = (id: string, orig: Shape, handle: string, wx: number, wy: number, kare: boolean) => {
    const cp = clone(orig);
    if (cp.kind === "circle") {
      if (handle === "e" || handle === "w") cp.r = Math.max(0.01, Math.abs(wx - (orig.cx ?? 0))); else cp.r = Math.max(0.01, Math.abs(wy - (orig.cy ?? 0)));
    } else if (cp.kind === "poly" && handle.startsWith("v")) {
      const i = Number(handle.slice(1)); const pts = (orig.pts ?? []).map((p, k) => (k === i ? [wx, wy] as Pt : [p[0], p[1]] as Pt)); cp.pts = pts;
    } else { const ob = sBBox(orig); scaleShape(cp, ob, resizeBox(ob, handle, wx, wy, kare)); }
    replaceShapes(page.id, page.shapes.map((s) => (s.id === id ? cp : s)));
  };
  const applyResizeGroup = (origs: Record<string, Shape>, gbox: { x: number; y: number; w: number; h: number }, handle: string, wx: number, wy: number, kare: boolean) => {
    const nb = resizeBox(gbox, handle, wx, wy, kare);
    replaceShapes(page.id, page.shapes.map((s) => { const o = origs[s.id]; if (!o) return s; const cp = clone(o); scaleShape(cp, gbox, nb); return cp; }));
  };

  // ---- grid ----
  const setGrid = (patch: Partial<Grid>) => setDoc((d) => ({ ...d, grid: { ...d.grid, ...patch } }));

  // ---- yumusat ----
  const smoothSelected = () => {
    if (!selection.size) { setStatus("Yumuşatmak için şekil seç"); return; }
    pushUndo();
    replaceShapes(page.id, page.shapes.map((s) => (selection.has(s.id) ? toPoly(s, 0.22) : s)));
    setStatus("Yumuşatıldı");
  };

  // ---- akilli nokta: yuvarlatma + bezier kulp ----
  const selectedVerts = (s: Shape) => Array.from(vertSel[s.id] ?? []);
  const roundVerts = (r: number) => {
    // seç → uygula: yalnızca seçili noktalar yuvarlanır
    let any = false;
    for (const s of page.shapes) if (selection.has(s.id) && (vertSel[s.id]?.size ?? 0) > 0) any = true;
    if (!any) { setStatus("Önce nokta seç (noktalara tıkla)"); return; }
    pushUndo();
    const next = page.shapes.map((s) => {
      if (!selection.has(s.id) || !(s.kind === "poly" || s.kind === "line")) return s;
      const vs = vertSel[s.id]; const pts = s.pts ?? [];
      if (!vs || !vs.size) return s;
      const cr = [...(s.corners ?? new Array(pts.length).fill(0))];
      for (const i of vs) cr[i] = Math.max(0, r);
      while (cr.length < pts.length) cr.push(0);
      return { ...s, corners: cr };
    });
    replaceShapes(page.id, next);
    setStatus(`Seçili nokta(lar) yuvarlatıldı (${r}px)`);
  };
  const setKink = (id: string, index: number, which: "out" | "in", pt: Pt) => {
    pushUndo();
    replaceShapes(page.id, page.shapes.map((s) => {
      if (s.id !== id) return s;
      const kk = [...(s.kinks ?? [])];
      while (kk.length <= index) kk.push({});
      kk[index] = { ...kk[index], [which]: pt };
      return { ...s, kinks: kk };
    }));
  };
  const clearKinks = () => {
    pushUndo();
    replaceShapes(page.id, page.shapes.map((s) => (selection.has(s.id) && (s.kind === "poly" || s.kind === "line") ? { ...s, kinks: undefined, corners: undefined } : s)));
    setStatus("Düzleştirildi");
  };

  // ---- sil / kopyala ----
  const deleteSelected = () => { if (!selection.size) return; pushUndo(); replaceShapes(page.id, page.shapes.filter((s) => !selection.has(s.id))); setSelection(new Set()); };
  const duplicateSelected = () => {
    if (!selection.size) return; pushUndo();
    const copies = page.shapes.filter((s) => selection.has(s.id)).map((s) => { const cp = clone(s); cp.id = uid("s"); moveShape(cp, 40, 40); return cp; });
    setShapes(page.id, [...page.shapes, ...copies]); setSelection(new Set(copies.map((c) => c.id)));
  };

  return {
    finishFree: undefined as undefined | (() => void),
    refs: { canvasRef, stageRef, miniRef, previewRef, dragRef, viewRef, snapLinesRef, pendingRef, draftRef, freeRef, pastRef, futureRef },
    state: { doc, setDoc, selection, setSelection, vertSel, setVertSel, tool, setTool, penMode, setPenMode, roundRadius, setRoundRadius, hover, setHover, cursorStyle, setCursorStyle, preview, setPreview, showGrid, setShowGrid, status, setStatus, cursor, setCursor, style, setStyle },
    page, snapshot, pushUndo, undo, redo, update, updatePage, setShapes, replaceShapes, makeShape, penDraft, commit, draw, redraw, toWorld, snapW, zoomTo, stepZoom, snapTargets, pageOrigin, activeLayerId,
    addPage, openPage, removePage, patchPage, movePage, reorderPage, addLayer, patchLayer, moveLayer, removeLayer, assignLayer, applyStyle, runBool, applyMove, applyResize, applyResizeGroup, setGrid, deleteSelected, duplicateSelected, smoothSelected, roundVerts, setKink, clearKinks, selectedVerts,
  };
}

export type SvgApi = ReturnType<typeof useSvgEditor>;
