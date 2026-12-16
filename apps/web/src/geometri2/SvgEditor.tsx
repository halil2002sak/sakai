// geometri2/SvgEditor.tsx - SVG Editör: Inkscape düzeni (sol araç şeridi, üst seçenek çubuğu, tuval, sağ panel)
import { useEffect, useMemo, useState } from "react";
import { useSvgEditor } from "./useSvgEditor";
import { bindKeys, makeInteractions } from "./interact";
import { Bar } from "./ui/Bar";
import { Panel } from "./ui/Panel";
import { ToolsRail } from "./ui/ToolsRail";
import { exportPNG, exportSVG } from "./export";

export function SvgEditor(_props: { t?: (k: string) => string }) {
  const api = useSvgEditor();
  const ix = useMemo(() => makeInteractions(api), [api]);
  const [penOpen, setPenOpen] = useState(true);
  useEffect(() => bindKeys(api));

  const cur = api.state.cursor;
  return (
    <div className="geo-edit">
      <Bar api={api} onExportSVG={() => exportSVG(api.page)} onExportPNG={() => exportPNG(api.page)} />
      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <ToolsRail api={api} />
        <div ref={api.refs.stageRef} style={{ flex: 1, position: "relative", minWidth: 0, overflow: "hidden" }} onWheel={ix.onWheel}>
          <canvas ref={api.refs.canvasRef}
            style={{ display: "block", width: "100%", height: "100%", touchAction: "none", cursor: api.state.cursorStyle }}
            onPointerDown={ix.onDown} onPointerMove={ix.onMove} onPointerUp={ix.onUp} onPointerCancel={ix.onUp} onDoubleClick={ix.onDblClick} />
          <div className="geo-hint">
            {api.state.preview ? "Önizleme: gerçek görünüm · Kaydır = pan · Ctrl+tekerlek = zoom"
              : api.state.tool === "pen" ? (api.state.penMode === "free" ? "Kalem · Serbest: tıkla tıkla nokta · ilk noktaya tıkla = kapat" : "Kalem: sürükle = şekil oluştur")
              : api.state.tool === "node" ? "Düğüm: nokta = taşı · duvar ortası = duvarı taşı · iç = şekli taşı"
              : api.state.tool === "round" ? "Yuvarlat: noktalara tıkla (Shift çoklu) → Yarıçap + Yuvarlat"
              : api.state.tool === "erase" ? "Silgi: noktaya tıkla = nokta sil · kenar ortasına tıkla = duvar sil"
              : "Seç: tıkla & taşı · köşe = taşı · kenar ortası = bük"}
          </div>
          <div className="geo-mini"><canvas ref={api.refs.miniRef} width={150} height={90} /></div>
          {penOpen && (
            <div className="geo-preview" title="Önizleme (temiz)">
              <div className="geo-preview-bar"><span>Önizleme</span><button type="button" onClick={() => setPenOpen(false)} title="Kapat">×</button></div>
              <canvas ref={api.refs.previewRef} width={240} height={135} />
            </div>
          )}
        </div>
        <aside className="geo-panel">
          <Panel api={api} />
        </aside>
      </div>
      <div className="geo-status">
        <span>X <b>{cur.x}</b> Y <b>{cur.y}</b></span>
        <span>{api.state.status || hoverText(api)}</span>
        <span style={{ flex: 1 }} />
        <span>Sayfa <b>{api.page.name}</b> ({Math.round(api.page.w)}×{Math.round(api.page.h)})</span>
        <span>Zoom <b>{api.state.doc.zoom}%</b></span>
        <span>Grid <b>{api.state.doc.grid.cellW}×{api.state.doc.grid.cellH}px</b></span>
        <span>{api.page.shapes.length} şekil</span>
      </div>
    </div>
  );
}
function hoverText(api: ReturnType<typeof useSvgEditor>): string {
  const h = api.state.hover;
  if (!h) return "";
  const s = api.page.shapes.find((x) => x.id === h.id);
  if (!s) return "";
  const nm = s.kind === "circle" ? "Daire" : s.kind === "rect" ? "Dikdörtgen" : s.kind === "line" ? "Çizgi" : "Çokgen";
  if (h.kind === "vertex") return `${nm} · nokta ${((h.idx ?? 0) + 1)} — tıkla/sürükle: taşı`;
  if (h.kind === "edge") return `${nm} · duvar ${((h.idx ?? 0) + 1)} — sürükle: duvarı taşı`;
  if (h.kind === "handle") return `Tutamaç — sürükle: boyutlandır`;
  return `${nm} — sürükle: taşı`;
}

export default SvgEditor;
