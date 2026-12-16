// geometri3/CadEditor.tsx - modern grafik editör düzeni: üst bar araçları + bağlamsal eylemler, sekmeli sağ panel
import { useEffect, useMemo, useState } from "react";
import { PenLine, Eraser, Hand, Circle, Square, MousePointer, Undo2, Redo2, Trash2, Sun, Moon, FilePlus, Settings2 } from "lucide-react";
import { useCad } from "./useCad";
import { bindKeys, makeInteractions } from "./interact";
import { ZOOMS } from "./model";
import { exportPNG, exportSVG } from "./export";

const TOOLS: { id: string; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: "select", label: "Seç", hint: "Şeklin içine tıkla = seç · tekrar tıkla = bırak · boş sürükle = kutu seçimi", icon: <MousePointer size={16} /> },
  { id: "draw", label: "Kalem", hint: "Sürükle = çizgi çiz (bırak = biter) · duvarın üstüne bas-drag = bük", icon: <PenLine size={16} /> },
  { id: "rect", label: "Dikdörtgen", hint: "Sürükle = dikdörtgen çiz", icon: <Square size={16} /> },
  { id: "circle", label: "Yuvarlak", hint: "Merkeze bas, sürükle = yarıçap → daire", icon: <Circle size={16} /> },
  { id: "eraser", label: "Silgi", hint: "Çizgiye tıkla = sil", icon: <Eraser size={16} /> },
  { id: "page", label: "Sayfa", hint: "Sürükle = yeni sayfa kutusu (grid'e oturur)", icon: <FilePlus size={16} /> },
  { id: "pan", label: "Kaydır", hint: "Sürükle = tuvali kaydır · sayfaya tıkla = sayfayı seç · etiket sürükle = taşı", icon: <Hand size={16} /> },
];

