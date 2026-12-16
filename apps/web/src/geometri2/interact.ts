// geometri2/interact.ts - pointer + klavye: sec, tasi, boyutlandir, kalem, sayfa kartlari
import type React from "react";
import type { Pt, Shape } from "./model";
import { boxHandles, clone, distToSeg, edgeMids, groupBBox, handlesFor, insertPoint, pointInShape, resizeBox, sBBox, smoothVertex, strokeDistance, vertexHandles } from "./model";
import { snapBox, type SnapTarget } from "./snap";
import type { SvgApi } from "./useSvgEditor";

const sel = (s: Set<string>) => new Set(s);
// tolerans: 16px'lik calismada 1px'in %5'i = 0.8 sayfa px; ekranda en az 2px (zoom cok uzaksa)
const tolW = (scale: number, minWorldPx = 0.8) => Math.max(minWorldPx, 6 / scale);


// px,py -> prev'ten belirlenen aci kilitli nokta (deg: 45 veya 90)
function dirLock(prev: Pt, x: number, y: number, deg: number): Pt {
  const dx = x - prev[0], dy = y - prev[1];
  const step = (deg * Math.PI) / 180;
  const a = Math.round(Math.atan2(dy, dx) / step) * step;
  const l = Math.hypot(dx, dy);
  return [Math.round(prev[0] + Math.cos(a) * l), Math.round(prev[1] + Math.sin(a) * l)];
}

