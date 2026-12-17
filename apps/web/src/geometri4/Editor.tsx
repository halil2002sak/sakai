// geometri4/Editor.tsx - PARÇALARI BİRLEŞTİREN İNCE KATMAN
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as CM from "@radix-ui/react-context-menu";
import { activePage } from "./core/model";
import type { Doc } from "./core/model";
import { snapInPage, snapOnCanvas } from "./core/grid";
import { toWorld, stepZoomPct } from "./core/view";
import { useDoc } from "./state/useDoc";
import { useView } from "./state/useView";
import { createInput, type Tool, type Ui } from "./canvas/input";
import { toScreen } from "./core/view";
import { selectedLoops } from "./core/shapes";
import { render, type Overlay } from "./canvas/render";
import { BarV2, TOOLS } from "./ui/BarV2";
import { SidePanel } from "./ui/SidePanel";
import { renderMini, miniTransform } from "./canvas/minimap";
import { exportPNG, exportSVG } from "./export";

export function Editor(_props: { t?: (k: string) => string }) {
  const D = useDoc();
  const [size, setSize] = useState({ W: 0, H: 0 });
  const [tool, setToolState] = useState<Tool>("wall");
  const [shapeMode, setShapeMode] = useState<"line" | "rect" | "circle">("line");
  const effTool: Tool = tool === "wall" && shapeMode !== "line" ? shapeMode : tool;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Ui["draft"]>(null);
  const [rubber, setRubber] = useState<Ui["rubber"]>(null);
  const [pageDraft, setPageDraft] = useState<Ui["pageDraft"]>(null);
  const [hoverWall, setHoverWall] = useState<string | null>(null);
  const [cursorWorld, setCursorWorld] = useState({ x: 0, y: 0 });
  const [snapPoint, setSnapPoint] = useState<{ x: number; y: number } | null>(null);
  const [wallStart, setWallStart] = useState<Ui["wallStart"]>(null);
  const [fillColor, setFillColor] = useState("#4a7fc0");
  const [status, setStatus] = useState("");
  const [flash, setFlash] = useState(0);
  const [toast, setToast] = useState<{ id: number; title: string; hint: string } | null>(null);
  const [panelTab, setPanelTab] = useState<"settings" | "help" | null>(null);
  const miniRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const doc = D.doc; const page = activePage(doc);
  const V = useView(doc, size.W, size.H);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { if (status) { setStatus(status); setFlash((n) => n + 1); } }, [status]);

  // sahne boyutu
  useEffect(() => {
    const st = stageRef.current; if (!st) return;
    const ro = new ResizeObserver(() => setSize({ W: st.clientWidth, H: st.clientHeight }));
    ro.observe(st); setSize({ W: st.clientWidth, H: st.clientHeight });
    return () => ro.disconnect();
  }, []);

  // kamera senkronu (zoom/boyut/sayfa değişince)
  useEffect(() => { if (size.W && size.H) V.sync(doc); }, [doc.zoom, size.W, size.H, doc.activePage, page.w, page.h, page.x, page.y]);

  const showToast = useCallback((t: { title: string; hint: string }) => {
    setToast({ id: Date.now(), ...t });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const setTool = useCallback((t: Tool) => { setToolState(t); setDraft(null); setRubber(null); setPageDraft(null); setWallStart(null); if (t === "wall") setShapeMode("line"); }, []);

  // fare → komut bağlantısı (her render taze)
  const ctxRef = useRef({ doc, cam: V.camRef.current, page, tool, selected, draft, rubber, pageDraft, hoverWall, snapPoint, cursorWorld, wallStart } as Ui);
  ctxRef.current = { doc, cam: V.camRef.current, page, tool: effTool, selected, draft, rubber, pageDraft, hoverWall, snapPoint, cursorWorld, wallStart };
  const input = useMemo(() => createInput({
    get: () => ctxRef.current,
    // TUVAL düzeyi (sayfa taşıma/boyut): dünya hedefleri — sayfa kenarları + grid
    snapD: (v, axis) => snapOnCanvas(v, D.doc, V.camRef.current.zoom, axis),
    // SAYFA içi (içerik): sayfa kenarları/merkezi + sayfanın noktaları + grid (sayfa-yerel)
    snapW: (v, axis) => snapInPage(v, D.doc, activePage(D.doc), V.camRef.current.zoom, axis),
    status: (m) => setStatus(m),
    redraw: () => V.redraw(),
    setSelected: (s) => setSelected(s),
    setDraft: (d) => setDraft(d),
    setRubber: (r) => setRubber(r),
    setPageDraft: (d) => setPageDraft(d),
    setHoverWall: (id) => setHoverWall(id),
    setCursorWorld: (p) => setCursorWorld(p),
    setSnapPoint: (p) => setSnapPoint(p),
    setWallStart: (w) => setWallStart(w),
    addPoint: (x, y) => D.addPoint(x, y),
    attachWall: (wid, x, y) => D.attachWall(wid, x, y),
    setPoint: (pid, x, y, undo = true) => D.setPoint(pid, x, y, undo),
    setWallCtrl: (wid, ctrl) => D.setWallCtrl(wid, ctrl),
    cutWall: (wid, t0, t1) => D.cutWall(wid, t0, t1),
    movePoints: (ids, dx, dy, walls) => D.movePoints(ids, dx, dy, walls),
    pushUndo: () => D.pushUndo(),
    panTo: (ox, oy) => { V.camRef.current = { ...V.camRef.current, ox, oy }; V.redraw(); },
    openPage: (id) => { D.openPage(id); setSelected(new Set()); setStatus("Sayfa seçildi"); },
    addLine: (ax, ay, bx, by, p0, p1) => D.addLine(ax, ay, bx, by, doc.sw, p0, p1),
    addRect: (x0, y0, x1, y1) => D.addRect(x0, y0, x1, y1, doc.sw),
    addCircle: (cx, cy, r) => D.addCircle(cx, cy, r, doc.sw),
    addPageRect: (x0, y0, x1, y1) => D.addPageRect(x0, y0, x1, y1),
    removeWall: (id) => D.removeWall(id),
    removeWalls: (ids) => D.removeWalls(ids),
    movePage: (pid, x, y) => D.movePage(pid, x, y),
    sizePage: (pid, w, h) => D.sizePage(pid, w, h),
    stepZoom: (amount) => {
      // zoom isteklerini rAF'de topla → her frame'de tek güncelleme (wheel burst'ünde React render biriktirmez, akıcı)
      zoomAcc.current += amount;
      if (zoomRaf.current != null) return;
      zoomRaf.current = requestAnimationFrame(() => {
        zoomRaf.current = null;
        const n = zoomAcc.current; zoomAcc.current = 0;
        if (!n) return;
        D.setDoc((dd) => {
          const z = Math.max(5, Math.min(4000, Math.round(dd.zoom * Math.pow(1.06, n))));
          return { ...dd, zoom: z };
        });
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [V.camRef, doc.sw, doc.activePage]);

  // çizim (render)
  useEffect(() => {
    const cv = canvasRef.current; if (!cv || !size.W || !size.H) return;
    const shapeKind = tool === "wall" && shapeMode !== "line" ? shapeMode : tool;
    const isShapeDraft = draft && (shapeKind === "rect" || shapeKind === "circle");
    // sayfa basligi (Sayfa araci): tab genisligi ekranda = offsetWidth * olcek(s); sayfa ust kenari bu aralikta kesilir
    const ph0 = pheadRef.current;
    const phS = Math.max(0.65, Math.min(2.5, V.camRef.current.zoom));
    const pheadW = tool === "page" && ph0 ? ph0.offsetWidth * phS : 0;
    const ov: Overlay = {
      pheadW,
      hoverWall, selected, rubber, pageDraft, snapPoint,
      draftLine: isShapeDraft ? null : draft,
      draftShape: isShapeDraft ? { kind: shapeKind as "rect" | "circle", ...draft! } : null,
      wallStart: tool === "wall" ? (wallStart ? { x: wallStart.x, y: wallStart.y } : null) : null,
      cursor: { x: cursorWorld.x - page.x, y: cursorWorld.y - page.y },
      selectedLoops: selected.size ? selectedLoops(page, selected).map((lp) => lp.map((pid, i) => {
        const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
        const w = page.walls.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
        return w?.id ?? "";
      }).filter(Boolean)) : [],
    };
    render(cv, size.W, size.H, doc, V.camRef.current, ov);
    if (miniRef.current) renderMini(miniRef.current, doc, V.camRef.current, size.W, size.H);
    // sayfa başlığı: canvas ile AYNI frame'de, aynı kamera değerleriyle imperatif yerleştir
    const ph = pheadRef.current;
    if (ph) {
      const cam = V.camRef.current;
      const sp = toScreen(cam, page.x, page.y);
      const z = cam.zoom;
      const H0 = 26, W0 = 330;
      // sayfa ayarlari (baslik) YALNIZ "Sayfa" araci seciliyken gorunur (sayfa ayarlari = sayfa aracinin ozelligi)
      const visible = tool === "page" && sp.x + W0 * z > 0 && sp.x < size.W && sp.y > -H0 * z && sp.y - H0 * z < size.H;
      ph.style.opacity = visible ? "1" : "0";
      ph.style.pointerEvents = visible ? "auto" : "none";
      if (visible) {
        // not: scale() HTML metni bulaniklastirir; CSS zoom vektor metni keskin tutar
        // baslik okunur kalsin: zoom 32%'de bile en az 0.65 olcekte gosterilir
        const s = Math.max(0.65, Math.min(2.5, z));
        // konum left/top ile birebir (transform karisikligi yok): taban = sayfa ust kenari (sp.y), olcek = scale
        const h = 30; // .geo-phead yuksekligi (px, olceksiz)
        ph.style.left = `${sp.x}px`;
        // taban = canvas ust kenar cizgisi (s.y + 0.5) tam hizasinda — arada bosluk/kayma yok
        ph.style.top = `${sp.y + 0.5 - h * s}px`;
        ph.style.transformOrigin = "left top";
        ph.style.transform = `scale(${s})`;
      }
    }
  });

  // tekerlek / touchpad: non-passive listener (preventDefault için)
  useEffect(() => {
    const st = stageRef.current; if (!st) return;
    const h = (e: WheelEvent) => input.onWheel({ deltaX: e.deltaX, deltaY: e.deltaY, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, preventDefault: () => e.preventDefault() });
    st.addEventListener("wheel", h, { passive: false });
    return () => st.removeEventListener("wheel", h);
  }, [input]);

  // klavye
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) D.redo(); else D.undo(); return; }
      if (mod && k === "y") { e.preventDefault(); D.redo(); return; }
      if (mod && k === "a") { e.preventDefault(); setSelected(new Set(page.walls.map((w) => w.id))); setStatus("Hepsi seçildi"); return; }
      if ((k === "delete" || k === "backspace") && selected.size) { e.preventDefault(); D.removeWalls(new Set(selected)); setSelected(new Set()); setStatus("Seçilenler silindi"); return; }
      if (k === "escape") { setSelected(new Set()); setDraft(null); setRubber(null); setPageDraft(null); setWallStart(null); setStatus("İptal"); return; }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [D, selected]);

  // ÖZEL İMLEÇ (DOM): pointermove doğrudan transform yazar (React render yok → akıcı, tam fare noktası)
  const curRef = useRef<HTMLDivElement | null>(null);
  const pheadRef = useRef<HTMLDivElement | null>(null);
  const zoomAcc = useRef(0);
  const zoomRaf = useRef<number | null>(null);
  const moveCursor = useCallback((e: { clientX: number; clientY: number }) => {
    const d = curRef.current; if (!d) return;
    const st = stageRef.current; if (!st) return;
    const r = st.getBoundingClientRect();
    d.style.transform = `translate3d(${e.clientX - r.left}px, ${e.clientY - r.top}px, 0)`;
    d.style.opacity = "1";
  }, []);
  const onDown = (e: React.PointerEvent) => {
    setPanelTab(null);
    const cv = canvasRef.current; if (!cv) return;
    cv.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect();
    moveCursor(e);
    input.onDown({ sx: e.clientX - r.left, sy: e.clientY - r.top, button: e.button, alt: e.altKey });
  };
  const onMove = (e: React.PointerEvent) => {
    const cv = canvasRef.current; if (!cv) return;
    const r = cv.getBoundingClientRect();
    moveCursor(e);
    input.onMove({ sx: e.clientX - r.left, sy: e.clientY - r.top, ctrl: e.ctrlKey });
  };
  const onUp = (e: React.PointerEvent) => {
    const cv = canvasRef.current; if (!cv) return;
    const r = cv.getBoundingClientRect();
    input.onUp({ sx: e.clientX - r.left, sy: e.clientY - r.top, ctrl: e.ctrlKey });
  };

  const toolName = TOOLS.find((t) => t.id === tool)?.label ?? "";
  const menuPlaceholder = null;

  const commands: { id: string; label: string; hint?: string; run: () => void }[] = [
    { id: "t-select", label: "Araç: Seç", hint: "V", run: () => setTool("select") },
    { id: "t-bend", label: "Araç: Esnet", run: () => { setTool("bend"); } },
    { id: "t-point", label: "Araç: Kolon", run: () => { setTool("point"); } },
    { id: "t-wall", label: "Araç: Duvar", hint: "P", run: () => { setTool("wall"); setShapeMode("line"); } },
    { id: "t-rect", label: "Araç: Duvar → Dikdörtgen", run: () => { setTool("wall"); setShapeMode("rect"); } },
    { id: "t-circle", label: "Araç: Duvar → Daire", run: () => { setTool("wall"); setShapeMode("circle"); } },
    { id: "t-eraser", label: "Araç: Silgi", hint: "E", run: () => setTool("eraser") },
    { id: "t-page", label: "Araç: Sayfa (yeni sayfa çiz)", run: () => setTool("page") },
    { id: "t-pan", label: "Araç: Kaydır", hint: "H", run: () => setTool("pan") },
    { id: "undo", label: "Geri al", hint: "Ctrl+Z", run: () => D.undo() },
    { id: "redo", label: "İleri al", hint: "Ctrl+Y", run: () => D.redo() },
    { id: "fit", label: "Tam sayfa (sayfayı sığdır)", run: () => V.fit(D.doc, D.setDoc) },
    { id: "zin", label: "Yakınlaş", hint: "Ctrl+tekerlek ↑", run: () => input.onWheel({ deltaY: -1, ctrl: true, preventDefault: () => {} }) },
    { id: "zout", label: "Uzaklaş", hint: "Ctrl+tekerlek ↓", run: () => input.onWheel({ deltaY: 1, ctrl: true, preventDefault: () => {} }) },
    { id: "settings", label: "Ayarlar (grid, hücre, sayfa)", run: () => setPanelTab("settings") },
    { id: "help", label: "Yardım / kısa rehber", run: () => setPanelTab("help") },
    { id: "clear", label: "Sayfayı temizle", run: () => { D.clearActive(); setSelected(new Set()); } },
    { id: "dup", label: "Sayfayı kopyala", run: () => D.duplicatePage(page.id) },
    { id: "delpage", label: "Sayfayı sil", run: () => { D.removePage(page.id); setSelected(new Set()); } },
    { id: "grid", label: "Grid aç/kapa", run: () => D.setDoc((dd) => ({ ...dd, grid: { ...dd.grid, on: !dd.grid.on } })) },
    { id: "snap", label: "Yapıştır aç/kapa", run: () => D.setDoc((dd) => ({ ...dd, grid: { ...dd.grid, snap: !dd.grid.snap } })) },
    { id: "export-svg", label: "SVG indir", run: () => exportSVG(page, doc.sw) },
    { id: "export-png", label: "PNG indir", run: () => exportPNG(page, doc.sw) },
  ];
  // komutları kabuğa yayınla (tek Ctrl+K paleti için)
  useEffect(() => {
    const w = window as unknown as { __geoCommands?: typeof commands; __geoOpenPalette?: () => void };
    w.__geoCommands = commands;
    return () => { delete w.__geoCommands; };
  }, [commands]);
  return (
    <div className="geo-edit">
      <BarV2
        doc={doc} setDoc={D.setDoc} tool={tool} setTool={setTool}
        canUndo={D.canUndo} canRedo={D.canRedo} undo={D.undo} redo={D.redo}
        onClear={() => { D.clearActive(); setSelected(new Set()); setStatus("Sayfayı temizle"); }}
        onExport={(kind) => kind === "svg" ? exportSVG(page, doc.sw) : exportPNG(page, doc.sw)}
        onZoom={(z) => D.setDoc((dd) => ({ ...dd, zoom: z }))}
        onStepZoom={(dir) => D.setDoc((dd) => ({ ...dd, zoom: Math.max(5, Math.min(4000, Math.round(dd.zoom * Math.pow(1.06, dir)))) }))}
        onFit={() => V.fit(doc, D.setDoc)}
        openPage={(id) => { D.openPage(id); setSelected(new Set()); }}
        onToast={showToast}
        panelTab={panelTab} openPanel={setPanelTab}
        shapeMode={shapeMode} setShapeMode={setShapeMode}
        selected={selected}
        fillColor={fillColor} setFillColor={setFillColor}
        onFill={(c) => { if (selected.size) D.fillWalls(selected, c); }}
        onUnion={() => { const n = D.combineSelection(selected, "union"); if (n.size) { setSelected(n); setStatus("Birleştirildi"); } else setStatus("En az 2 kapalı bölge seç"); }}
        onMinus={() => { const n = D.combineSelection(selected, "minus"); if (n.size) { setSelected(n); setStatus("Çıkarıldı"); } else setStatus("En az 2 kapalı bölge seç"); }}
        onIntersect={() => { const n = D.combineSelection(selected, "intersect"); if (n.size) { setSelected(n); setStatus("Kesiştirildi"); } else setStatus("En az 2 kapalı bölge seç"); }}
        onDetach={() => { const c = D.detachSelection(selected); if (c) { setSelected(new Set()); setStatus(`Ayrıldı (${c} duvar)`); } else setStatus("Seçili bölge yok"); }}
      />
      <div style={{ flex: 1, display: "flex", minHeight: 0, position: "relative" }}>
        <div ref={stageRef} style={{ flex: 1, position: "relative", minWidth: 0, overflow: "hidden", cursor: tool === "pan" ? "grab" : "none" }}
          onPointerMove={moveCursor} onPointerLeave={() => { const d = curRef.current; if (d) d.style.opacity = "0"; }}>
          {toast && <div key={toast.id} className="geo-toast"><b>{toast.title}</b><span>{toast.hint}</span></div>}
          {/* SAYFA BAŞLIĞI + AYARLAR: sayfanın hemen üstünde (konum/ölçek canvas ile aynı frame'de imperatif yazılır) */}
          {(() => {
            return (
              <div ref={pheadRef} className="geo-phead" style={{ left: 0, top: 0, opacity: 0 }} onPointerDown={(e) => e.stopPropagation()}>
                <input className="geo-phead-ad" value={page.name} title="Sayfa adı" aria-label="Sayfa adı"
                  onChange={(e) => { e.stopPropagation(); D.patchPage(page.id, { name: e.target.value }); }} />
                <input className="geo-phead-sz" type="number" value={page.w} min={60} title="Sayfa genişliği (px)" aria-label="Sayfa genişliği"
                  onChange={(e) => { const w = Math.max(60, Math.round(Number(e.target.value) || page.w)); D.patchPage(page.id, { w }); }} />
                <span className="geo-phead-x">×</span>
                <input className="geo-phead-sz" type="number" value={page.h} min={60} title="Sayfa yüksekliği (px)" aria-label="Sayfa yüksekliği"
                  onChange={(e) => { const h = Math.max(60, Math.round(Number(e.target.value) || page.h)); D.patchPage(page.id, { h }); }} />
                <button type="button" className="geo-phead-btn" title="Yeni sayfa (birden çok sayfa)" onClick={() => D.addPageRect(page.x + page.w + 128, page.y, page.x + page.w + 128 + 1024, page.y + 1024)}>+</button>
                <button type="button" className="geo-phead-btn" title="Sayfayı kopyala" onClick={() => D.duplicatePage(page.id)}>⧉</button>
                <button type="button" className="geo-phead-btn geo-phead-sil" title="Sayfayı sil" aria-label="Sayfayı sil" onClick={() => { D.removePage(page.id); setSelected(new Set()); }}>Sil</button>
              </div>
            );
          })()}
          <div ref={curRef} className="geo-cur" data-mode={tool === "pan" ? "pan" : tool === "select" || tool === "bend" ? "select" : tool === "eraser" ? "erase" : tool === "shape" ? "shape" : "draw"} aria-hidden />

          <CM.Root>
            <CM.Trigger asChild>
              <canvas ref={canvasRef} style={{ display: "block", width: "100%", height: "100%", touchAction: "none", cursor: tool === "pan" ? "grab" : "none" }}
                onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
            </CM.Trigger>
            <CM.Portal>
              <CM.Content className="geo-menu geo-menu-radix" collisionPadding={8} onPointerDown={(e) => e.stopPropagation()}>
                {selected.size > 0 && (<>
                  <CM.Item className="geo-menu-item" onSelect={() => { D.removeWalls(new Set(selected)); setSelected(new Set()); }}>Sil <span>Del</span></CM.Item>
                  <CM.Item className="geo-menu-item" onSelect={() => setSelected(new Set())}>Seçimi bırak</CM.Item>
                  <CM.Separator className="geo-menu-sep" />
                </>)}
                <CM.Item className="geo-menu-item" onSelect={() => D.undo()}>Geri <span>Ctrl+Z</span></CM.Item>
                <CM.Item className="geo-menu-item" onSelect={() => D.redo()}>İleri <span>Ctrl+Y</span></CM.Item>
                <CM.Item className="geo-menu-item" onSelect={() => { D.clearActive(); setSelected(new Set()); }}>Sayfayı temizle</CM.Item>
                <CM.Item className="geo-menu-item" onSelect={() => D.duplicatePage(page.id)}>Sayfayı kopyala</CM.Item>
                <CM.Item className="geo-menu-item" onSelect={() => { D.removePage(page.id); setSelected(new Set()); }}>Sayfayı sil</CM.Item>
                <CM.Separator className="geo-menu-sep" />
                <CM.Item className="geo-menu-item" onSelect={() => D.setDoc((dd) => ({ ...dd, zoom: stepZoomPct(dd.zoom, 1) }))}>Yakınlaş</CM.Item>
                <CM.Item className="geo-menu-item" onSelect={() => D.setDoc((dd) => ({ ...dd, zoom: stepZoomPct(dd.zoom, -1) }))}>Uzaklaş</CM.Item>
                <CM.Item className="geo-menu-item" onSelect={() => V.fit(D.doc, D.setDoc)}>Tam sayfa</CM.Item>
                <CM.Separator className="geo-menu-sep" />
                <CM.Item className="geo-menu-item" onSelect={() => { (window as unknown as { __geoOpenPalette?: () => void }).__geoOpenPalette?.(); }}>Komut paleti <span>Ctrl+K</span></CM.Item>
                <CM.Item className="geo-menu-item" onSelect={() => setPanelTab("settings")}>Ayarlar</CM.Item>
              </CM.Content>
            </CM.Portal>
          </CM.Root>
      {/* MİNİMAP */}
      <div className="geo-mini" title="Mini harita — tıkla: oraya kaydır">
        <canvas ref={miniRef} width={230} height={140}
          onClick={(e) => {
            const cv = miniRef.current; if (!cv) return;
            const r = cv.getBoundingClientRect();
            const mx = ((e.clientX - r.left) / r.width) * cv.width, my = ((e.clientY - r.top) / r.height) * cv.height;
            const { sc, ox, oy } = miniTransform(doc, cv.width, cv.height, V.camRef.current, size.W, size.H);
            const wx = (mx - ox) / sc, wy = (my - oy) / sc;
            V.camRef.current = { ...V.camRef.current, ox: size.W / 2 - wx * V.camRef.current.zoom, oy: size.H / 2 - wy * V.camRef.current.zoom };
            V.redraw();
          }} />
      </div>
        </div>
        {menuPlaceholder}
      {panelTab && <SidePanel tab={panelTab} setTab={setPanelTab} doc={doc} setDoc={D.setDoc} page={page} tool={tool} />}
      </div>
      <div className="geo-status">
        <span>X <b>{cursorWorld.x}</b> Y <b>{cursorWorld.y}</b></span>
        <span key={flash} className="geo-status-msg">{status || toolName}</span>
        <span style={{ flex: 1 }} />
        <span>{page.name} · {Math.round(page.w)}×{Math.round(page.h)}</span>
        <span>{doc.zoom}%</span>
      </div>
    </div>
  );
}
export default Editor;
void toWorld; void (null as unknown as Doc);
