// geometri2/ui/Bar.tsx - üst seçenek çubuğu (aktif araca göre değişir, Inkscape mantığı)
import { useState } from "react";
import type { SvgApi } from "../useSvgEditor";
import { ZOOMS } from "../model";

function Btn({ on, onClick, children, title, disabled }: { on?: boolean; onClick?: () => void; children: React.ReactNode; title?: string; disabled?: boolean }) {
  return <button type="button" className="geo-btn" data-on={on ? 1 : 0} onClick={onClick} title={title} disabled={disabled}>{children}</button>;
}
const Sep = () => <span className="geo-sep" />;

export function Bar({ api, onExportSVG, onExportPNG }: { api: SvgApi; onExportSVG: () => void; onExportPNG: () => void }) {
  const s = api.state;
  const selN = s.selection.size;
  const [rad, setRad] = useState(16);
  const selPoly = api.page.shapes.find((x) => s.selection.has(x.id) && (x.kind === "poly" || x.kind === "line"));
  const hasDraft = Boolean(api.refs.pendingRef.current || api.refs.freeRef.current);

  const confirmDraft = () => {
    if (api.refs.pendingRef.current) { api.commit(api.refs.draftRef.current, api.snapshot()); api.refs.pendingRef.current = null; api.refs.draftRef.current = null; api.redraw(); return; }
    if (api.refs.freeRef.current) api.finishFree?.();
  };
  const cancelDraft = () => { api.refs.pendingRef.current = null; api.refs.draftRef.current = null; api.refs.freeRef.current = null; api.redraw(); };

  const toolName = s.preview ? "Önizleme" : ({ select: "Seç", pen: "Kalem", node: "Düğüm", round: "Yuvarlat", erase: "Silgi", hand: "Kaydır" }[s.tool as string] ?? "Seç");

  return (
    <div className="geo-bar">
      <span className="geo-toolname">{toolName}</span>
      <Sep />

      {/* Bağlamsal seçenekler: aktif araca göre */}
      {s.tool === "pen" && (
        <>
          {(["free", "triangle", "rect", "circle", "line"] as const).map((m) => (
            <Btn key={m} on={s.penMode === m} title={m === "free" ? "Serbest: tıkla tıkla nokta, ilk noktaya tıkla kapat" : m === "triangle" ? "Üçgen: sürükle" : m === "rect" ? "Dikdörtgen: sürükle (Shift kare)" : m === "circle" ? "Daire: merkezden sürükle (Shift kare)" : "Çizgi: sürükle"}
              onClick={() => { s.setPenMode(m); api.refs.pendingRef.current = null; api.refs.draftRef.current = null; api.refs.freeRef.current = null; api.redraw(); }}>
              {m === "free" ? "Serbest" : m === "triangle" ? "Üçgen" : m === "rect" ? "Kare" : m === "circle" ? "Daire" : "Çizgi"}
            </Btn>
          ))}
          <Sep />
          {hasDraft && s.penMode === "free" && (
            <>
              <Btn on onClick={confirmDraft} title="Çizimi tamamla">Onayla</Btn>
              <Btn onClick={cancelDraft} title="İptal">İptal</Btn>
              <Sep />
            </>
          )}
          <span className="geo-optnote">
            {s.penMode === "free" ? "Tıkla tıkla nokta · ilk noktaya tıkla = kapat" : "Sürükle = şekil oluştur"}
          </span>
          <Sep />
        </>
      )}

      {s.tool === "round" && selPoly && (
        <>
          <span className="geo-lbl">Yarıçap</span>
          <input className="geo-input" style={{ width: 56 }} type="number" min={0} max={9999} value={rad} onChange={(e) => setRad(Math.max(0, Number(e.target.value) || 0))} title="Yuvarlatma yarıçapı (px)" />
          <Btn on onClick={() => api.roundVerts(rad)} title="Seçili noktaları yuvarlat (önce noktalara tıkla)">Yuvarlat</Btn>
          <Btn onClick={() => { s.setVertSel({}); api.clearKinks(); }} title="Tüm köşeleri köşeli hale getir">Düzleştir</Btn>
          <Sep />
          <span className="geo-optnote">Noktalara tıkla (Shift çoklu) → Yuvarlat</span>
          <Sep />
        </>
      )}

      {s.tool === "erase" && (
        <>
          <span className="geo-optnote">Noktaya tıkla = nokta sil · kenar ortasına tıkla = duvar sil</span>
          <Sep />
        </>
      )}

      {s.tool === "select" && selN > 0 && (
        <>
          <Btn onClick={() => api.duplicateSelected()} title="Seçili şekli kopyala (Ctrl+D)">Kopyala</Btn>
          <Btn onClick={() => api.deleteSelected()} title="Seçili şekli sil (Delete)">Sil</Btn>

          {selN >= 2 && (
            <>
              <Sep />
              <Btn onClick={() => api.runBool("union")} title="Birleştir">Birleştir</Btn>
              <Btn onClick={() => api.runBool("difference")} title="Çıkar">Çıkar</Btn>
              <Btn onClick={() => api.runBool("intersection")} title="Kes">Kes</Btn>
            </>
          )}
          <Sep />
        </>
      )}

      <Btn on={s.showGrid} onClick={() => s.setShowGrid(!s.showGrid)} title="Grid göster/gizle (tasarıma girmez)">Grid</Btn>
      <Btn on={s.doc.grid.snap} onClick={() => api.setGrid({ snap: !s.doc.grid.snap })} title="Grid'e yapış (hücre)">Yapış</Btn>
      <Sep />
      <Btn onClick={() => api.undo()} disabled={!api.refs.pastRef.current.length} title="Geri al (Ctrl+Z)">Geri</Btn>
      <Btn onClick={() => api.redo()} disabled={!api.refs.futureRef.current.length} title="İleri al (Ctrl+Y)">İleri</Btn>
      <span className="flex-1" />
      <Btn onClick={onExportSVG} title="SVG indir">SVG</Btn>
      <Btn onClick={onExportPNG} title="PNG indir">PNG</Btn>
      <Sep />
      <Btn onClick={() => api.stepZoom(-1)} title="Uzaklaş">−</Btn>
      <select className="geo-input" value={s.doc.zoom} onChange={(e) => api.zoomTo(Number(e.target.value))} title="Zoom (100% = tam sayfa)">
        {ZOOMS.map((z) => <option key={z} value={z}>{z}%</option>)}
      </select>
      <Btn onClick={() => api.stepZoom(1)} title="Yakınlaş">+</Btn>
    </div>
  );
}