export function CadEditor(_props: { t?: (k: string) => string }) {
  const api = useCad();
  const ix = useMemo(() => makeInteractions(api), [api]);
  const [menu, setMenu] = useState<{ x: number; y: number; onWall: boolean; onSel: boolean } | null>(null);
  const [gear, setGear] = useState(false);
  const [help, setHelp] = useState(false);
  const [toast, setToast] = useState<{ id: number; title: string; hint: string } | null>(null);
  const toolId = api.state.tool;
  useEffect(() => {
    const t = TOOLS.find((t) => t.id === toolId); if (!t) return;
    const id = Date.now();
    setToast({ id, title: t.label, hint: t.hint });
    const h = setTimeout(() => setToast((cur) => (cur && cur.id === id ? null : cur)), 2600);
    return () => clearTimeout(h);
  }, [toolId]);
  useEffect(() => bindKeys(api));
  const s = api.state;
  const openMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    const cv = api.refs.canvasRef.current; if (!cv) return;
    const r = cv.getBoundingClientRect();
    const onWall = s.hoverWall !== null;
    setMenu({ x: e.clientX, y: e.clientY, onWall, onSel: s.selWalls.size + s.selPts.size > 0 });
    void r;
  };
  const hasSel = s.selWalls.size + s.selPts.size > 0;

  return (
    <div className="geo-edit">
      {/* ÜST BAR: araçlar | bağlamsal eylemler | zoom & dışa aktarma */}
      <div className="geo-bar">
        <div className="geo-tools">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" className="geo-tool" data-on={s.tool === t.id ? 1 : 0} title={t.label} aria-label={t.label}
              onClick={() => { s.setTool(t.id as typeof s.tool); api.redraw(); }}>{t.icon}</button>
          ))}
        </div>
        <span className="geo-sep" />
        <select className="geo-input" value={api.page.id} onChange={(e) => { api.openPage(e.target.value); api.redraw(); }} title="Sayfa seç" style={{ maxWidth: 110 }} aria-label="Sayfa seç">
          {s.doc.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span className="geo-sep" />

        {hasSel ? (
          <>
            <span className="geo-optnote">{s.selWalls.size ? `${Math.round(s.selWalls.size / 4) || 1} şekil` : "seçim"} seçili</span>
            <span className="geo-sep" />
            <button type="button" className="geo-btn" onClick={() => { api.bumpSelWallSW(-0.5); api.redraw(); }} title="Çizgiyi incelt">− kalın</button>
            <button type="button" className="geo-btn" onClick={() => { api.bumpSelWallSW(0.5); api.redraw(); }} title="Çizgiyi kalınlaştır">+ kalın</button>
            <button type="button" className="geo-btn" onClick={() => { api.deleteSel(); api.redraw(); }}>Sil</button>
            <span className="geo-sep" />
            <button type="button" className="geo-btn" data-on={s.boolOp === "union" ? 1 : 0} onClick={() => s.setBoolOp("union")}>Birleştir</button>
            <button type="button" className="geo-btn" data-on={s.boolOp === "minus" ? 1 : 0} onClick={() => s.setBoolOp("minus")}>Çıkar</button>
            <button type="button" className="geo-btn" data-on={s.boolOp === "xor" ? 1 : 0} onClick={() => s.setBoolOp("xor")}>Kesiştir</button>
            <button type="button" className="geo-btn" onClick={() => { if (api.boolSel(s.boolOp)) api.redraw(); }}>Uygula</button>
          </>
        ) : (
          <span className="geo-optnote">
            {s.tool === "draw" ? "Sürükle = çizgi · duvardan tut = bük"
              : s.tool === "rect" ? "Sürükle = dikdörtgen"
              : s.tool === "circle" ? "Merkeze bas, sürükle = yarıçap"
              : s.tool === "eraser" ? "Tık = sil"
              : s.tool === "select" ? "Şekle tıkla = seç · boş sürükle = kutu seçimi"
              : "Tuvali sürükle"}
          </span>
        )}

        <span className="flex-1" />

        <button type="button" className="geo-btn" onClick={() => api.undo()} disabled={!api.refs.pastRef.current.length} title="Geri al"><Undo2 size={15} /></button>
        <button type="button" className="geo-btn" onClick={() => api.redo()} disabled={!api.refs.futureRef.current.length} title="İleri al"><Redo2 size={15} /></button>
        <button type="button" className="geo-btn" onClick={() => { api.clearPage(); api.redraw(); }} title="Sayfayı temizle"><Trash2 size={15} /></button>
        <span className="geo-sep" />
        <button type="button" className="geo-btn" onClick={() => exportSVG(api.page, s.doc.sw, s.doc.color)}>SVG</button>
        <button type="button" className="geo-btn" onClick={() => exportPNG(api.page, s.doc.sw, s.doc.color)}>PNG</button>
        <span className="geo-sep" />
        <button type="button" className="geo-btn" onClick={() => api.stepZoom(-1)} disabled={s.doc.zoom <= api.zoomMin} title="Uzaklaş" aria-label="Uzaklaş">−</button>
        <select className="geo-input" value={s.doc.zoom} onChange={(e) => api.zoomTo(Number(e.target.value))} title="Zoom (100% = gerçek boyut)">
          {ZOOMS.map((z) => <option key={z} value={z}>{z}%</option>)}
        </select>
        <button type="button" className="geo-btn" onClick={() => api.stepZoom(1)} disabled={s.doc.zoom >= api.zoomMax} title="Yakınlaş" aria-label="Yakınlaş">+</button>
        <button type="button" className="geo-btn" onClick={() => { api.zoomFit(); api.redraw(); }} title="Tam sayfa (sayfayı ekrana sığdır)" aria-label="Tam sayfa">⤢</button>
        <button type="button" className="geo-btn" data-on={help ? 1 : 0} onClick={() => { setHelp(!help); setGear(false); }} title="Yardım / kısayollar" aria-label="Yardım">?</button>
        <button type="button" className="geo-btn" data-on={gear ? 1 : 0} onClick={() => { setGear(!gear); setHelp(false); }} title="Ayarlar" aria-label="Ayarlar"><Settings2 size={15} /></button>
        <button type="button" className="geo-btn" data-on={s.preview ? 1 : 0} onClick={() => s.setPreview(!s.preview)} title={s.preview ? "Dolu görünüm → wireframe" : "Wireframe → dolu görünüm"}>{s.preview ? <Sun size={15} /> : <Moon size={15} />}</button>
      </div>

      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
      {/* TUVAL */}
      <div ref={api.refs.stageRef} style={{ flex: 1, position: "relative", minWidth: 0, overflow: "hidden" }} onWheel={ix.onWheel as unknown as (e: React.WheelEvent) => void}>
        {toast && (
          <div key={toast.id} className="geo-toast" aria-live="polite">
            <b>{toast.title}</b><span>{toast.hint}</span>
          </div>
        )}
        <canvas ref={api.refs.canvasRef} style={{ display: "block", width: "100%", height: "100%", touchAction: "none", cursor: s.cursorStyle }}
          onPointerDown={(e) => { setGear(false); setHelp(false); ix.onDown(e as unknown as React.PointerEvent); }} onPointerMove={ix.onMove as unknown as (e: React.PointerEvent) => void}
          onPointerUp={ix.onUp} onPointerCancel={ix.onUp} onDoubleClick={ix.onDblClick as unknown as (e: React.MouseEvent) => void}
          onContextMenu={openMenu} />
      </div>


      </div>

      {help && (
        <div className="geo-help" onPointerDown={(e) => e.stopPropagation()}>
          <div className="geo-h">Hızlı rehber</div>
          <div className="geo-help-row"><b>Seç</b> şeklin içine tıkla → seç · tekrar tıkla → bırak</div>
          <div className="geo-help-row"><b>Kalem</b> sürükle → tek çizgi · duvar üstünde bas-drag → bük</div>
          <div className="geo-help-row"><b>Dikdörtgen</b> sürükle → kutu · <b>Yuvarlak</b> merkez + sürükle → daire</div>
          <div className="geo-help-row"><b>Silgi</b> çizgiye tıkla → sil · <b>Sayfa</b> sürükle → yeni sayfa</div>
          <div className="geo-help-row"><b>Geri</b> üst bar ← / Ctrl+Z · <b>Sil</b> seçiliyken Delete</div>
          <div className="geo-help-row"><b>Zoom</b> + / − · Ctrl+tekerlek · ⤢ tam sayfa · ⚙ ayarlar (grid, snap)</div>
        </div>
      )}
      {/* AYARLAR POPOVER */}
      {gear && (
        <div className="geo-gear" onPointerDown={(e) => e.stopPropagation()}>
          <div className="geo-h">Grid</div>
          <div className="geo-row">
            <button type="button" className="geo-btn" data-on={s.showGrid && s.doc.grid.on ? 1 : 0} onClick={() => { const v = !(s.showGrid && s.doc.grid.on); s.setShowGrid(v); api.setGrid({ on: v }); }}>Grid</button>
            <button type="button" className="geo-btn" data-on={s.doc.grid.snap ? 1 : 0} onClick={() => api.setGrid({ snap: !s.doc.grid.snap })}>Yapıştır</button>
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Hücre</span>
            <select className="geo-input" value={[8, 16, 32, 64, 128, 256].includes(s.doc.grid.cellW) ? s.doc.grid.cellW : "ozel"} onChange={(e) => { const v = Number(e.target.value); if (v) api.setGrid({ cellW: v, cellH: v }); }}>
              {[8, 16, 32, 64, 128, 256].map((v) => <option key={v} value={v}>{v} px</option>)}
              {![8, 16, 32, 64, 128, 256].includes(s.doc.grid.cellW) && <option value="ozel">Özel</option>}
            </select>
            <input className="geo-input" style={{ width: 54 }} type="number" min={1} step={1} value={s.doc.grid.cellW} onChange={(e) => api.setGrid({ cellW: Math.max(1, Number(e.target.value) || 1), cellH: Math.max(1, Number(e.target.value) || 1) })} title="Özel hücre (px)" />
          </div>
          <div className="geo-h mt-2">Çizgi</div>
          <div className="geo-row">
            <span className="geo-lbl">Kalınlık</span>
            <input className="geo-input" style={{ width: 54 }} type="number" min={0.5} max={80} step={0.5} value={s.wallSW > 0 ? s.wallSW : s.doc.sw} onChange={(e) => { const v = Math.max(0.5, Number(e.target.value) || 2); s.setWallSW(v === s.doc.sw ? 0 : v); s.setDoc((d) => ({ ...d, sw: v })); }} />
            <button type="button" className="geo-btn" data-on={s.autoFix ? 1 : 0} onClick={() => s.setAutoFix(!s.autoFix)} title="15° açı kilidi">Açı kilidi</button>
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Açı adımı</span>
            <select className="geo-input" value={s.doc.grid.angle ?? 45} onChange={(e) => api.setGrid({ angle: Number(e.target.value) })}>
              <option value={0}>Serbest</option>
              {[45, 30, 15, 10, 5].map((v) => <option key={v} value={v}>{v}°</option>)}
            </select>
          </div>
          <div className="geo-h mt-2">Sayfa</div>
          <div className="geo-row">
            <select className="geo-input flex-1" value={api.page.bg} onChange={(e) => api.patchPage(api.page.id, { bg: e.target.value as "black" | "white" })}>
              <option value="black">Siyah zemin</option><option value="white">Beyaz zemin</option>
            </select>
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Boyut</span>
            <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(api.page.w)} onChange={(e) => api.patchPage(api.page.id, { w: Math.max(1, Number(e.target.value) || 1) })} title="Genişlik" />
            <span className="geo-lbl">×</span>
            <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(api.page.h)} onChange={(e) => api.patchPage(api.page.id, { h: Math.max(1, Number(e.target.value) || 1) })} title="Yükseklik" />
          </div>
        </div>
      )}
      {/* SAĞ TIK MENÜSÜ */}
      {menu && (
        <div className="geo-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
          {menu.onWall && (<>
            <button type="button" className="geo-menu-item" onClick={() => { api.deleteSel(); api.redraw(); setMenu(null); }}>Sil <span>Del</span></button>
            <button type="button" className="geo-menu-item" onClick={() => { api.clearSel(); setMenu(null); }}>Seçimi bırak</button>
          </>)}
          <button type="button" className="geo-menu-item" onClick={() => { api.undo(); api.redraw(); setMenu(null); }}>Geri</button>
          <button type="button" className="geo-menu-item" onClick={() => { api.redo(); api.redraw(); setMenu(null); }}>İleri</button>
          <button type="button" className="geo-menu-item" onClick={() => { api.clearPage(); api.redraw(); setMenu(null); }}>Sayfayı temizle</button>
          <button type="button" className="geo-menu-item" onClick={() => { api.removePage(api.page.id); api.redraw(); setMenu(null); }}>Sayfayı sil</button>
          <button type="button" className="geo-menu-item" onClick={() => { api.duplicatePage(api.page.id); api.redraw(); setMenu(null); }}>Sayfayı kopyala</button>
          <div className="geo-menu-sep" />
          <button type="button" className="geo-menu-item" onClick={() => { api.stepZoom(1); api.redraw(); setMenu(null); }}>Yakınlaş</button>
          <button type="button" className="geo-menu-item" onClick={() => { api.stepZoom(-1); api.redraw(); setMenu(null); }}>Uzaklaş</button>
          <button type="button" className="geo-menu-item" onClick={() => { api.zoomFit(); api.redraw(); setMenu(null); }}>Tam sayfa</button>
        </div>
      )}
      {/* DURUM */}
      <div className="geo-status">
        <span>X <b>{s.cursor.x}</b> Y <b>{s.cursor.y}</b></span>
        <span key={s.statusFlash} className="geo-status-msg">{s.status}</span>
        <span style={{ flex: 1 }} />
        <span>{api.page.name} · {Math.round(api.page.w)}×{Math.round(api.page.h)}</span>
        <span>{s.doc.zoom}%</span>
      </div>
    </div>
  );
}
export default CadEditor;