export function makeInteractions(api: SvgApi) {
  const { refs, state } = api;
  const { dragRef, pendingRef, draftRef, freeRef, viewRef, snapLinesRef } = refs;
  const { doc, selection, setSelection, tool, penMode, cursor } = state;
  const page = api.page;

  const nearestVertex = (lx: number, ly: number, tol: number): { id: string; idx: number } | null => {
    let best: { id: string; idx: number; d: number } | null = null;
    for (const sh of page.shapes) {
      if (!(sh.kind === "poly" || sh.kind === "line") || sh.hidden) continue;
      (sh.pts ?? []).forEach((p, k) => { const dd = Math.hypot(p[0] - lx, p[1] - ly); if (dd <= tol && (!best || dd < best.d)) best = { id: sh.id, idx: k, d: dd }; });
    }
    const b = best as { id: string; idx: number; d: number } | null;
    return b ? { id: b.id, idx: b.idx } : null;
  };
  const setCur = (c: string) => { if (state.cursorStyle !== c) state.setCursorStyle(c); };
  const updateHover = (lx: number, ly: number, scale: number) => {
    const tol = tolW(scale);
    let hov: { kind: "vertex" | "edge" | "body" | "handle"; id: string; idx?: number; h?: string } | null = null;
    let cur = "default";
    if (tool === "hand") { cur = "grab"; hov = null; }
    else if (tool === "pen") { cur = "crosshair"; }
    else if (tool === "erase") {
      // nokta/kenar yakini -> cell
      cur = "cell";
      for (const s0 of page.shapes) {
        if (!(s0.kind === "poly" || s0.kind === "line") || s0.hidden) continue;
        const pts = s0.pts ?? [];
        for (let k = 0; k < pts.length; k++) { if (Math.hypot(pts[k]![0] - lx, pts[k]![1] - ly) <= tol) { hov = { kind: "vertex", id: s0.id, idx: k }; break; } }
        if (hov) break;
        const em = edgeMids(s0);
        for (let k = 0; k < em.length; k++) { if (Math.hypot(em[k]!.x - lx, em[k]!.y - ly) <= tol * 1.2) { hov = { kind: "edge", id: s0.id, idx: k }; break; } }
        if (hov) break;
      }
    } else if (tool === "round") {
      const nv = nearestVertex(lx, ly, tol);
      if (nv) { hov = { kind: "vertex", id: nv.id, idx: nv.idx }; cur = "pointer"; }
    } else if (tool === "select" || tool === "node") {
      const selShapes = page.shapes.filter((s) => selection.has(s.id));
      // tutamaclar
      const hd = hitHandle(lx, ly, selShapes, scale);
      if (!hd && tool === "node") {
        // secili degilse bile en yakin nokta/kenar (hover icin)
        const nv = nearestVertex(lx, ly, tol);
        if (nv) { hov = { kind: "vertex", id: nv.id, idx: nv.idx }; cur = "pointer"; }
      }
      if (hd) {
        cur = hd.h.startsWith("v") ? "move" : hd.h.startsWith("e") ? "move" : (hd.h.length === 1 ? "move" : "pointer");
        const so = selShapes.length === 1 ? selShapes[0]! : null;
        hov = { kind: so && (so.kind === "poly" || so.kind === "line") && (hd.h.startsWith("v") || hd.h.startsWith("e")) ? (hd.h.startsWith("v") ? "vertex" : "edge") : "handle", id: so?.id ?? selShapes[0]!.id, idx: Number(hd.h.slice(1)) || undefined, h: hd.h };
      } else {
        // govde/nokta/kenar uzerinde mi
        let hitS: Shape | null = null;
        for (let k = page.shapes.length - 1; k >= 0; k--) { const s0 = page.shapes[k]!; if (!s0.hidden && pointInShape(s0, lx, ly)) { hitS = s0; break; } }
        if (!hitS) {
          let bd = Infinity;
          for (const s0 of page.shapes) { if (s0.hidden) continue; const dd = strokeDistance(s0, lx, ly); if (dd <= tol + (s0.sw || 0) / 2 && dd < bd) { bd = dd; hitS = s0; } }
        }
        if (hitS) { cur = "move"; hov = { kind: "body", id: hitS.id }; }
        if (tool === "node" && hitS && (hitS.kind === "poly" || hitS.kind === "line") && hitS.pts) {
          const nv = hitS.pts.findIndex((p) => Math.hypot(p[0] - lx, p[1] - ly) <= tol);
          if (nv >= 0) { hov = { kind: "vertex", id: hitS.id, idx: nv }; cur = "pointer"; }
          else {
            const em = edgeMids(hitS);
            const ei = em.findIndex((h) => Math.hypot(h.x - lx, h.y - ly) <= tol * 1.2);
            if (ei >= 0) { hov = { kind: "edge", id: hitS.id, idx: ei }; cur = "pointer"; }
          }
        }
      }
    }
    const same = (a: typeof hov, b: typeof hov) => (!a && !b) || (a && b && a.kind === b.kind && a.id === b.id && a.idx === b.idx && a.h === b.h);
    if (!same(hov, state.hover)) state.setHover(hov);
    setCur(cur);
  };
  const findEdgeMid = (lx: number, ly: number, tol: number): { id: string; idx: number; x: number; y: number } | null => {
    let best: { id: string; idx: number; x: number; y: number; d: number } | null = null;
    for (const sh of page.shapes) {
      if (!(sh.kind === "poly" || sh.kind === "line") || sh.hidden) continue;
      edgeMids(sh).forEach((h, k) => { const dd = Math.hypot(h.x - lx, h.y - ly); if (dd <= tol && (!best || dd < best.d)) best = { id: sh.id, idx: k, x: h.x, y: h.y, d: dd }; });
    }
    const b = best as { id: string; idx: number; x: number; y: number; d: number } | null;
    return b ? { id: b.id, idx: b.idx, x: b.x, y: b.y } : null;
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = refs.canvasRef.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  // ekran -> sayfa yerel koordinati (sayfa x/y offseti cikarilir)
  const toLocal = (wx: number, wy: number) => ({ x: wx - page.x, y: wy - page.y });
  // snap hedefleri (sayfa yerel koordinatinda): sayfa kenar/merkez + diger sekillerin bbox'i
  const targetsFor = (exclude: Set<string>): SnapTarget[] => {
    const t: SnapTarget[] = [{ id: "__page__", x: 0, y: 0, w: page.w, h: page.h }];
    for (const s of page.shapes) {
      if (exclude.has(s.id) || s.hidden) continue;
      const b = sBBox(s); t.push({ id: s.id, x: b.x, y: b.y, w: b.w, h: b.h });
    }
    return t;
  };

  const hitHandle = (lx: number, ly: number, selShapes: Shape[], scale: number) => {
    if (!selShapes.length) return null;
    if (tool === "node" && selShapes.length === 1 && (selShapes[0]!.kind === "poly" || selShapes[0]!.kind === "line")) {
      const s = selShapes[0]!;
      const tol = tolW(scale);
      let best: { h: string } | null = null, bd = Infinity;
      for (const h of vertexHandles(s)) { const d = Math.hypot(lx - h.x, ly - h.y); if (d <= tol && d < bd) { bd = d; best = { h: h.h }; } }
      if (best) return best;
      for (const h of edgeMids(s)) { const d = Math.hypot(lx - h.x, ly - h.y); if (d <= tol * 1.15 && d < bd) { bd = d; best = { h: h.h }; } }
      return best;
    }
    const b = selShapes.length === 1 ? sBBox(selShapes[0]!) : groupBBox(selShapes);
    const hs = boxHandles(b);
    const tol = tolW(scale);
    let best: { h: string } | null = null, bd = Infinity;
    for (const h of hs) { const d = Math.hypot(lx - h.x, ly - h.y); if (d <= tol && d < bd) { bd = d; best = { h: h.h }; } }
    return best;
  };

  const onDown = (e: React.PointerEvent) => {
    const cv = refs.canvasRef.current; if (!cv) return;
    cv.setPointerCapture(e.pointerId);
    const { sx, sy } = local(e);
    const w = api.toWorld(sx, sy, viewRef.current);
    const scale = viewRef.current.zoom;
    const l = toLocal(w.x, w.y);
    if (e.button === 1 || e.altKey || tool === "hand") { dragRef.current = { kind: "pan", sx, sy, ox: viewRef.current.ox, oy: viewRef.current.oy }; return; }
    if (e.button !== 0) return;

    // bos alan (sayfa disi): sayfa kartini sec/tasi
    const inPage = l.x >= 0 && l.y >= 0 && l.x <= page.w && l.y <= page.h;
    if (!inPage) {
      // sayfa cercevesinde tutamac ve tasima (tum sayfalar)
      for (const pg of doc.pages) {
        const wl = { x: w.x - pg.x, y: w.y - pg.y };
        if (wl.x >= 0 && wl.y >= 0 && wl.x <= pg.w && wl.y <= pg.h) {
          if (pg.id !== page.id) { api.openPage(pg.id); return; }
          break;
        }
      }
      const hd = hitHandle(l.x, l.y, [], scale);
      void hd;
      if (tool === "select") { dragRef.current = { kind: "pan", sx, sy, ox: viewRef.current.ox, oy: viewRef.current.oy }; }
      return;
    }

    if (tool === "select" || tool === "node") {
      const selShapes = page.shapes.filter((s) => selection.has(s.id));
      const hd = hitHandle(l.x, l.y, selShapes, scale);
      if (hd) {
        if (tool === "node" && selShapes.length === 1 && hd.h.startsWith("v")) {
          const s = selShapes[0]!; const idx = Number(hd.h.slice(1));
          // kulp (out) tutamacina yakin mi? -> kulp surukle
          const kk = s.kinks?.[idx];
          const outP = kk?.out ?? [((s.pts ?? [])[idx]?.[0] ?? 0) + 40 / scale, (s.pts ?? [])[idx]?.[1] ?? 0];
          if (Math.hypot(l.x - outP[0], l.y - outP[1]) <= tolW(scale) && state.vertSel[s.id]?.has(idx)) {
            api.pushUndo(api.snapshot());
            dragRef.current = { kind: "kink", id: s.id, index: idx, which: "out" };
            return;
          }
          api.pushUndo(api.snapshot());
          const selIdx = Array.from(state.vertSel[s.id] ?? []);
          if (selIdx.length > 1 && selIdx.includes(idx)) dragRef.current = { kind: "vertex-multi", id: s.id, idxs: selIdx, sx: l.x, sy: l.y, pts0: (s.pts ?? []).map((p) => [p[0], p[1]] as Pt) };
          else dragRef.current = { kind: "vertex", id: s.id, index: idx, sx: l.x, sy: l.y };
          return;
        }
        if (tool === "node" && selShapes.length === 1 && hd.h.startsWith("e")) {
          // duvar (kenar) tutuldu: iki uc nokta birlikte tasinir (duvari boyutlandir / kaydir)
          const s = selShapes[0]!; const e = Number(hd.h.slice(1));
          api.pushUndo(api.snapshot());
          dragRef.current = { kind: "edge", id: s.id, edge: e, sx: l.x, sy: l.y, pts0: (s.pts ?? []).map((p) => [p[0], p[1]] as Pt) };
          return;
        }
        if (selShapes.length === 1) dragRef.current = { kind: "resize", id: selShapes[0]!.id, handle: hd.h, orig: clone(selShapes[0]!) };
        else { const origs: Record<string, Shape> = {}; for (const s of selShapes) origs[s.id] = clone(s); dragRef.current = { kind: "resize-group", handle: hd.h, origs, gbox: groupBBox(selShapes) }; }
        return;
      }
      // sekil isabet (ustten alta)
      let hit: Shape | null = null;
      for (let i = page.shapes.length - 1; i >= 0; i--) {
        const s = page.shapes[i]!; if (s.hidden) continue;
        if (pointInShape(s, l.x, l.y)) { hit = s; break; }
      }
      if (!hit) {
        const tol = tolW(scale) * 0.8; let bd = Infinity;
        for (let i = page.shapes.length - 1; i >= 0; i--) {
          const s = page.shapes[i]!; if (s.hidden) continue;
          const d = strokeDistance(s, l.x, l.y);
          if (d <= tol + (s.sw || 0) / 2 && d < bd) { bd = d; hit = s; }
        }
      }
      if (hit) {
        if (e.shiftKey) { setSelection((p) => { const n = sel(p); if (n.has(hit!.id)) n.delete(hit!.id); else n.add(hit!.id); return n; }); return; }
        let ns = selection;
        if (!ns.has(hit.id)) { ns = new Set([hit.id]); setSelection(ns); state.setVertSel({}); }
        if (tool === "node") { const origs: Record<string, Shape> = {}; for (const s0 of page.shapes) if (selection.has(s0.id)) origs[s0.id] = clone(s0); dragRef.current = { kind: "move", sx: l.x, sy: l.y, origs }; return; }
        const origs: Record<string, Shape> = {};
        for (const s of page.shapes) if (ns.has(s.id)) origs[s.id] = clone(s);
        dragRef.current = { kind: "move", sx: l.x, sy: l.y, origs };
      } else {
        if (!e.shiftKey) setSelection(new Set());
        if (tool === "node") { api.redraw(); return; }
        dragRef.current = { kind: "marquee", sx: l.x, sy: l.y, cx: l.x, cy: l.y, add: e.shiftKey ? new Set(selection) : new Set() };
      }
      return;
    }

    if (tool === "pen") {
      let px = api.snapW(l.x, scale, "x"), py = api.snapW(l.y, scale, "y");
      if (penMode !== "free") {
        // surukleme modlari (rect/circle/triangle/line): baslangic noktasi
        pendingRef.current = { start: [px, py] };
        draftRef.current = api.penDraft(penMode, [px, py], px, py, e.shiftKey);
        api.draw();
        return;
      }
      const pts = freeRef.current ?? [];
      if (pts.length >= 3) {
        const f = pts[0]!;
        if (Math.hypot(px - f[0], py - f[1]) <= tolW(scale)) { api.finishFree?.(); return; }
      }
      const prev = pts[pts.length - 1];
      if (prev && e.shiftKey) { const q = dirLock(prev, px, py, 45); px = q[0]; py = q[1]; }
      else if (prev && e.altKey) { const q = dirLock(prev, px, py, 90); px = q[0]; py = q[1]; }
      pts.push([px, py]); freeRef.current = pts; draftRef.current = null; api.draw(); return;
    }

    if ((tool as string) === "node") {
      // node: noktaya tikla -> sec (shift coklu); bos alana tikla -> temizle; sekle tikla -> sec
      const nv = nearestVertex(l.x, l.y, tolW(scale));
      if (nv) {
        if (!selection.has(nv.id)) setSelection(new Set([nv.id]));
        state.setVertSel((prev) => { const cur = new Set(prev[nv.id] ?? []); if (e.shiftKey) { if (cur.has(nv.idx)) cur.delete(nv.idx); else cur.add(nv.idx); } else { cur.clear(); cur.add(nv.idx); } return { ...prev, [nv.id]: cur }; });
        // drag baslat: vertex
        const s0 = page.shapes.find((x) => x.id === nv.id);
        if (s0 && s0.pts) { api.pushUndo(api.snapshot()); dragRef.current = { kind: "vertex", id: s0.id, index: nv.idx, sx: l.x, sy: l.y }; }
        api.redraw(); return;
      }
      // kenar ortasi -> duvari tasi (iki uc birlikte)
      const em = findEdgeMid(l.x, l.y, tolW(scale) * 1.15);
      if (em) {
        const s0 = page.shapes.find((x) => x.id === em.id)!;
        setSelection(new Set([s0.id]));
        api.pushUndo(api.snapshot());
        dragRef.current = { kind: "edge", id: s0.id, edge: em.idx, sx: l.x, sy: l.y, pts0: (s0.pts ?? []).map((p) => [p[0], p[1]] as Pt) };
        api.redraw(); return;
      }
      // sekle tikla = sec
      const hitS = [...page.shapes].reverse().find((s0) => !s0.hidden && pointInShape(s0, l.x, l.y));
      if (hitS) { setSelection(new Set([hitS.id])); state.setVertSel({}); const origs: Record<string, Shape> = {}; origs[hitS.id] = clone(hitS); dragRef.current = { kind: "move", sx: l.x, sy: l.y, origs }; api.redraw(); return; }
      setSelection(new Set()); state.setVertSel({}); api.redraw(); return;
    }

    if (tool === "round") {
      // yuvarlat: noktaya tikla -> o noktayi sec (Shift coklu); secili noktalara Yuvarlat uygular
      const hit = nearestVertex(l.x, l.y, tolW(scale));
      if (hit) {
        if (!selection.has(hit.id)) setSelection(new Set([hit.id]));
        state.setVertSel((prev2) => { const cur = new Set(prev2[hit.id] ?? []); if (e.shiftKey) { if (cur.has(hit.idx)) cur.delete(hit.idx); else cur.add(hit.idx); } else { cur.clear(); cur.add(hit.idx); } return { ...prev2, [hit.id]: cur }; });
        api.redraw();
      }
      return;
    }

    if (tool === "erase") {
      // silgi: noktaya tikla -> noktayi sil; duvar ortasina tikla -> duvari sil (poligon acilir); sekle tikla (denk gelirse) -> o noktayi sil
      let best: { s: Shape; kind: "v" | "e"; idx: number; d: number } | null = null;
      for (const s0 of page.shapes) {
        if (!(s0.kind === "poly" || s0.kind === "line") || s0.hidden) continue;
        const pts = s0.pts ?? [];
        pts.forEach((p, k) => { const dd = Math.hypot(p[0] - l.x, p[1] - l.y); if (dd <= tolW(scale) && (!best || dd < best.d)) best = { s: s0, kind: "v", idx: k, d: dd }; });
        const em = edgeMids(s0); em.forEach((h, k) => { const dd = Math.hypot(h.x - l.x, h.y - l.y); if (dd <= tolW(scale) * 1.15 && (!best || dd < best.d)) best = { s: s0, kind: "e", idx: k, d: dd }; });
      }
      if (best) {
        api.pushUndo(api.snapshot());
        const b = best as { s: Shape; kind: "v" | "e"; idx: number; d: number };
        const sh = clone(b.s); const pts = (sh.pts ?? []).map((p) => [p[0], p[1]] as Pt);
        if (b.kind === "v") {
          pts.splice(b.idx, 1);
          sh.corners = undefined; sh.kinks = undefined;
          if (pts.length < 3 && sh.kind === "poly") sh.kind = "line";
        } else {
          // duvar sil = poligonu ac (cizgiye cevir, o kenari kaldir): nokta sayisini degistirmeden kapanisi ac
          sh.kind = "line"; sh.closed = false; sh.corners = undefined; sh.kinks = undefined;
          // kenar silinince o kenarin basi noktayi baslangica al: diziyi dondur (i+1.. sonra, 0..i)
          const e = b.idx; pts.push(...pts.splice(0, e + 1));
        }
        sh.pts = pts; sh.corners = undefined; sh.kinks = undefined;
        api.replaceShapes(page.id, page.shapes.map((x) => (x.id === sh.id ? sh : x)));
        api.redraw();
      } else {
        // sekil govdesine silgi: seciliyse sekli sil degilse sec
        const hitS = [...page.shapes].reverse().find((s0) => !s0.hidden && pointInShape(s0, l.x, l.y));
        if (hitS) { api.pushUndo(api.snapshot()); api.replaceShapes(page.id, page.shapes.filter((s0) => s0.id !== hitS.id)); setSelection(new Set()); api.redraw(); }
      }
      return;
    }
  };

  api.finishFree = () => {
    const pts = freeRef.current; freeRef.current = null; draftRef.current = null;
    if (!pts || pts.length < 3) { api.draw(); return; }
    const s = api.makeShape("poly", { pts: pts.map((p) => [p[0], p[1]] as Pt), closed: true });
    api.commit(s, api.snapshot());
  };
  // finishFree'yi api uzerinden disari ac
  const _finishFree = api.finishFree;

  const onMove = (e: React.PointerEvent) => {
    const { sx, sy } = local(e);
    const w = api.toWorld(sx, sy, viewRef.current);
    const scale = viewRef.current.zoom;
    const l = toLocal(w.x, w.y);
    state.setCursor({ x: Math.round(l.x), y: Math.round(l.y) });
    updateHover(l.x, l.y, scale);
    const d = dragRef.current;
    if (!d) {
      // kalem surukleme modlari: draft'i guncelle (pending)
      if (tool === "pen" && penMode !== "free" && pendingRef.current) {
        draftRef.current = api.penDraft(penMode, pendingRef.current.start, api.snapW(l.x, scale, "x"), api.snapW(l.y, scale, "y"), e.shiftKey);
        api.redraw(); return;
      }
      // serbest kalem: noktalar SADECE tıklamayla eklenir; imleç takibi draft olarak çizilir
      if (tool === "pen" && penMode === "free" && freeRef.current) {
        const last = freeRef.current[freeRef.current.length - 1]!;
        let px = api.snapW(l.x, scale, "x"), py = api.snapW(l.y, scale, "y");
        if (e.shiftKey) { const q = dirLock(last, px, py, 45); px = q[0]; py = q[1]; }
        else if (e.altKey) { const q = dirLock(last, px, py, 90); px = q[0]; py = q[1]; }
        draftRef.current = { id: "__draft", kind: "line", pts: [last, [px, py]], layer: "", fill: null, stroke: "#d7dbe3", sw: 1.5, opacity: 0.9, look: "cizgi" };
        api.redraw(); return;
      }
      return;
    }
    if (d.kind === "pan") {
      const nx = d.ox + (sx - d.sx), ny = d.oy + (sy - d.sy);
      dragRef.current = { ...d, ox: nx, oy: ny, sx, sy };
      viewRef.current = { ...viewRef.current, ox: nx, oy: ny };
      api.redraw(); return;
    }
    if (tool === "pen" && pendingRef.current) {
      draftRef.current = api.penDraft(penMode, pendingRef.current.start, api.snapW(l.x, scale, "x"), api.snapW(l.y, scale, "y"), e.shiftKey);
      api.redraw(); return;
    }
    if (tool === "pen" && penMode === "free" && freeRef.current) {
      const last = freeRef.current[freeRef.current.length - 1]!;
      let px = api.snapW(l.x, scale, "x"), py = api.snapW(l.y, scale, "y");
      if (e.shiftKey) { const q = dirLock(last, px, py, 45); px = q[0]; py = q[1]; }
      else if (e.altKey) { const q = dirLock(last, px, py, 90); px = q[0]; py = q[1]; }
      draftRef.current = { id: "__draft", kind: "line", pts: [last, [px, py]], layer: "", fill: null, stroke: "#d7dbe3", sw: 1.5, opacity: 0.9, look: "cizgi" };
      api.redraw(); return;
    }
    if (d.kind === "move") {
      const excl = new Set(Object.keys(d.origs));
      const g0 = groupBBox(Object.values(d.origs));
      const rawDx = l.x - d.sx, rawDy = l.y - d.sy;
      // 1) hareket toplamini grid katina yuvarla (bbox sol-ustu grid cizgisine oturur)
      const g = api.state.doc.grid;
      const snapOn = g.on && g.snap;
      const stepX = snapOn ? Math.max(1, Math.floor(g.cellW)) : 1;
      const stepY = snapOn ? Math.max(1, Math.floor(g.cellH)) : 1;
      let dx = snapOn ? Math.round((g0.x + rawDx) / stepX) * stepX - g0.x : rawDx;
      let dy = snapOn ? Math.round((g0.y + rawDy) / stepY) * stepY - g0.y : rawDy;
      // 2) kenar/merkez yapistirmasi: sadece yakin hedef varsa ve grid katindan sapma olmuyorsa
      const target = { x: g0.x + dx, y: g0.y + dy, w: g0.w, h: g0.h };
      const r = snapBox(target, targetsFor(excl), 6 / scale);
      snapLinesRef.current = r.lines;
      if (r.dx) dx += r.dx; else if (r.dy) dy += r.dy;
      api.applyMove(d.origs, dx, dy); return;
    }
    if (d.kind === "resize") {
      const nx = api.snapW(l.x, scale, "x"), ny = api.snapW(l.y, scale, "y");
      const r = snapBox({ x: nx, y: ny, w: 0, h: 0 }, targetsFor(new Set([d.id])), 6 / scale);
      snapLinesRef.current = r.lines;
      api.applyResize(d.id, d.orig, d.handle, nx + r.dx, ny + r.dy, e.shiftKey); return;
    }
    if (d.kind === "resize-group") {
      const nx = api.snapW(l.x, scale, "x"), ny = api.snapW(l.y, scale, "y");
      const r = snapBox({ x: nx, y: ny, w: 0, h: 0 }, targetsFor(new Set(Object.keys(d.origs))), 8 / scale);
      snapLinesRef.current = r.lines;
      api.applyResizeGroup(d.origs, d.gbox, d.handle, nx + r.dx, ny + r.dy, e.shiftKey); return;
    }
    if (d.kind === "kink") {
      api.setKink(d.id, d.index, d.which, [api.snapW(l.x, scale, "x"), api.snapW(l.y, scale, "y")]);
      return;
    }
    if (d.kind === "vertex") {
      const sh = page.shapes.find((x) => x.id === d.id); if (!sh || !sh.pts) return;
      if (d.index < 0) return;
      const nx = api.snapW(l.x, scale, "x"), ny = api.snapW(l.y, scale, "y");
      sh.pts = sh.pts.map((p, k) => (k === d.index ? [nx, ny] as Pt : p));
      api.replaceShapes(page.id, page.shapes.map((x) => (x.id === sh.id ? sh : x)));
      return;
    }
    if (d.kind === "vertex-multi") {
      const sh = page.shapes.find((x) => x.id === d.id); if (!sh || !sh.pts) return;
      const nx = api.snapW(l.x, scale, "x"), ny = api.snapW(l.y, scale, "y");
      const dx = nx - api.snapW(d.sx, scale, "x"), dy = ny - api.snapW(d.sy, scale, "y");
      sh.pts = d.pts0.map((p, k) => (d.idxs.includes(k) ? [Math.round((p[0] + dx) * 100) / 100, Math.round((p[1] + dy) * 100) / 100] as Pt : [p[0], p[1]] as Pt));
      api.replaceShapes(page.id, page.shapes.map((x) => (x.id === sh.id ? sh : x)));
      return;
    }
    if (d.kind === "edge") {
      const sh = page.shapes.find((x) => x.id === d.id); if (!sh || !sh.pts) return;
      const nx = api.snapW(l.x, scale, "x"), ny = api.snapW(l.y, scale, "y");
      const dx = nx - d.sx, dy = ny - d.sy;
      const pts = d.pts0.map((p) => [p[0], p[1]] as Pt);
      const n = pts.length; const a = d.edge, b = (d.edge + 1) % n;
      pts[a] = [Math.round((pts[a]![0] + dx) * 100) / 100, Math.round((pts[a]![1] + dy) * 100) / 100]; pts[b] = [Math.round((pts[b]![0] + dx) * 100) / 100, Math.round((pts[b]![1] + dy) * 100) / 100];
      sh.pts = pts;
      api.replaceShapes(page.id, page.shapes.map((x) => (x.id === sh.id ? sh : x)));
      return;
    }
    if (d.kind === "marquee") { d.cx = l.x; d.cy = l.y; api.redraw(); return; }
  };

  const onUp = () => {
    const d = dragRef.current; dragRef.current = null; snapLinesRef.current = [];
    if (tool === "pen" && penMode !== "free" && pendingRef.current && draftRef.current) {
      const dr = draftRef.current; draftRef.current = null; pendingRef.current = null;
      if (dr.kind === "poly" && (dr.pts?.length ?? 0) >= 3) { api.commit(dr, api.snapshot()); return; }
      if (dr.kind === "line" && (dr.pts?.length ?? 0) >= 2) { api.commit(dr, api.snapshot()); return; }
      api.redraw(); return;
    }
    // pen taslagi (pending) kalici olmali; sadece serbest kalem hayalet cizgisi temizlenir
    if (!(tool === "pen" && pendingRef.current)) draftRef.current = null;
    if (!d) return;
    if (d.kind === "marquee") {
      const x0 = Math.min(d.sx, d.cx), x1 = Math.max(d.sx, d.cx), y0 = Math.min(d.sy, d.cy), y1 = Math.max(d.sy, d.cy);
      if (Math.abs(x1 - x0) > 3 / viewRef.current.zoom || Math.abs(y1 - y0) > 3 / viewRef.current.zoom) {
        const next = sel(d.add);
        for (const s of page.shapes) { const b = sBBox(s); if (b.x <= x1 && b.x + b.w >= x0 && b.y <= y1 && b.y + b.h >= y0) next.add(s.id); }
        setSelection(next);
      }
      api.redraw(); return;
    }
    if (tool === "pen" && penMode === "free" && freeRef.current) { /* serbest: tıklayarak nokta ekleniyor; pointerdown bitmişti */ }
    api.redraw();
  };

  // ters yüz et: pen serbest poligon icin tiklama disinda pointermove ile nokta eklemeyi durdur (karmasikligi azalt)
  // pointermove'da serbest modda nokta eklenmesini kaldir: sadece tiklamalar nokta ekler
  void cursor;

  const onDblClick = (_e: React.PointerEvent | React.MouseEvent) => {
    // otomatik yuvarlatma kaldirildi: Yuvarlat araci kullanilir
  };

  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); api.stepZoom(e.deltaY < 0 ? 1 : -1); }
  };

  return { onDown, onMove, onUp, onWheel, onDblClick };
}

// klavye: yalnizca standart duzenleme kisayollari (Ctrl+Z/Y, Ctrl+A, Ctrl+D, Esc)
export function bindKeys(api: SvgApi) {
  const onKey = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName ?? "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) api.redo(); else api.undo(); return; }
    if (mod && k === "y") { e.preventDefault(); api.redo(); return; }
    if (mod && k === "a") { e.preventDefault(); api.state.setSelection(new Set(api.page.shapes.map((s) => s.id))); return; }
    if (mod && k === "d") { e.preventDefault(); api.duplicateSelected(); return; }
    if (k === "escape") { api.refs.pendingRef.current = null; api.refs.draftRef.current = null; api.refs.freeRef.current = null; api.state.setSelection(new Set()); api.redraw(); return; }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
