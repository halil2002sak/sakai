// geometri3/interact.ts - tek "Çiz" aracı (nokta + ip duvar + şekil) · Seç · Silgi · Kaydır
import type React from "react";
import type { Pt } from "./model";
import { boxSelect, nearestPoint, nearestWall, wallClosest, wallMid, wallPts } from "./model";
import { componentOfWall, shapeAtPoint } from "./boolean";
import type { CadApi } from "./useCad";
import { lockAngle } from "./view";

const tolW = (scale: number) => Math.max(0.8, 8 / scale); // ekran 8 px: ne goruyorsan onu sec

export function makeInteractions(api: CadApi) {
  const { refs, state } = api;
  const { dragRef, viewRef } = refs;
  const { doc, tool } = state;
  const page = api.page;

  const local = (e: { clientX: number; clientY: number }) => {
    const r = refs.canvasRef.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  };
  const toPage = (sx: number, sy: number) => {
    const w = api.toWorld(sx, sy, viewRef.current);
    return { x: w.x - page.x, y: w.y - page.y, wx: w.x, wy: w.y };
  };
  const scale = () => viewRef.current.zoom;
  const hoverKeyRef = { current: "" };
  const inPage = (p: { x: number; y: number }) => p.x >= 0 && p.y >= 0 && p.x <= page.w && p.y <= page.h;
  const hitMid = (x: number, y: number): string | null => {
    const tol = tolW(scale());
    for (const w of page.walls) { const m = wallMid(page, w); if (m && Math.hypot(m[0] - x, m[1] - y) <= tol * 1.1) return w.id; }
    return null;
  };
  const setCur = (c: string) => { if (state.cursorStyle !== c) state.setCursorStyle(c); };
  // hedef cozucu: nokta (10px) > duvar uzeri izdusum (10px) > hizalama (6px) > grid (yumusak)
  const resolveTarget = (x: number, y: number, z: number): { x: number; y: number; pointId?: string; wallId?: string } => {
    const np = nearestPoint(page, x, y, 10 / z);
    if (np) return { x: np.x, y: np.y, pointId: np.id };
    const nw = nearestWall(page, x, y, 10 / z);
    if (nw) { const cl = wallClosest(page, nw, x, y); if (cl) return { x: cl.x, y: cl.y, wallId: nw.id }; }
    return { x: api.snapW(x, "x"), y: api.snapW(y, "y") };
  };
  // cizgi hedefi: serbest ip icin yon kilidi (otomatik duzeltme) + hedefe oturma
  const resolveLine = (x0: number, y0: number, x: number, y: number, z: number, free: boolean) => {
    const tg = resolveTarget(x, y, z);
    if (tg.pointId || tg.wallId) return tg;
    if (state.autoFix && !free) { const [ax, ay] = lockAngle(x0, y0, x, y, z, 6, doc.grid.angle ?? 45); return { x: api.snapW(ax, "x"), y: api.snapW(ay, "y") }; }
    return tg;
  };
  // otomatik kapatma: bitis baslangica yakin mi (ekran 12 px)
  const snapClose = (x0: number, y0: number, x: number, y: number, z: number): boolean => state.autoFix && Math.hypot(x - x0, y - y0) * z <= 12;

  // ---- HELPERS: bir noktaya ip baslat (drag + zincir) ----
  const startChainFrom = (id: string, x: number, y: number, q: { x: number; y: number }) => {
    state.setChainFrom(id); state.setChainDraft([x, y]);
    dragRef.current = { kind: "draw", fromId: id, sx: q.x, sy: q.y } as never;
  };
  const finishChainStep = (from: string, x: number, y: number, z: number) => {
    const tg = resolveLine(page.points.find((p) => p.id === from)?.x ?? x, page.points.find((p) => p.id === from)?.y ?? y, x, y, z, false);
    const pid = tg.pointId ?? (() => { api.pushUndo(); return api.addPoint(tg.x, tg.y).id; })();
    if (pid === from) { state.setChainFrom(null); state.setChainDraft(null); state.setStatus("Zincir kapandı"); return; }
    api.pushUndo(); api.addWall(from, pid);
    state.setChainDraft(null); state.setChainFrom(pid);
    state.setStatus("Duvar eklendi — sonraki noktaya tıkla · Esc ile bitir");
  };

  const onDown = (e: React.PointerEvent) => {
    const cv = refs.canvasRef.current; if (!cv) return;
    cv.setPointerCapture(e.pointerId);
    const { sx, sy } = local(e);
    const q = toPage(sx, sy);
    const z = scale();
    // HER ARAÇTA sayfa etiketine (sayfanın üstündeki ad yazısı) bas → sayfayı SEÇ ve sürükle
    if (!e.altKey && e.button === 0) {
      const et = 22 / viewRef.current.zoom;
      const hitLabel = [...doc.pages].reverse().find((pg) => q.wx >= pg.x && q.wx <= pg.x + Math.max(pg.w, 90) && q.wy >= pg.y - et && q.wy <= pg.y);
      if (hitLabel && tool !== "page") {
        if (hitLabel.id !== page.id) { api.openPage(hitLabel.id); state.setStatus(`Sayfa seçildi: ${hitLabel.name}`); api.redraw(); return; }
        dragRef.current = { kind: "movepage", pid: hitLabel.id, sx: q.wx, sy: q.wy, ox: hitLabel.x, oy: hitLabel.y, u: false } as never;
        setCur("move"); return;
      }
    }
    // Kaydır aracında sayfa etiketine bas → sayfayı sürükle
    if (tool === "pan" && !e.altKey && e.button === 0) {
      const et = 22 / viewRef.current.zoom; // etiket şeridi yüksekliği (sayfa koordinatı)
      const hit = [...doc.pages].reverse().find((pg) => q.wx >= pg.x && q.wx <= pg.x + pg.w && q.wy >= pg.y - et && q.wy <= pg.y);
      if (hit) {
        api.openPage(hit.id);
        dragRef.current = { kind: "movepage", pid: hit.id, sx: q.wx, sy: q.wy, ox: hit.x, oy: hit.y, u: false } as never;
        setCur("move"); return;
      }
      // sayfa kutusunun sağ/alt kenarına yakınsan sürükle = sayfa boyutu (dikdörtgen gibi)
      const rEdge = doc.pages.find((pg) => q.wy >= pg.y && q.wy <= pg.y + pg.h && Math.abs(q.wx - (pg.x + pg.w)) <= 10 / viewRef.current.zoom);
      if (rEdge) { dragRef.current = { kind: "sizepage", pid: rEdge.id, sx: q.wx, w: rEdge.w, u: false } as never; setCur("ew-resize"); return; }
      const bEdge = doc.pages.find((pg) => q.wx >= pg.x && q.wx <= pg.x + pg.w && Math.abs(q.wy - (pg.y + pg.h)) <= 10 / viewRef.current.zoom);
      if (bEdge) { dragRef.current = { kind: "sizepage", pid: bEdge.id, sy: q.wy, h: bEdge.h, u: false } as never; setCur("ns-resize"); return; }
      const rb = doc.pages.find((pg) => Math.abs(q.wx - (pg.x + pg.w)) <= 10 / viewRef.current.zoom && Math.abs(q.wy - (pg.y + pg.h)) <= 10 / viewRef.current.zoom);
      if (rb) { dragRef.current = { kind: "sizepage", pid: rb.id, sx: q.wx, sy: q.wy, w: rb.w, h: rb.h, u: false } as never; setCur("nwse-resize"); return; }
    }
    if (e.button === 1 || e.altKey || tool === "pan") { dragRef.current = { kind: "pan", sx, sy, ox: viewRef.current.ox, oy: viewRef.current.oy } as never; setCur("grabbing"); return; }
    if (e.button !== 0) return;
    // sayfa zorunlu değil: sayfa kutusunun dışında da çizebilirsin (pan yalnızca Kaydır aracı / orta tuş / Alt)
    const np = nearestPoint(page, q.x, q.y, tolW(z) * 1.2);
    const nw = nearestWall(page, q.x, q.y, tolW(z));
    const mid = tool === "draw" ? hitMid(q.x, q.y) : null;

    // ---- SILGI: tık = değdiği şeyi sil (yoksa hiçbir şey) ----
    if (tool === "eraser") {
      if (nw) { api.removeWall(nw.id); state.setStatus("Silindi"); api.redraw(); return; }
      if (np) { api.removePoint(np.id); state.setStatus("Silindi"); api.redraw(); return; }
      state.setStatus("Silmek için bir çizgiye tıkla"); api.redraw(); return;
    }
    // ---- SEÇ: şeklin içine/duvarına tık = seç · tekrar tık = bırak · boş sürükle = kutu seçimi ----
    if (tool === "select") {
      const sp = shapeAtPoint(page, q.x, q.y);
      const comp = sp ? sp : (nw ? componentOfWall(page, nw.id)?.walls ?? null : null);
      if (comp) {
        const cur = state.selWalls;
        const same = cur.size === comp.size && [...comp].every((w) => cur.has(w));
        if (same) { state.setSelWalls(new Set()); state.setStatus("Seçim bırakıldı"); }
        else { state.setSelWalls(new Set(comp)); state.setStatus("Şekil seçildi"); }
        state.setSelPts(new Set());
      } else {
        // boş alan: sürükle = kutu seçimi, tık = bırak
        dragRef.current = { kind: "box", sx: q.x, sy: q.y, ox: q.x, oy: q.y } as never;
      }
      api.redraw(); return;
    }
    // ---- SAYFA: sürükle = yeni sayfa kutusu (dikdörtgen gibi) ----
    if (tool === "page") {
      dragRef.current = { kind: "newpage", sx: q.wx, sy: q.wy, ox: q.wx, oy: q.wy } as never;
      api.redraw(); return;
    }
    // ---- DIKDÖRTGEN: sürükle = kutu (4 çizgi, biter) ----
    if (tool === "rect") {
      dragRef.current = { kind: "rect", sx: api.snapW(q.x, "x"), sy: api.snapW(q.y, "y"), ox: q.x, oy: q.y } as never;
      api.redraw(); return;
    }
    // ---- CIZ (tek arac: kalem + yuvarlak/pergel) ----
    // 1) pergel: merkez noktasina bas -> surukle = yaricap + aci (360 = tam daire)
    if (tool === "circle") {
      const cx = api.snapW(q.x, "x"), cy = api.snapW(q.y, "y");
      dragRef.current = { kind: "compass", cx, cy, sx: q.x, sy: q.y, a0: 0, r: 0 } as never;
      api.redraw(); return;
    }
    // noktaya bas = oradan sürükle yeni çizgi (önce nokta: uçlardan yeni çizgi başlatmak için)
    if (np) {
      dragRef.current = { kind: "draw", fromId: np.id, sx: q.x, sy: q.y } as never;
      api.redraw(); return;
    }
    // duvara bas = tut/bük (sürükle)
    if (nw) {
      const cl = wallClosest(page, nw, q.x, q.y);
      if (cl) {
        state.setHoverWall(nw.id);
        dragRef.current = { kind: "bulge", wall: nw.id, sx: q.x, sy: q.y, at: [cl.x, cl.y], t: cl.t } as never;
        return;
      }
    }
    // boşluğa bas = sürükle yeni çizgi (bırak = tek çizgi, biter)
    dragRef.current = { kind: "draw", fromId: null, sx: q.x, sy: q.y } as never;
    api.redraw(); return;
  };

  // noktayi tasi (tekil/coklu, anlik)
  function startMove(np: { id: string; x: number; y: number }, q: { x: number; y: number }, select: boolean) {
    const inSel = state.selPts.has(np.id);
    const ids = inSel ? Array.from(state.selPts) : [np.id];
    if (select && !inSel) state.setSelPts(new Set([np.id]));
    const orig: Record<string, Pt> = {};
    for (const id of ids) { const q0 = page.points.find((z) => z.id === id); if (q0) orig[id] = [q0.x, q0.y]; }
    dragRef.current = { kind: "movept", id: np.id, sx: q.x, sy: q.y, ox: np.x, oy: np.y, ids, orig } as never;
  }

  const onMove = (e: React.PointerEvent) => {
    const { sx, sy } = local(e);
    const q = toPage(sx, sy);
    const z = scale();
    state.setCursor({ x: Math.round(q.wx), y: Math.round(q.wy) }); // dünya koordinatı (sayfa taşınsa da sabit)
    const d = dragRef.current as unknown as null | { kind: string; sx: number; sy: number; ox?: number; oy?: number; fromId?: string | null; wall?: string; id?: string };
    if (!d) {
      // sayfa dışı da çizilebilir alan
      const np = nearestPoint(page, q.x, q.y, tolW(z) * 1.2);
      const nw = nearestWall(page, q.x, q.y, tolW(z));
      const m = tool === "draw" ? hitMid(q.x, q.y) : null;
      state.setHoverMid(m); state.setHoverPoint(np?.id ?? null); state.setHoverWall(np ? null : (nw?.id ?? null));
      // hover değiştiyse ipucunu güncelle (her mouse hareketinde değil — tıklama mesajını ezmesin)
      const hk = `${tool}|${np?.id ?? ""}|${nw?.id ?? ""}`;
      if (hoverKeyRef.current !== hk) {
        hoverKeyRef.current = hk;
        const st = nw && !np ? (tool === "eraser" ? "Duvar — sil" : "Duvar") : np ? (tool === "eraser" ? "Nokta — sil" : "Nokta") : tool === "draw" ? "Sürükle = çizgi · duvardan tut = bük" : tool === "select" ? "Şekle tıkla = seç · boş sürükle = kutu seçimi" : tool === "eraser" ? "Tık = sil" : tool === "pan" ? "Sürükle = kaydır · sayfaya tıkla = seç" : "";
        if (st) state.setStatus(st);
      }
      setCur(tool === "pan" ? "grab" : m ? "ew-resize" : (np || nw) ? "pointer" : "crosshair");
      api.redraw();
      return;
    }
    if (d.kind === "newpage") {
      (d as unknown as { ox: number; oy: number }).ox = q.wx; (d as unknown as { oy: number }).oy = q.wy;
      api.redraw(); return;
    }
    if (d.kind === "rect") {
      (d as unknown as { ox: number; oy: number }).ox = api.snapW(q.x, "x"); (d as unknown as { oy: number }).oy = api.snapW(q.y, "y");
      api.redraw(); return;
    }
    if (d.kind === "box") {
      (d as unknown as { ox: number; oy: number }).ox = q.x; (d as unknown as { ox: number; oy: number }).oy = q.y;
      api.redraw(); return;
    }
    if (d.kind === "compass") {
      const cd = d as unknown as { cx: number; cy: number; r: number; a0: number };
      const dx = q.x - cd.cx, dy = q.y - cd.cy;
      let r = Math.hypot(dx, dy);
      // pergel snap: yaricap hassas adima (fine) veya gorunen grid adimina oturur
      const g = doc.grid;
      if (g.snap) { const step = g.fine && g.fine > 0 ? g.fine : null; if (step) r = Math.round(r / step) * step; else { const st = 8; r = Math.round(r / st) * st; } }
      cd.r = r; cd.a0 = Math.atan2(dy, dx);
      state.setStatus(`Yarıçap ${Math.round(r)} px`);
      api.redraw(); return;
    }
    if (d.kind === "sizepage") {
      const sd = d as unknown as { pid: string; sx?: number; sy?: number; w?: number; h?: number; u?: boolean };
      if (!sd.u) { api.pushUndo(); sd.u = true; }
      api.updatePage(sd.pid, (pg) => ({
        ...pg,
        w: sd.sx !== undefined && sd.w !== undefined ? Math.max(100, Math.round(sd.w + (q.wx - sd.sx))) : pg.w,
        h: sd.sy !== undefined && sd.h !== undefined ? Math.max(100, Math.round(sd.h + (q.wy - sd.sy))) : pg.h,
      }));
      api.redraw(); return;
    }
    if (d.kind === "movepage") {
      const md = d as unknown as { pid: string; sx: number; sy: number; ox: number; oy: number; u?: boolean };
      if (!md.u) { api.pushUndo(); md.u = true; }
      api.updatePage(md.pid, (pg) => ({ ...pg, x: md.ox + (q.wx - md.sx), y: md.oy + (q.wy - md.sy) }));
      api.redraw(); return;
    }
    if (d.kind === "pan") {
      const nx = (d.ox ?? 0) + (sx - d.sx), ny = (d.oy ?? 0) + (sy - d.sy);
      dragRef.current = { ...d, ox: nx, oy: ny, sx, sy } as never;
      viewRef.current = { ...viewRef.current, ox: nx, oy: ny };
      api.redraw(); return;
    }
    if (d.kind === "bulge") {
      const w = page.walls.find((x) => x.id === d.wall); if (!w) return;
      const bd = d as unknown as { u?: boolean; sx: number; sy: number };
      if (Math.hypot(q.x - bd.sx, q.y - bd.sy) <= 4 / z) return;
      if (!bd.u) { api.pushUndo(); bd.u = true; }
      api.setCtrl(w.id, api.snapW(q.x, "x"), api.snapW(q.y, "y"));
      api.redraw(); return;
    }
    if (d.kind === "movept") {
      const base = { x: (d.ox as number) + (q.x - d.sx), y: (d.oy as number) + (q.y - d.sy) };
      const nx = api.snapW(base.x, "x"), ny = api.snapW(base.y, "y");
      const dx = nx - (d.ox as number), dy = ny - (d.oy as number);
      if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return;
      const md = d as unknown as { u?: boolean; ids?: string[]; orig?: Record<string, Pt>; id: string; ox: number; oy: number; sx: number; sy: number };
      if (!md.u) { api.pushUndo(); md.u = true; }
      const ids = md.ids ?? [md.id];
      const orig = md.orig ?? {};
      if (ids.length <= 1) api.setPointPos(md.id, nx, ny);
      else api.updatePage(page.id, (pg) => ({ ...pg, points: pg.points.map((pt) => { const o = orig[pt.id]; return o && ids.includes(pt.id) ? { ...pt, x: o[0] + dx, y: o[1] + dy } : pt; }) }));
      api.redraw(); return;
    }
    if (d.kind === "draw") {
      const dd = d as unknown as { fromId?: string | null };
      const fr = dd.fromId ? page.points.find((p) => p.id === dd.fromId) : null;
      const tg = fr ? resolveLine(fr.x, fr.y, q.x, q.y, z, e.ctrlKey) : resolveTarget(q.x, q.y, z);
      state.setHoverPoint(tg.pointId ?? null);
      state.setChainDraft([tg.x, tg.y]);
      api.redraw(); return;
    }
    api.redraw();
  };

  // bırak: sürükleme yoksa hiçbir şey olmaz (tık = iş yok); sürüklendiyse tek çizgi eklenir ve biter
  const onUp = (e: React.PointerEvent) => {
    const d = dragRef.current as unknown as null | { kind: string; sx: number; sy: number; fromId?: string | null; ox?: number; oy?: number };
    dragRef.current = null as never;
    const { sx, sy } = local(e);
    const q = toPage(sx, sy);
    if (!d) { api.redraw(); return; }
    const z = scale();
    if (d.kind === "sizepage") {
      const sd = d as unknown as { pid: string; sx?: number; sy?: number; w?: number; h?: number; u?: boolean };
      if (!sd.u) { api.pushUndo(); sd.u = true; }
      api.updatePage(sd.pid, (pg) => ({
        ...pg,
        w: sd.sx !== undefined && sd.w !== undefined ? Math.max(100, Math.round(sd.w + (q.wx - sd.sx))) : pg.w,
        h: sd.sy !== undefined && sd.h !== undefined ? Math.max(100, Math.round(sd.h + (q.wy - sd.sy))) : pg.h,
      }));
      api.redraw(); return;
    }
    if (d.kind === "sizepage") { setCur("grab"); api.redraw(); return; }
    if (d.kind === "movepage") { state.setStatus("Sayfa taşındı"); api.redraw(); return; }
    if (d.kind === "pan") {
      // kısa tık: o noktadaki sayfayı seç (aktif yap)
      const moved = Math.hypot(sx - (d as unknown as { sx: number }).sx, sy - (d as unknown as { sy: number }).sy);
      if (moved <= 4 && tool === "pan") {
        const w = api.toWorld(sx, sy, viewRef.current);
        const hit = doc.pages.find((pg) => w.x >= pg.x && w.y >= pg.y && w.x <= pg.x + pg.w && w.y <= pg.y + pg.h);
        if (hit && hit.id !== page.id) { api.openPage(hit.id); state.setStatus(`Sayfa seçildi: ${hit.name}`); }
      }
      setCur(tool === "pan" ? "grab" : "crosshair"); api.redraw(); return;
    }
    if (d.kind === "compass") {
      const cd = d as unknown as { cx: number; cy: number; r: number };
      if (cd.r <= 2 / z) { api.redraw(); return; }
      const n = (api.page.layers?.length ?? 0) + 1;
      api.addArcNamed(`Daire ${n}`, cd.cx, cd.cy, cd.r);
      state.setStatus(`Daire (r=${Math.round(cd.r)})`); api.redraw(); return;
    }
    if (d.kind === "newpage") {
      const nd = d as unknown as { sx: number; sy: number; ox?: number; oy?: number };
      const x0 = nd.sx, y0 = nd.sy, x1 = nd.ox ?? nd.sx, y1 = nd.oy ?? nd.sy;
      if (Math.hypot(x1 - x0, y1 - y0) <= 6 / z) { api.redraw(); return; }
      api.addPageRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      api.redraw(); return;
    }
    if (d.kind === "rect") {
      const rd = d as unknown as { sx: number; sy: number; ox?: number; oy?: number };
      const x0 = rd.sx, y0 = rd.sy, x1 = rd.ox ?? rd.sx, y1 = rd.oy ?? rd.sy;
      if (Math.hypot(x1 - x0, y1 - y0) <= 4 / z) { api.redraw(); return; }
      const xa = Math.min(x0, x1), xb = Math.max(x0, x1), ya = Math.min(y0, y1), yb = Math.max(y0, y1);
      api.addItems(`Dikdörtgen ${(api.page.layers?.length ?? 0) + 1}`, [{ x: xa, y: ya }, { x: xb, y: ya }, { x: xb, y: yb }, { x: xa, y: yb }] as never, [[0, 1], [1, 2], [2, 3], [3, 0]]);
      state.setStatus("Dikdörtgen eklendi"); api.redraw(); return;
    }
    if (d.kind === "box") {
      const bx = (d as unknown as { ox: number }).ox ?? d.sx, by = (d as unknown as { oy?: number }).oy ?? d.sy;
      const moved = Math.hypot(bx - d.sx, by - d.sy);
      if (moved > 4 / z) {
        const sel = boxSelect(page, d.sx, d.sy, bx, by);
        api.selectAllIn(sel.pts, sel.walls, false);
        state.setStatus(`Kutu seçimi: ${sel.walls.length} duvar`);
      } else if (state.selWalls.size || state.selPts.size) {
        state.setSelWalls(new Set()); state.setSelPts(new Set()); state.setStatus("Seçim bırakıldı");
      }
      api.redraw(); return;
    }
    if (d.kind === "bulge") { api.redraw(); return; }
    if (d.kind === "movept") { api.redraw(); return; }
    if (d.kind === "draw") {
      const dd = d as unknown as { fromId?: string | null; sx: number; sy: number };
      const moved = Math.hypot(q.x - d.sx, q.y - d.sy);
      state.setChainDraft(null);
      if (moved <= 4 / z) { api.redraw(); return; }
      const from = dd.fromId ?? null;
      const fr = from ? page.points.find((p) => p.id === from) : null;
      const tg = fr ? resolveLine(fr.x, fr.y, q.x, q.y, z, e.ctrlKey) : resolveTarget(q.x, q.y, z);
      if (tg.pointId && tg.pointId === from) { api.redraw(); return; }
      const aP = fr ? { id: fr.id, x: fr.x, y: fr.y } : { x: api.snapW(dd.sx, "x"), y: api.snapW(dd.sy, "y") };
      const bP = tg.pointId ? { id: tg.pointId, x: tg.x, y: tg.y } : { x: tg.x, y: tg.y };
      if (aP.id && aP.id === bP.id) { api.redraw(); return; }
      api.addLine(`Çizgi ${(api.page.layers?.length ?? 0) + 1}`, aP, bP);
      state.setStatus("Çizgi eklendi");
      api.redraw(); return;
    }
    api.redraw();
  };

  const onDblClick = () => { /* kısayol yok */ };
  // Ctrl+tekerlek / touchpad pinch: yukari (deltaY<0) = YAKINLAS (yuzde azalir), asagi = uzaklas
  const onWheel = (e: React.WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); api.stepZoom(e.deltaY < 0 ? 1 : -1); } };
  return { onDown, onMove, onUp, onWheel, onDblClick };
}

export function bindKeys(api: CadApi) {
  const onKey = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName ?? "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const k = e.key.toLowerCase(); const mod = e.ctrlKey || e.metaKey;
    if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) api.redo(); else api.undo(); return; }
    if (mod && k === "y") { e.preventDefault(); api.redo(); return; }
    if (k === "delete" || k === "backspace") { e.preventDefault(); api.deleteSel(); api.redraw(); return; }
    if (k === "escape") { api.refs.dragRef.current = null as never; api.state.setChainDraft(null); api.state.setChainFrom(null); api.redraw(); return; }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
void wallMid;
