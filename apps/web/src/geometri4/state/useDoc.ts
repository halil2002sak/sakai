// geometri4/state/useDoc.ts - BELGE durumu: sayfa/nesne komutları + geri/ileri + localStorage
import { useCallback, useEffect, useRef, useState } from "react";
import type { Doc, Page, Point, Wall, Pt } from "../core/model";
import { curveAt } from "../core/model";
import { activePage, clone, findPoint, newDoc, newPage, prune, uid, withNewLayer } from "../core/model";
import { circleItem, lineItem, pageRectItem, rectItem } from "../core/doc";
import { selectedLoops, unionShapes, minusShapes, intersectShapes, detachLoops } from "../core/shapes";
import { splitWallAt, splitCtrl } from "../core/split";

const LS_KEY = "sakai_geometri4";

export function loadDoc(): Doc {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) { const d = JSON.parse(raw) as Doc; if (d?.pages?.length) return d; }
  } catch { /* yok */ }
  return newDoc();
}

export function useDoc() {
  const [doc, setDoc] = useState<Doc>(loadDoc);
  const docRef = useRef(doc); docRef.current = doc;
  const past = useRef<string[]>([]);
  const future = useRef<string[]>([]);
  const [, force] = useState(0);
  const redraw = useCallback(() => force((n) => n + 1), []);

  // localStorage yazımı debounce: her zoom/clic frame'inde senkron yazım yapma (perf); 250ms sonra ve kapanırken
  useEffect(() => {
    const t = setTimeout(() => { try { localStorage.setItem(LS_KEY, JSON.stringify(doc)); } catch { /* dolu */ } }, 250);
    return () => clearTimeout(t);
  }, [doc]);
  useEffect(() => {
    const flush = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(doc)); } catch { /* dolu */ } };
    window.addEventListener("beforeunload", flush);
    return () => window.removeEventListener("beforeunload", flush);
  }, [doc]);

  const snap = () => JSON.stringify(doc);
  const pushUndo = useCallback((s?: string) => { past.current.push(s ?? JSON.stringify(doc)); if (past.current.length > 150) past.current.shift(); future.current = []; }, [doc]);
  const undo = useCallback(() => { if (!past.current.length) return; future.current.push(JSON.stringify(doc)); setDoc(JSON.parse(past.current.pop()!) as Doc); }, [doc]);
  const redo = useCallback(() => { if (!future.current.length) return; past.current.push(JSON.stringify(doc)); setDoc(JSON.parse(future.current.pop()!) as Doc); }, [doc]);

  const pageOf = (d: Doc) => activePage(d);
  const updatePage = useCallback((pid: string, fn: (p: Page) => Page) => setDoc((d) => ({ ...d, pages: d.pages.map((p) => (p.id === pid ? fn(p) : p)) })), []);
  const updateActive = useCallback((fn: (p: Page) => Page) => setDoc((d) => { const id = activePage(d).id; return { ...d, pages: d.pages.map((p) => (p.id === id ? fn(p) : p)) }; }), []);

  // ---- NESNE KOMUTLARI (sayfa aktif) ----
  /** yeni nesne (çizgi/dikdörtgen/daire) ekle → kendi katmanı ("Çizgi N"…) */
  const addObject = useCallback((name: (n: number) => string, fn: (pg: Page) => { points: Point[]; walls: Wall[] } | null) => {
    pushUndo();
    updateActive((pg) => {
      const it = fn(pg); if (!it || !it.walls.length) return pg;
      const n = pg.layers.length + 1;
      const next = prune(withNewLayer(pg, name(n), it.points, it.walls));
      // NOT: otomatik kesişim bölme YOK (Adobe gibi: şekiller birbirini bozmaz; bölme sadece Shape Builder/komutla)
      return next;
    });
  }, [pushUndo, updateActive]);
  /** duvar ekle: iki uç — verilen kolon id'si varsa o kolon, yoksa yeni kolon (Kolon aracıyla elle konmuş kolon da seçilebilir) */
  const addLine = useCallback((ax: number, ay: number, bx: number, by: number, sw?: number, p0?: string, p1?: string) =>
    addObject((n) => `Duvar ${n}`, (pg) => {
      const pa = p0 ? pg.points.find((q) => q.id === p0) ?? null : null;
      const pb = p1 ? pg.points.find((q) => q.id === p1) ?? null : null;
      if (pa && pb && pa.id !== pb.id) {
        if (pg.walls.some((w) => (w.a === pa.id && w.b === pb.id) || (w.a === pb.id && w.b === pa.id))) return null;
        return { points: [], walls: [{ id: uid("w"), a: pa.id, b: pb.id, ...(sw && sw > 0 ? { sw } : {}) }] };
      }
      const qa: Point = pa ?? { id: uid("n"), x: ax, y: ay };
      const qb: Point = pb ?? { id: uid("n"), x: bx, y: by };
      return {
        points: [...(pa ? [] : [qa]), ...(pb ? [] : [qb])],
        walls: [{ id: uid("w"), a: qa.id, b: qb.id, ...(sw && sw > 0 ? { sw } : {}) }],
      };
    }), [addObject]);
  /** duvarın üstündeki (x,y) noktasında kolon oluştur ve duvarı oradan ikiye böl → yeni kolonun id'si (T bağlantı) */
  const attachWall = useCallback((wallId: string, x: number, y: number): string | null => {
    const pg = activePage(docRef.current);
    const w = pg.walls.find((q) => q.id === wallId); if (!w) return null;
    const res = splitWallAt(pg, w, x, y); if (!res) return null;
    pushUndo();
    updateActive(() => res.page);
    return res.pointId;
  }, [pushUndo, updateActive]);
  /** cımbız: duvarın t0..t1 bölümünü kesip al → kalan parçalar (0..t0 ve t1..1) yerinde; eğride ctrl korunur */
  const cutWall = useCallback((wid: string, t0: number, t1: number): boolean => {
    const pg = activePage(docRef.current);
    const w = pg.walls.find((q) => q.id === wid); if (!w) return false;
    const a = findPoint(pg, w.a), b = findPoint(pg, w.b); if (!a || !b) return false;
    if (t1 - t0 < 0.01) return false;
    const A: Pt = [a.x, a.y], B: Pt = [b.x, b.y];
    const P0 = curveAt(a, b, w.ctrl, t0), P1 = curveAt(a, b, w.ctrl, t1);
    // uç noktaları: t0 ve t1'deki noktalar (varsa mevcut nokta)
    const pointAt = (xy: Pt, layer?: string): Point => {
      const ex = pg.points.find((q) => Math.hypot(q.x - xy[0], q.y - xy[1]) <= 0.6);
      if (ex) return ex;
      const q: Point = { id: uid("n"), x: xy[0], y: xy[1], ...(layer ? { layer } : {}) };
      pg.points.push(q); return q;
    };
    const q0 = pointAt(P0, w.layer), q1 = pointAt(P1, w.layer);
    // kalan parçalar: [a→q0] ve [q1→b] (ctrl varsa Casteljau ile)
    const makeCtrl = (fromT: number, toT: number): Pt | undefined => {
      if (!w.ctrl) return undefined;
      const s1 = splitCtrl(A, w.ctrl, B, fromT);
      if (toT >= 1) return s1.c2;
      // sağ parçadan [0, (toT-fromT)/(1-fromT)] → sol
      const sub = splitCtrl(curveAt(a, b, w.ctrl, fromT), s1.c2, B, (toT - fromT) / (1 - fromT));
      return sub.c1;
    };
    const left: Wall = { ...w, id: w.id, a: w.a, b: q0.id, ...(w.ctrl ? { ctrl: makeCtrl(0, t0) } : {}) };
    const right: Wall = { ...w, id: uid("w"), a: q1.id, b: w.b, ...(w.ctrl ? { ctrl: makeCtrl(t1, 1) } : {}) };
    pushUndo();
    updateActive((p2) => prune({ ...p2, points: [...p2.points], walls: p2.walls.flatMap((x2) => (x2.id === w.id ? [left, right] : [x2])) }));
    return true;
  }, [pushUndo, updateActive]);
  /** kolon ekle (nokta) — duvarsız da kalır; varsa aynı yere ikinci kolon koymaz */
  const addPoint = useCallback((x: number, y: number) => {
    pushUndo();
    updateActive((pg) => {
      if (pg.points.some((q) => Math.hypot(q.x - x, q.y - y) <= 2)) return pg;
      const q: Point = { id: uid("n"), x, y };
      const n = pg.layers.length + 1;
      return prune(withNewLayer(pg, `Kolon ${n}`, [q], []));
    });
  }, [pushUndo, updateActive]);
  const addRect = useCallback((x0: number, y0: number, x1: number, y1: number, sw?: number) =>
    addObject((n) => `Dikdörtgen ${n}`, () => rectItem(x0, y0, x1, y1, sw)), [addObject]);
  const addCircle = useCallback((cx: number, cy: number, r: number, sw?: number) =>
    addObject((n) => `Daire ${n}`, () => circleItem(cx, cy, r, sw)), [addObject]);

  /** nokta taşı (tutamaç sürükleme) — sayfa-yerel konum; undo meta'da bir kez */
  const setPoint = useCallback((pid: string, x: number, y: number, undo = true) => {
    if (undo) pushUndo();
    updateActive((pg) => ({ ...pg, points: pg.points.map((q) => (q.id === pid ? { ...q, x, y } : q)) }));
  }, [pushUndo, updateActive]);
  /** nokta kümesini taşı (dx,dy) — canlı; undo meta'da bir kez */
  /** duvar orta tutamağı → bezier kontrol noktası (undefined = düz çizgi) */
  const setWallCtrl = useCallback((wid: string, ctrl: [number, number] | undefined) => {
    updateActive((pg) => ({ ...pg, walls: pg.walls.map((w) => (w.id === wid ? { ...w, ctrl } : w)) }));
  }, [updateActive]);
  /** nokta kümesini + bağlı duvarların bezier kontrol noktalarını (ctrl) taşı */
  const movePoints = useCallback((ids: string[], dx: number, dy: number, wallIds?: string[]) => {
    if (!ids.length) return;
    const idSet = new Set(ids); const wSet = wallIds ? new Set(wallIds) : null;
    updateActive((pg) => ({
      ...pg,
      points: pg.points.map((q) => (idSet.has(q.id) ? { ...q, x: q.x + dx, y: q.y + dy } : q)),
      walls: pg.walls.map((w) => {
        if (!w.ctrl) return w;
        if (wSet ? !wSet.has(w.id) : !(idSet.has(w.a) || idSet.has(w.b))) return w;
        return { ...w, ctrl: [w.ctrl[0] + dx, w.ctrl[1] + dy] as [number, number] };
      }),
    }));
  }, [updateActive]);
  /** seçili duvarların dolgusunu ayarla (renk) / kaldır */
  const fillWalls = useCallback((ids: Set<string>, color: string | undefined) => {
    if (!ids.size) return;
    pushUndo();
    updateActive((pg) => ({ ...pg, walls: pg.walls.map((w) => (ids.has(w.id) ? { ...w, fill: color } : w)) }));
  }, [pushUndo, updateActive]);
  /** shape builder: seçili döngüleri `op` ile birleştir/çıkar/kesiştir. Yeni döngü ekler, eski duvarları siler; seçim sonuca geçer. */
  const combineSelection = useCallback((ids: Set<string>, op: "union" | "minus" | "intersect"): Set<string> => {
    const pg = activePage(docRef.current);
    const loops = selectedLoops(pg, ids);
    const res = op === "union" ? unionShapes(pg, loops) : op === "minus" ? minusShapes(pg, loops) : intersectShapes(pg, loops);
    if (!res) return new Set();
    // renk koruma: seçili duvarlarda bir dolgu varsa sonuca da uygula
    const col = pg.walls.find((w) => ids.has(w.id) && w.fill)?.fill;
    const added = col ? res.walls.map((w) => ({ ...w, fill: col })) : res.walls;
    pushUndo();
    updateActive((p2) => prune({
      ...p2,
      points: [...p2.points, ...res.points],
      walls: [...p2.walls.filter((w) => !ids.has(w.id)), ...added],
    }));
    return new Set(added.map((w) => w.id));
  }, [pushUndo, updateActive]);
  /** shape builder "ayır": seçili döngülerin sınır duvarlarını klonla → bağımsız şekil (komşularla paylaşılan sınır kopar) */
  const detachSelection = useCallback((ids: Set<string>): number => {
    const pg = activePage(docRef.current);
    const loops = selectedLoops(pg, ids);
    if (!loops.length) return 0;
    // döngü duvarları + noktaları klonlanır (yeni id), orijinaller kalır → seçili bölge artık bağımsız
    const points: Point[] = []; const walls: Wall[] = [];
    for (const lp of loops) {
      const map = new Map<string, string>();
      for (const pid of lp) {
        const p = findPoint(pg, pid); if (!p) continue;
        const id = uid("n"); map.set(pid, id); points.push({ id, x: p.x, y: p.y });
      }
      for (let i = 0; i < lp.length; i++) {
        const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
        const w = pg.walls.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
        if (!w) continue; const na = map.get(a), nb = map.get(b); if (!na || !nb) continue;
        walls.push({ ...w, id: uid("w"), a: na, b: nb });
      }
    }
    if (!walls.length) return 0;
    pushUndo();
    updateActive((p2) => prune({ ...p2, points: [...p2.points, ...points], walls: [...p2.walls, ...walls] }));
    return walls.length;
  }, [pushUndo, updateActive]);
  /** geriye uyum: birleştir */
  const unionSelection = useCallback((ids: Set<string>): boolean => {
    return combineSelection(ids, "union").size > 0;
  }, [combineSelection]);
  /** duvar sil (silgi) — tek undo */
  const removeWall = useCallback((wid: string) => { pushUndo(); updateActive((pg) => prune({ ...pg, walls: pg.walls.filter((w) => w.id !== wid) })); }, [pushUndo, updateActive]);
  /** seçili duvarları sil */
  const removeWalls = useCallback((ids: Set<string>) => { if (!ids.size) return; pushUndo(); updateActive((pg) => prune({ ...pg, walls: pg.walls.filter((w) => !ids.has(w.id)) })); }, [pushUndo, updateActive]);
  /** sayfayı temizle */
  const clearActive = useCallback(() => { pushUndo(); updateActive((pg) => ({ ...pg, points: [], walls: [], layers: [], activeLayer: undefined })); }, [pushUndo, updateActive]);

  // ---- SAYFA KOMUTLARI ----
  const openPage = useCallback((pid: string) => setDoc((d) => ({ ...d, activePage: pid })), []);
  const addPageRect = useCallback((x0: number, y0: number, x1: number, y1: number) => {
    pushUndo();
    setDoc((d) => { const p = pageRectItem(d, x0, y0, x1, y1); return { ...d, pages: [...d.pages, p], activePage: p.id }; });
  }, [pushUndo]);
  const removePage = useCallback((pid: string) => {
    pushUndo();
    setDoc((d) => {
      let pages = d.pages.filter((p) => p.id !== pid);
      if (!pages.length) pages = [newPage(1)];
      const activePage = d.activePage === pid || !pages.some((p) => p.id === d.activePage) ? pages[pages.length - 1]!.id : d.activePage;
      return { ...d, pages, activePage };
    });
  }, [pushUndo]);
  const duplicatePage = useCallback((pid: string) => {
    pushUndo();
    setDoc((d) => {
      const src = d.pages.find((p) => p.id === pid); if (!src) return d;
      const cp = clone(src); cp.id = uid("p"); cp.name = `${src.name} kopya`;
      cp.x = Math.max(...d.pages.map((p) => p.x + p.w)) + 160;
      return { ...d, pages: [...d.pages, cp], activePage: cp.id };
    });
  }, [pushUndo]);
  const movePage = useCallback((pid: string, x: number, y: number) => updatePage(pid, (p) => ({ ...p, x: Math.round(x), y: Math.round(y) })), [updatePage]);
  const sizePage = useCallback((pid: string, w: number, h: number) => updatePage(pid, (p) => ({ ...p, w: Math.max(60, Math.round(w)), h: Math.max(60, Math.round(h)) })), [updatePage]);
  const patchPage = useCallback((pid: string, patch: Partial<Page>) => updatePage(pid, (p) => ({ ...p, ...patch })), [updatePage]);

  const setGrid = useCallback((patch: Partial<Doc["grid"]>) => setDoc((d) => ({ ...d, grid: { ...d.grid, ...patch } })), []);
  const setZoom = useCallback((z: number) => setDoc((d) => ({ ...d, zoom: z })), []);
  const setSw = useCallback((sw: number) => setDoc((d) => ({ ...d, sw })), []);
  const setFill = useCallback((fillColor: string) => setDoc((d) => ({ ...d, fillColor })), []);

  void pageOf; void snap;
  return {
    doc, setDoc, undo, redo, redraw, canUndo: past.current.length > 0, canRedo: future.current.length > 0, pushUndo,
    addLine, addPoint, attachWall, cutWall, addRect, addCircle, setPoint, setWallCtrl, movePoints, fillWalls, combineSelection, unionSelection, detachSelection, removeWall, removeWalls, clearActive,
    openPage, addPageRect, removePage, duplicatePage, movePage, sizePage, patchPage,
    setGrid, setZoom, setSw, setFill,
  };
}
