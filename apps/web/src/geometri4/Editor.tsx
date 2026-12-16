// geometri4/Editor.tsx - PARÇALARI BİRLEŞTİREN İNCE KATMAN
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activePage } from "./core/model";
import type { Doc } from "./core/model";
import { snapInPage, snapOnCanvas } from "./core/grid";
import { toWorld, stepZoomPct } from "./core/view";
import { useDoc } from "./state/useDoc";
import { useView } from "./state/useView";
import { createInput, type Tool, type Ui } from "./canvas/input";
import { render, type Overlay } from "./canvas/render";
import { Bar, TOOLS } from "./ui/Chrome";
import { SidePanel } from "./ui/SidePanel";
import { renderMini, miniTransform } from "./canvas/minimap";
import { exportPNG, exportSVG } from "./export";

export function Editor(_props: { t?: (k: string) => string }) {
  const D = useDoc();
  const [size, setSize] = useState({ W: 0, H: 0 });
  const [tool, setToolState] = useState<Tool>("draw");
  const [shapeMode, setShapeMode] = useState<"line" | "rect" | "circle">("line");
  const effTool: Tool = tool === "draw" && shapeMode !== "line" ? shapeMode : tool;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState<Ui["draft"]>(null);
  const [rubber, setRubber] = useState<Ui["rubber"]>(null);
  const [pageDraft, setPageDraft] = useState<Ui["pageDraft"]>(null);
  const [hoverWall, setHoverWall] = useState<string | null>(null);
  const [cursorWorld, setCursorWorld] = useState({ x: 0, y: 0 });
  const [status, setStatus] = useState("");
  const [flash, setFlash] = useState(0);
  const [toast, setToast] = useState<{ id: number; title: string; hint: string } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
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

  const setTool = useCallback((t: Tool) => { setToolState(t); setDraft(null); setRubber(null); setPageDraft(null); setMenu(null); }, []);

  // fare → komut bağlantısı (her render taze)
  const ctxRef = useRef({ doc, cam: V.camRef.current, page, tool, selected, draft, rubber, pageDraft, hoverWall, cursorWorld } as Ui);
  ctxRef.current = { doc, cam: V.camRef.current, page, tool: effTool, selected, draft, rubber, pageDraft, hoverWall, cursorWorld };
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
    panTo: (ox, oy) => { V.camRef.current = { ...V.camRef.current, ox, oy }; V.redraw(); },
    openPage: (id) => { D.openPage(id); setSelected(new Set()); setStatus("Sayfa seçildi"); },
    addLine: (ax, ay, bx, by) => D.addLine(ax, ay, bx, by, doc.sw),
    addRect: (x0, y0, x1, y1) => D.addRect(x0, y0, x1, y1, doc.sw),
    addCircle: (cx, cy, r) => D.addCircle(cx, cy, r, doc.sw),
    addPageRect: (x0, y0, x1, y1) => D.addPageRect(x0, y0, x1, y1),
    removeWall: (id) => D.removeWall(id),
    removeWalls: (ids) => D.removeWalls(ids),
    movePage: (pid, x, y) => D.movePage(pid, x, y),
    sizePage: (pid, w, h) => D.sizePage(pid, w, h),
    stepZoom: (dir) => { D.setDoc((dd) => ({ ...dd, zoom: stepZoomPct(dd.zoom, dir) })); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [V.camRef, doc.sw, doc.activePage]);

  // çizim (render)
  useEffect(() => {
    const cv = canvasRef.current; if (!cv || !size.W || !size.H) return;
    const ov: Overlay = { hoverWall, selected, draftLine: draft, rubber, pageDraft };
    render(cv, size.W, size.H, doc, V.camRef.current, ov);
    if (miniRef.current) renderMini(miniRef.current, doc, V.camRef.current, size.W, size.H);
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
      if ((k === "delete" || k === "backspace") && selected.size) { e.preventDefault(); D.removeWalls(new Set(selected)); setSelected(new Set()); setStatus("Seçilenler silindi"); return; }
      if (k === "escape") { setSelected(new Set()); setDraft(null); setRubber(null); setPageDraft(null); setMenu(null); setStatus("İptal"); return; }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [D, selected]);

  const onDown = (e: React.PointerEvent) => {
    setMenu(null); setPanelTab(null);
    const cv = canvasRef.current; if (!cv) return;
    cv.setPointerCapture(e.pointerId);
    const r = cv.getBoundingClientRect();
    input.onDown({ sx: e.clientX - r.left, sy: e.clientY - r.top, button: e.button, alt: e.altKey });
  };
  const onMove = (e: React.PointerEvent) => {
    const cv = canvasRef.current; if (!cv) return;
    const r = cv.getBoundingClientRect();
    input.onMove({ sx: e.clientX - r.left, sy: e.clientY - r.top, ctrl: e.ctrlKey });
  };
  const onUp = (e: React.PointerEvent) => {
    const cv = canvasRef.current; if (!cv) return;
    const r = cv.getBoundingClientRect();
    input.onUp({ sx: e.clientX - r.left, sy: e.clientY - r.top, ctrl: e.ctrlKey });
  };

  const toolName = TOOLS.find((t) => t.id === tool)?.label ?? "";

  return (
    <div className="geo-edit">
      <Bar
        doc={doc} setDoc={D.setDoc} tool={tool} setTool={setTool}
        canUndo={D.canUndo} canRedo={D.canRedo} undo={D.undo} redo={D.redo}
        onClear={() => { D.clearActive(); setSelected(new Set()); setStatus("Sayfayı temizle"); }}
        onExport={(kind) => kind === "svg" ? exportSVG(page, doc.sw) : exportPNG(page, doc.sw)}
        onZoom={(z) => D.setDoc((dd) => ({ ...dd, zoom: z }))}
        onStepZoom={(dir) => input.onWheel({ deltaY: dir > 0 ? -1 : 1, ctrl: true, preventDefault: () => {} })}
        onFit={() => V.fit(doc, D.setDoc)}
        openPage={(id) => { D.openPage(id); setSelected(new Set()); }}
        onDuplicate={() => D.duplicatePage(page.id)}
        onRemovePage={() => { D.removePage(page.id); setSelected(new Set()); }}
        onToast={showToast} toast={toast}
        panelTab={panelTab} openPanel={setPanelTab}
        shapeMode={shapeMode} setShapeMode={setShapeMode}
      />
      <div style={{ flex: 1, display: "flex", minHeight: 0, position: "relative" }}>
        <div ref={stageRef} style={{ flex: 1, position: "relative", minWidth: 0, overflow: "hidden" }}>
          {toast && <div key={toast.id} className="geo-toast"><b>{toast.title}</b><span>{toast.hint}</span></div>}
          <canvas ref={canvasRef} style={{ display: "block", width: "100%", height: "100%", touchAction: "none", cursor: tool === "pan" ? "grab" : tool === "select" ? "default" : "crosshair" }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
            onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }} />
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
        {panelTab && <SidePanel tab={panelTab} setTab={setPanelTab} doc={doc} setDoc={D.setDoc} page={page} />}
      </div>
      {menu && (
        <div className="geo-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
          {selected.size > 0 && (<>
            <button type="button" className="geo-menu-item" onClick={() => { D.removeWalls(new Set(selected)); setSelected(new Set()); setMenu(null); }}>Sil <span>Del</span></button>
            <button type="button" className="geo-menu-item" onClick={() => { setSelected(new Set()); setMenu(null); }}>Seçimi bırak</button>
            <div className="geo-menu-sep" />
          </>)}
          <button type="button" className="geo-menu-item" onClick={() => { D.undo(); setMenu(null); }}>Geri</button>
          <button type="button" className="geo-menu-item" onClick={() => { D.redo(); setMenu(null); }}>İleri</button>
          <button type="button" className="geo-menu-item" onClick={() => { D.clearActive(); setSelected(new Set()); setMenu(null); }}>Sayfayı temizle</button>
          <button type="button" className="geo-menu-item" onClick={() => { D.duplicatePage(page.id); setMenu(null); }}>Sayfayı kopyala</button>
          <button type="button" className="geo-menu-item" onClick={() => { D.removePage(page.id); setSelected(new Set()); setMenu(null); }}>Sayfayı sil</button>
          <div className="geo-menu-sep" />
          <button type="button" className="geo-menu-item" onClick={() => { D.setDoc((dd) => ({ ...dd, zoom: stepZoomPct(dd.zoom, 1) })); setMenu(null); }}>Yakınlaş</button>
          <button type="button" className="geo-menu-item" onClick={() => { D.setDoc((dd) => ({ ...dd, zoom: stepZoomPct(dd.zoom, -1) })); setMenu(null); }}>Uzaklaş</button>
          <button type="button" className="geo-menu-item" onClick={() => { V.fit(D.doc, D.setDoc); setMenu(null); }}>Tam sayfa</button>
        </div>
      )}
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
