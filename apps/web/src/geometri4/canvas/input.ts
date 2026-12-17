// geometri4/canvas/input.ts - FARE → KOMUT (araç durum makinesi; React yok, html canvas yok)
import type { Doc, Page } from "../core/model";
import { activePage, findPoint } from "../core/model";
import { type Camera, toWorld } from "../core/view";
import { gridStep, lockAngle } from "../core/grid";
import { componentOf, loopsAtPoint, loopWalls, shapeAt } from "../core/loops";
import { curveAt } from "../core/model";
import { curveClosest } from "../core/model";

export type Tool = "select" | "shape" | "bend" | "point" | "wall" | "rect" | "circle" | "eraser" | "page" | "pan";

export type Ui = {
  doc: Doc; cam: Camera; page: Page; tool: Tool;
  selected: Set<string>;
  draft: { x0: number; y0: number; x1: number; y1: number } | null; // sayfa-yerel
  rubber: { x0: number; y0: number; x1: number; y1: number } | null;
  pageDraft: { x0: number; y0: number; x1: number; y1: number } | null; // dünya
  hoverWall: string | null;
  snapPoint: { x: number; y: number } | null; // yapıştığı hedef (sayfa-yerel)
  cursorWorld: { x: number; y: number };
  /** duvar aracı: ilk tıkla başlanan uç (tık-tık modu) — {x,y,pid?} */
  wallStart: { x: number; y: number; pid?: string } | null;
};

type Ctx = {
  get(): Ui;
  snapW: (v: number, axis: "x" | "y") => number; // sayfa-yerel girdi→sayfa-yerel çıktı
  snapD: (v: number, axis: "x" | "y") => number; // DÜNYA koordinatı snap (sayfa taşıma/boyut için)
  status: (msg: string) => void;
  redraw: () => void;
  setSelected: (s: Set<string>) => void;
  setDraft: (d: Ui["draft"]) => void;
  setRubber: (r: Ui["rubber"]) => void;
  setPageDraft: (d: Ui["pageDraft"]) => void;
  setHoverWall: (id: string | null) => void;
  setCursorWorld: (p: { x: number; y: number }) => void;
  setSnapPoint: (p: { x: number; y: number } | null) => void;
  setWallStart: (w: Ui["wallStart"]) => void;
  addPoint: (x: number, y: number) => void;
  attachWall: (wid: string, x: number, y: number) => string | null;
  setPoint: (pid: string, x: number, y: number, undo?: boolean) => void;
  setWallCtrl: (wid: string, ctrl: [number, number] | undefined) => void;
  /** cımbız: duvarın t0..t1 bölümünü kesip al; kalan parçalar korunur (eğride ctrl de Casteljau ile) */
  cutWall: (wid: string, t0: number, t1: number) => boolean;
  movePoints: (ids: string[], dx: number, dy: number, walls?: string[]) => void;
  pushUndo: () => void;
  panTo: (ox: number, oy: number) => void;
  openPage: (id: string) => void;
  addLine: (ax: number, ay: number, bx: number, by: number, p0?: string, p1?: string) => void;
  addRect: (x0: number, y0: number, x1: number, y1: number) => void;
  addCircle: (cx: number, cy: number, r: number) => void;
  addPageRect: (x0: number, y0: number, x1: number, y1: number) => void;
  removeWall: (id: string) => void;
  removeWalls: (ids: Set<string>) => void;
  movePage: (pid: string, x: number, y: number) => void;
  sizePage: (pid: string, w: number, h: number) => void;
  stepZoom: (amount: number) => void;
};

type Drag =
  | { kind: "pan"; sx: number; sy: number; ox: number; oy: number; moved: boolean }
  | { kind: "line"; x0: number; y0: number; p0?: string }        // sayfa-yerel (p0 = başlangıç mevcut nokta id)
  | { kind: "rect" | "circle"; x0: number; y0: number }          // sayfa-yerel
  | { kind: "rubber"; x0: number; y0: number }                   // sayfa-yerel
  | { kind: "page"; x0: number; y0: number }                     // dünya
  | { kind: "movePage" | "sizePage"; pid: string; wx: number; wy: number; px: number; py: number; w: number; h: number }
  | { kind: "handle"; pid: string; sx: number; sy: number; u?: boolean }  // nokta tutamağı (sayfa-yerel)
  | { kind: "ctrl"; wid: string; sx: number; sy: number; moved?: boolean }  // duvar orta tutamağı → yay (bezier ctrl)
  | { kind: "knife"; wid: string; t0: number; sx: number; sy: number; moved?: boolean; cut?: { t: number; x: number; y: number }[] }  // cımbız: duvarın bir bölümünü kesip al
  | { kind: "erase"; lastX: number; lastY: number }                        // silgi fırçası
  | { kind: "move"; sx: number; sy: number; ids: string[]; walls: string[]; orig: Record<string, number[]>; u?: boolean; pick?: { x: number; y: number; alt: boolean; cands: string[][]; idx: number } } // seçim taşıma (+ tıklama seçim döngüsü)

export function createInput(ctx: Ctx) {
  let drag: Drag | null = null;

  const tol = (z: number) => Math.max(0.8, 8 / z);
  const hits = (ui: Ui, x: number, y: number) => {
    const z = ui.cam.zoom, t = tol(z);
    let np: { id: string; d: number } | null = null;
    for (const p of ui.page.points) { if (p.layer && !(ui.page.layers.find((l) => l.id === p.layer)?.visible ?? true)) continue; const d = Math.hypot(p.x - x, p.y - y); if (d <= t * 1.2 && (!np || d < np.d)) np = { id: p.id, d }; }
    let nw: { id: string; d: number; cx: number; cy: number; t: number } | null = null;
    const nwAll: { id: string; d: number; cx: number; cy: number; t: number }[] = [];
    for (const w of ui.page.walls) {
      if (w.layer && !(ui.page.layers.find((l) => l.id === w.layer)?.visible ?? true)) continue;
      const a = findPoint(ui.page, w.a), b = findPoint(ui.page, w.b); if (!a || !b) continue;
      const cl = curveClosest(a, b, w.ctrl, x, y);
      if (cl.d <= t) { const cand = { id: w.id, d: cl.d, cx: cl.x, cy: cl.y, t: cl.t }; nwAll.push(cand); if (!nw || cl.d < nw.d) nw = cand; }
    }
    nwAll.sort((p, q2) => p.d - q2.d);
    // seçili şeklin tutamağı (uç nokta) — 7 ekran px
    let handle: { id: string; x: number; y: number } | null = null;
    if (ui.selected.size) {
      for (const w of ui.page.walls) {
        if (!ui.selected.has(w.id)) continue;
        for (const id of [w.a, w.b]) {
          const p = findPoint(ui.page, id); if (!p) continue;
          const d = Math.hypot(p.x - x, p.y - y);
          if (d <= 7 / z && (!handle || d < Math.hypot(handle.x - x, handle.y - y))) handle = { id: p.id, x: p.x, y: p.y };
        }
      }
    }
    // seçili duvarın ORTA TUTAMAĞI — duvarı hamur gibi esnetmek için (ctrl varsa kontrol noktası, yoksa orta)
    let mid: { wid: string; x: number; y: number } | null = null;
    if (ui.selected.size) {
      for (const w of ui.page.walls) {
        if (!ui.selected.has(w.id)) continue;
        const a = findPoint(ui.page, w.a), b = findPoint(ui.page, w.b); if (!a || !b) continue;
        const m = w.ctrl ? (w.ctrl as [number, number]) : curveAt(a, b, undefined, 0.5);
        const d = Math.hypot(m[0] - x, m[1] - y);
        if (d <= 8 / z && (!mid || d < Math.hypot(mid.x - x, mid.y - y))) mid = { wid: w.id, x: m[0], y: m[1] };
      }
    }
    // sayfa etiketi (dünya): sayfa.y - 22/zoom .. sayfa.y, sayfa.x .. +max(w, 90)
    const wu = toWorld(ui.cam, 0, 0); void wu;
    const wx = ui.page.x + (x), wy = ui.page.y + (y);
    const et = 22 / ui.cam.zoom;
    const byLabel = [...ui.doc.pages].reverse().find((pg) => ui.page.x + x >= pg.x && ui.page.x + x <= pg.x + Math.max(pg.w, 90) && ui.page.y + y >= pg.y - et && ui.page.y + y <= pg.y);
    void wx; void wy;
    return { np, nw, nwAll, handle, mid, label: byLabel, wx: ui.page.x + x, wy: ui.page.y + y };
  };

  const local = (ui: Ui, sx: number, sy: number) => { const w = toWorld(ui.cam, sx, sy); return { x: w.x - ui.page.x, y: w.y - ui.page.y, wx: w.x, wy: w.y }; };

  /** verilen duvar id'lerinin uç noktaları için taşıma drag'i */
  const moveDragFor = (pg: Page, walls: Set<string>, x: number, y: number): Drag => {
    const ids = new Set<string>();
    for (const w of pg.walls) if (walls.has(w.id)) { ids.add(w.a); ids.add(w.b); }
    const orig: Record<string, number[]> = {};
    for (const id of ids) { const p = findPoint(pg, id); if (p) orig[id] = [p.x, p.y]; }
    return { kind: "move", sx: x, sy: y, ids: [...ids], walls: [...walls], orig };
  };

  /** Seç aracı: aynı noktadaki adayları hesapla (döngüler + yakın duvar bileşenleri). */
  const selectCands = (ui: Ui, x: number, y: number, nwAll?: { id: string }[]): Set<string>[] => {
    const cands: Set<string>[] = [];
    for (const l of loopsAtPoint(ui.page, x, y)) {
      const ids = loopWalls(ui.page, l.loop);
      if (!cands.some((c) => c.size === ids.size && [...ids].every((w) => c.has(w)))) cands.push(ids);
    }
    for (const wc of nwAll ?? []) {
      const comp = componentOf(ui.page, wc.id)?.walls;
      if (comp && !cands.some((c) => c.size === comp.size && [...comp].every((w) => c.has(w)))) cands.push(new Set(comp));
    }
    return cands;
  };

  const onDown = (e: { sx: number; sy: number; button: number; alt: boolean }) => {
    const ui = ctx.get();
    const q = local(ui, e.sx, e.sy);
    const z = ui.cam.zoom;
    if (e.button === 1 || e.alt || ui.tool === "pan") {
      // Kaydır: etiket = sayfa taşı, kenar = boyut, aksi = pan
      if (ui.tool === "pan" && e.button === 0 && !e.alt) {
        const h = hits(ui, q.x, q.y);
        if (h.label && h.label.id !== ui.page.id) { ctx.openPage(h.label.id); ctx.status(`Sayfa seçildi: ${h.label.name}`); return; }
        if (h.label) { drag = { kind: "movePage", pid: h.label.id, wx: q.wx, wy: q.wy, px: h.label.x, py: h.label.y, w: h.label.w, h: h.label.h }; return; }
        const edge = 10 / z;
        const pg = ui.page;
        const onR = Math.abs(h.wx - (pg.x + pg.w)) <= edge && h.wy >= pg.y && h.wy <= pg.y + pg.h;
        const onB = Math.abs(h.wy - (pg.y + pg.h)) <= edge && h.wx >= pg.x && h.wx <= pg.x + pg.w;
        if (onR || onB) { drag = { kind: "sizePage", pid: pg.id, wx: q.wx, wy: q.wy, px: 0, py: 0, w: pg.w, h: pg.h }; return; }
      }
      drag = { kind: "pan", sx: e.sx, sy: e.sy, ox: ui.cam.ox, oy: ui.cam.oy, moved: false };
      return;
    }
    if (e.button !== 0) return;
    const h = hits(ui, q.x, q.y);

    // HER ARAÇTA etiket: sayfaya tıkla/taşı
    if (h.label && ui.tool !== "page") {
      if (h.label.id !== ui.page.id) { ctx.openPage(h.label.id); ctx.status(`Sayfa seçildi: ${h.label.name}`); return; }
      drag = { kind: "movePage", pid: h.label.id, wx: q.wx, wy: q.wy, px: h.label.x, py: h.label.y, w: h.label.w, h: h.label.h }; return;
    }

    if (ui.tool === "eraser") {
      // CERRAHİ SİLME (cımbız):
      //  - tık = duvarın tamamını kaldır
      //  - aynı duvar üzerinde sürükle = iki kesim işareti koyar, ARADAKİ bölümü alır (duvar iki parça kalır)
      if (h.nw) {
        const w = ui.page.walls.find((x2) => x2.id === h.nw!.id);
        if (w) {
          const a = findPoint(ui.page, w.a), b = findPoint(ui.page, w.b);
          const cl = a && b ? curveClosest(a, b, w.ctrl, q.x, q.y) : null;
          drag = { kind: "knife", wid: w.id, t0: cl?.t ?? 0, sx: q.x, sy: q.y };
          return;
        }
      }
      ctx.status("Silinecek duvar yok");
      drag = null;
      return;
    }

    if (ui.tool === "bend") {
      // ESNET: duvarın ortasında tutamaçtan çek = yay (hamur). Önce duvar seçilmiş olmalı; değilse o duvarı seç.
      if (h.nw && !ui.selected.has(h.nw.id)) {
        const comp = componentOf(ui.page, h.nw.id)?.walls;
        if (comp) { ctx.setSelected(new Set(comp)); ctx.status("Esnet — orta tutamaçtan çek"); }
        return;
      }
      if (h.mid) { drag = { kind: "ctrl", wid: h.mid.wid, sx: q.x, sy: q.y }; return; }
      // boş alana tık: seçimi bırak
      if (!h.nw && ui.selected.size) { ctx.setSelected(new Set()); ctx.status("Seçim bırakıldı"); }
      return;
    }
    if (ui.tool === "select" || ui.tool === "shape") {
      if (ui.tool === "select" && h.handle) { drag = { kind: "handle", pid: h.handle.id, sx: q.x, sy: q.y }; return; }
      if (ui.tool === "select" && h.mid) { drag = { kind: "ctrl", wid: h.mid.wid, sx: q.x, sy: q.y }; return; }
      // seçili şeyin üzerinde (veya içinde) bas → seçimi TAŞI
      if (ui.tool === "select" && ui.selected.size) {
        const under = h.nw && ui.selected.has(h.nw.id);
        const insideSel = !under && h.label === undefined && shapeAt(ui.page, q.x, q.y) && [...shapeAt(ui.page, q.x, q.y)!].some((w) => ui.selected.has(w));
        if (under || insideSel) {
          const ids = new Set<string>();
          for (const w of ui.page.walls) if (ui.selected.has(w.id)) { ids.add(w.a); ids.add(w.b); }
          const orig: Record<string, number[]> = {};
          for (const id of ids) { const p = findPoint(ui.page, id); if (p) orig[id] = [p.x, p.y]; }
          // tık yaparsa (hareket yok): aynı yerdeki diğer şekillere geç
          const cands = selectCands(ui, q.x, q.y, h.nwAll);
          const curIdx = cands.findIndex((c) => c.size === ui.selected.size && [...c].every((w) => ui.selected.has(w)));
          drag = { kind: "move", sx: q.x, sy: q.y, ids: [...ids], walls: [...ui.selected], orig, pick: { x: q.x, y: q.y, alt: e.alt, cands: cands.map((c) => [...c]), idx: curIdx } };
          return;
        }
      }
      // SEÇ: aynı noktada üst üste duran şekiller arasında tıkla DOLAŞ (üstteki → alttaki → ... → bırak)
      if (ui.tool === "select") {
        const cands = selectCands(ui, q.x, q.y, h.nwAll);
        if (cands.length) {
          const curIdx = cands.findIndex((c) => c.size === ui.selected.size && [...c].every((w) => ui.selected.has(w)));
          let nextIdx: number;
          if (e.alt && cands.length > 1) nextIdx = (curIdx >= 0 ? curIdx + 1 : 0) % cands.length;
          else if (curIdx >= 0) nextIdx = curIdx + 1;
          else nextIdx = 0;
          const set = nextIdx < cands.length ? new Set(cands[nextIdx]!) : null;
          if (set) { ctx.setSelected(set); ctx.status(nextIdx === 0 ? "Şekil seçildi" : "Sonraki şekil seçildi (üst üste)"); }
          else { ctx.setSelected(new Set()); ctx.status("Seçim bırakıldı"); }
          if (set) { // seç + aynı harekette sürüklenirse taşı
            const md = moveDragFor(ui.page, set, q.x, q.y) as Extract<Drag, { kind: "move" }>;
            drag = md;
          }
          return;
        }
      } else {
        // SHAPE BUILDER: bölgeye tık = o bölgenin duvarlarını SEÇİME EKLE/ÇIKAR (birleştirmek için)
        const list = loopsAtPoint(ui.page, q.x, q.y);
        if (list.length) {
          // seçimde olmayan en küçük bölgeyi ekle; hepsi seçiliyse en küçüğünü çıkar
          const adaylar = list.map((l) => loopWalls(ui.page, l.loop));
          const seciliDegil = adaylar.find((ids) => ![...ids].every((w) => ui.selected.has(w)));
          const ids = seciliDegil ?? adaylar[0]!;
          const all = [...ids].every((w) => ui.selected.has(w));
          const next = new Set(ui.selected);
          for (const w of ids) { if (all) next.delete(w); else next.add(w); }
          ctx.setSelected(next);
          ctx.status(all ? "Bölge seçimden çıkarıldı" : "Bölge seçildi (birleştirmek için başka bölgeye tıkla)");
          return;
        }
      }
      // döngü değilse: duvar bileşeni
      if (h.nw) {
        const comp = componentOf(ui.page, h.nw.id)?.walls ?? null;
        if (comp) {
          const same = comp.size === ui.selected.size && [...comp].every((w) => ui.selected.has(w));
          ctx.setSelected(same ? new Set() : new Set(comp));
          ctx.status(same ? "Seçim bırakıldı" : "Şekil seçildi");
          if (!same && ui.tool === "select") drag = moveDragFor(ui.page, comp, q.x, q.y);
          return;
        }
      }
      drag = { kind: "rubber", x0: q.x, y0: q.y };
      return;
    }

    if (ui.tool === "page") { drag = { kind: "page", x0: q.wx, y0: q.wy }; return; }
    if (ui.tool === "rect") { drag = { kind: "rect", x0: ctx.snapW(q.x, "x"), y0: ctx.snapW(q.y, "y") }; return; }
    if (ui.tool === "circle") { drag = { kind: "circle", x0: ctx.snapW(q.x, "x"), y0: ctx.snapW(q.y, "y") }; return; }

    if (ui.tool === "point") {
      // KOLON: tık = kolon koy (grid'e snap). Yakında kolon varsa yeni koyma — o kolonu seç (taşımak için sürükle)
      const sx0 = ctx.snapW(q.x, "x"), sy0 = ctx.snapW(q.y, "y");
      if (h.np) {
        const p = qi(ui.page, h.np.id);
        drag = { kind: "handle", pid: p.id, sx: q.x, sy: q.y };
        ctx.status("Kolon — sürükle = taşı");
        return;
      }
      ctx.addPoint(sx0, sy0); ctx.status("Kolon eklendi");
      return;
    }

    if (ui.tool === "wall") {
      // DUVAR: kolona bas = oradan başla · duvarın üstüne bas = orada kolon doğar, duvar bölünür (T bağlantı) · boş alana bas = yeni kolon + başla
      const from = h.np ? qi(ui.page, h.np.id) : null;
      if (from) { drag = { kind: "line", x0: from.x, y0: from.y, p0: from.id }; return; }
      // duvarın gövdesine basıldıysa: T bağlantı (manuel — kullanıcı duvara basarak başlattı)
      if (h.nw && (!h.np || !from)) {
        const w = ui.page.walls.find((x2) => x2.id === h.nw!.id);
        if (w) {
          const cl = curveClosest(findPoint(ui.page, w.a)!, findPoint(ui.page, w.b)!, w.ctrl, q.x, q.y);
          // tıklamanın düştüğü nokta (eğri üstündeki en yakın nokta)
          const pid = ctx.attachWall(w.id, cl.x, cl.y);
          if (pid) {
            const pt = findPoint(ui.page, pid);
            const nx = pt?.x ?? cl.x, ny = pt?.y ?? cl.y;
            drag = { kind: "line", x0: nx, y0: ny, p0: pid };
            ctx.status("Duvar ortasından başladı (T bağlantı)");
            return;
          }
        }
      }
      const sx0 = ctx.snapW(q.x, "x"), sy0 = ctx.snapW(q.y, "y");
      drag = { kind: "line", x0: sx0, y0: sy0 };
      return;
    }
  };

  const qi = (pg: Page, id: string) => findPoint(pg, id)!;

  const onMove = (e: { sx: number; sy: number; ctrl: boolean }) => {
    const ui = ctx.get();
    const q = local(ui, e.sx, e.sy);
    const z = ui.cam.zoom;
    ctx.setCursorWorld({ x: Math.round(q.wx), y: Math.round(q.wy) });
    if (!drag) {
      const h = hits(ui, q.x, q.y);
      ctx.setHoverWall(h.np ? null : h.nw?.id ?? null);
      return;
    }
    const d: Drag = drag;
    if (d.kind === "pan") { d.moved = true; ctx.panTo(d.ox + (e.sx - d.sx), d.oy + (e.sy - d.sy)); return; }
    if (d.kind === "movePage") {
      // sayfa da grid'e oturur: yeni konum dünya snap ile
      let nx = d.px + (q.wx - d.wx), ny = d.py + (q.wy - d.wy);
      nx = ctx.snapD(nx, "x"); ny = ctx.snapD(ny, "y");
      ctx.movePage(d.pid, nx, ny); ctx.status("Sayfa taşındı"); return;
    }
    if (d.kind === "sizePage") {
      let w = d.w + (q.wx - d.wx), h = d.h + (q.wy - d.wy);
      // boyut: sağ/alt kenar grid'e oturur (konum + boyut = snap değerleri)
      const right = ctx.snapD(d.px + w, "x"), bottom = ctx.snapD(d.py + h, "y");
      w = right - d.px; h = bottom - d.py;
      ctx.sizePage(d.pid, w, h); ctx.status("Sayfa boyutu"); return;
    }
    if (d.kind === "move") {
      const dx0 = q.x - d.sx, dy0 = q.y - d.sy;
      if (!d.u && Math.hypot(dx0, dy0) * z > 3) { d.u = true; ctx.pushUndo(); }
      if (!d.u) {
        // tıklama (hareket yok): seçim döngüsünü bir ileri al
        if (d.pick) {
          const n = d.pick.cands.length;
          if (n > 1) {
            const nx = d.pick.idx >= 0 ? (d.pick.idx + 1) % n : 0;
            ctx.setSelected(new Set(d.pick.cands[nx]!));
            ctx.status(nx === 0 ? "Şekil seçildi" : "Sonraki şekil seçildi (üst üste)");
          }
        }
        return;
      }
      // ilk noktanın yeni konumu snap'li; tüm seçim aynı delta ile
      const firstId = d.ids[0]; const o0 = firstId ? d.orig[firstId] : null; if (!o0) return;
      const ox0 = o0[0]!, oy0 = o0[1]!;
      const nx = ctx.snapW(ox0 + dx0, "x"), ny = ctx.snapW(oy0 + dy0, "y");
      const dx = nx - ox0, dy = ny - oy0;
      const md = d as unknown as { ldx?: number; ldy?: number };
      ctx.movePoints(d.ids, dx - (md.ldx ?? 0), dy - (md.ldy ?? 0), d.walls);
      md.ldx = dx; md.ldy = dy;
      return;
    }
    if (d.kind === "handle") {
      if (!d.u) { d.u = true; }
      const x = ctx.snapW(q.x, "x"), y = ctx.snapW(q.y, "y");
      ctx.setPoint(d.pid, x, y, false); ctx.status("Nokta taşındı"); return;
    }
    if (d.kind === "knife") {
      if (!d.moved && Math.hypot(q.x - d.sx, q.y - d.sy) * z > 4) d.moved = true;
      if (!d.moved) return;
      const w = ui.page.walls.find((x2) => x2.id === d.wid);
      const a = w && findPoint(ui.page, w.a), b = w && findPoint(ui.page, w.b);
      if (!w || !a || !b) return;
      const cl = curveClosest(a, b, w.ctrl, q.x, q.y);
      if (cl.d * z <= 14 && cl.t > 0.02 && cl.t < 0.98) {
        d.cut = d.cut ?? [];
        const last = d.cut[d.cut.length - 1];
        if (!last || Math.abs(last.t - cl.t) > 0.01) d.cut.push({ t: cl.t, x: cl.x, y: cl.y });
        ctx.setSnapPoint({ x: cl.x, y: cl.y });
      }
      return;
    }
    if (d.kind === "ctrl") {
      if (!d.moved) { d.moved = true; ctx.pushUndo(); }
      // duvarın ortasından çek → yay (quadratic bezier kontrol noktası) — hamur gibi esner
      const x = ctx.snapW(q.x, "x"), y = ctx.snapW(q.y, "y");
      ctx.setWallCtrl(d.wid, [x, y]); ctx.status("Duvar esnetildi"); return;
    }
    if (d.kind === "erase") {
      // fırça: son konumdan bu noktaya kadar değdiği çizgilere sil
      const h2 = hits(ui, q.x, q.y);
      if (h2.nw) { ctx.removeWall(h2.nw.id); }
      d.lastX = q.x; d.lastY = q.y; return;
    }
    if (d.kind === "page") { ctx.setPageDraft({ x0: d.x0, y0: d.y0, x1: q.wx, y1: q.wy }); return; }
    if (d.kind === "rubber") { ctx.setRubber({ x0: d.x0, y0: d.y0, x1: q.x, y1: q.y }); return; }
    // çizim hedefleri (snap + açı kilidi)
    if (d.kind !== "line" && d.kind !== "rect" && d.kind !== "circle") return;
    let tx = ctx.snapW(q.x, "x"), ty = ctx.snapW(q.y, "y");
    if (ui.tool === "wall" && !e.ctrl) {
      const [lx, ly] = lockAngle(d.x0, d.y0, tx, ty, z, ui.doc.grid.angle);
      tx = ctx.snapW(lx, "x"); ty = ctx.snapW(ly, "y");
    }
    ctx.setDraft({ x0: d.x0, y0: d.y0, x1: tx, y1: ty });
    // yapıştığı hedef (snap göstergesi): nokta/yok → grid
    ctx.setSnapPoint(tx === ctx.snapW(q.x, "x") && ty === ctx.snapW(q.y, "y") ? null : { x: tx, y: ty });
  };

  const onUp = (e: { sx: number; sy: number; ctrl: boolean }) => {
    const ui = ctx.get();
    const q = local(ui, e.sx, e.sy);
    const z = ui.cam.zoom;
    const d = drag; drag = null;
    if (!d) return;
    if (d.kind === "pan") {
      if (!d.moved && ui.tool === "pan") {
        const hit = ui.doc.pages.find((pg) => q.wx >= pg.x && q.wy >= pg.y && q.wx <= pg.x + pg.w && q.wy <= pg.y + pg.h);
        if (hit && hit.id !== ui.page.id) { ctx.openPage(hit.id); ctx.status(`Sayfa seçildi: ${hit.name}`); }
      }
      return;
    }
    if (d.kind === "move") {
      const dx0 = q.x - d.sx, dy0 = q.y - d.sy;
      if (!d.u && Math.hypot(dx0, dy0) * z > 3) { d.u = true; ctx.pushUndo(); }
      if (!d.u) {
        // tıklama (hareket yok): seçim döngüsünü bir ileri al
        if (d.pick) {
          const n = d.pick.cands.length;
          if (n > 1) {
            const nx = d.pick.idx >= 0 ? (d.pick.idx + 1) % n : 0;
            ctx.setSelected(new Set(d.pick.cands[nx]!));
            ctx.status(nx === 0 ? "Şekil seçildi" : "Sonraki şekil seçildi (üst üste)");
          }
        }
        return;
      }
      // ilk noktanın yeni konumu snap'li; tüm seçim aynı delta ile
      const firstId = d.ids[0]; const o0 = firstId ? d.orig[firstId] : null; if (!o0) return;
      const ox0 = o0[0]!, oy0 = o0[1]!;
      const nx = ctx.snapW(ox0 + dx0, "x"), ny = ctx.snapW(oy0 + dy0, "y");
      const dx = nx - ox0, dy = ny - oy0;
      const md = d as unknown as { ldx?: number; ldy?: number };
      ctx.movePoints(d.ids, dx - (md.ldx ?? 0), dy - (md.ldy ?? 0), d.walls);
      md.ldx = dx; md.ldy = dy;
      return;
    }
    if (d.kind === "handle") { ctx.setSnapPoint(null); ctx.status("Nokta taşındı"); return; }
    if (d.kind === "ctrl") { ctx.setSnapPoint(null); return; }
    if (d.kind === "knife") {
      ctx.setSnapPoint(null);
      if (!d.moved) { ctx.removeWall(d.wid); ctx.status("Silindi"); return; }
      const cuts = d.cut ?? [];
      if (cuts.length < 2) { ctx.status("Kesim için duvar üzerinde sürükle"); return; }
      const t0 = Math.min(...cuts.map((c) => c.t)), t1 = Math.max(...cuts.map((c) => c.t));
      // aynı duvar üzerinde t0..t1 bölümünü kaldır → 0..t0 ve t1..1 parçaları kalır
      if (ctx.cutWall && ctx.cutWall(d.wid, t0, t1)) ctx.status("Bölüm alındı (cımbız)");
      return;
    }
    if (d.kind === "erase") { ctx.status("Silindi"); return; }
    if (d.kind === "movePage") { ctx.status("Sayfa taşındı"); return; }
    if (d.kind === "sizePage") { ctx.status("Sayfa boyutu değişti"); return; }
    if (d.kind === "page") {
      ctx.setPageDraft(null);
      if (Math.hypot(q.wx - d.x0, q.wy - d.y0) * z <= 6) return;
      ctx.addPageRect(Math.min(d.x0, q.wx), Math.min(d.y0, q.wy), Math.max(d.x0, q.wx), Math.max(d.y0, q.wy));
      ctx.status("Yeni sayfa eklendi"); return;
    }
    if (d.kind === "rubber") {
      const r = { x0: d.x0, y0: d.y0, x1: q.x, y1: q.y }; ctx.setRubber(null);
      if (Math.hypot(r.x1 - r.x0, r.y1 - r.y0) * z <= 4) { if (ui.selected.size) { ctx.setSelected(new Set()); ctx.status("Seçim bırakıldı"); } return; }
      // kutu içindeki duvarlar (iki ucu da içinde)
      const xa = Math.min(r.x0, r.x1), xb = Math.max(r.x0, r.x1), ya = Math.min(r.y0, r.y1), yb = Math.max(r.y0, r.y1);
      const inBox = (p: { x: number; y: number }) => p.x >= xa && p.x <= xb && p.y >= ya && p.y <= yb;
      const sel = new Set<string>();
      for (const w of ui.page.walls) { const a = findPoint(ui.page, w.a), b = findPoint(ui.page, w.b); if (a && b && inBox(a) && inBox(b)) sel.add(w.id); }
      ctx.setSelected(sel); ctx.status(`Kutu seçimi: ${sel.size} duvar`); return;
    }
    // çizim
    ctx.setDraft(null); ctx.setSnapPoint(null);
    if (d.kind !== "line" && d.kind !== "rect" && d.kind !== "circle") return;
    let tx = ctx.snapW(q.x, "x"), ty = ctx.snapW(q.y, "y");
    if (ui.tool === "wall" && !e.ctrl) { const [lx, ly] = lockAngle(d.x0, d.y0, tx, ty, z, ui.doc.grid.angle); tx = ctx.snapW(lx, "x"); ty = ctx.snapW(ly, "y"); }
    const moved = Math.hypot(tx - d.x0, ty - d.y0) * z;
    if (moved <= 4) {
      if (ui.tool === "wall" && d.kind === "line") {
        // tık-tık duvar: 1. tık başlangıç, 2. tık bitiş
        if (!ui.wallStart) {
          ctx.setWallStart({ x: d.x0, y: d.y0, pid: d.p0 });
          ctx.status("Duvar başlangıcı — bitiş kolonuna tıkla");
        } else {
          const st = ui.wallStart;
          const p1 = hits(ui, q.x, q.y).np?.id;
          ctx.addLine(st.x, st.y, tx, ty, d.p0 && d.p0 !== st.pid ? d.p0 : undefined, p1 && p1 !== st.pid ? p1 : undefined);
          ctx.setWallStart(null); ctx.status("Duvar eklendi");
        }
        return;
      }
      if (d.kind !== "line") ctx.status("Sürükleyerek çiz");
      return;
    }
    // sürükleme: tık-tık başlangıcı varsa onu kullan
    if (ui.tool === "wall" && ui.wallStart) {
      const st = ui.wallStart;
      const h2 = hits(ui, q.x, q.y);
      const p1 = h2.np && h2.np.id !== st.pid ? h2.np.id : undefined;
      ctx.addLine(st.x, st.y, tx, ty, st.pid, p1);
      ctx.setWallStart(null); ctx.status("Duvar eklendi");
      return;
    }
    if (d.kind === "line") {
      // bitiş: kullanıcı bir kolona tıkladıysa (ekran ~8px) o kolon; değilse yeni kolon
      const h2 = hits(ui, q.x, q.y);
      const p1 = h2.np && h2.np.id !== d.p0 ? h2.np.id : undefined;
      ctx.addLine(d.x0, d.y0, tx, ty, d.p0, p1);
      ctx.status("Duvar eklendi");
    }
    else if (d.kind === "rect") { ctx.addRect(Math.min(d.x0, tx), Math.min(d.y0, ty), Math.max(d.x0, tx), Math.max(d.y0, ty)); ctx.status("Dikdörtgen eklendi"); }
    else if (d.kind === "circle") {
      // köşeden köşeye kutu: daire kutuya sığar (kare kutu → tam daire)
      const xa = Math.min(d.x0, tx), xb = Math.max(d.x0, tx), ya = Math.min(d.y0, ty), yb = Math.max(d.y0, ty);
      const w = xb - xa, h = yb - ya;
      const rC = Math.round(Math.min(w, h) / 2); if (rC < 2) return;
      ctx.addCircle(Math.round((xa + xb) / 2), Math.round((ya + yb) / 2), rC); ctx.status(`Daire (r=${rC})`);
    }
  };

  void gridStep; void activePage;
  // Fare / touchpad:
  //  - Ctrl+tekerlek veya pinch (ctrlKey=true) → imleç merkezli ZOOM (yukarı = yakınlaş)
  //  - Shift+tekerlek → yatay kaydırma
  //  - tekerlek → dikey kaydırma (pan): touchpad iki parmak kaydırma da buraya gelir
  return { onDown, onMove, onUp, onWheel: (e: { deltaX?: number; deltaY: number; ctrl: boolean; shift?: boolean; sx?: number; sy?: number; preventDefault: () => void }) => {
    const ui = ctx.get();
    if (e.ctrl) { e.preventDefault(); ctx.stepZoom(Math.max(-3, Math.min(3, -e.deltaY / 60))); return; }
    e.preventDefault();
    const dx = e.shift ? e.deltaY : (e.deltaX ?? 0), dy = e.shift ? 0 : e.deltaY;
    ctx.panTo(ui.cam.ox - dx, ui.cam.oy - dy);
  } };
}
