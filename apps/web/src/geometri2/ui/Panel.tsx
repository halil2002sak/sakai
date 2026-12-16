// geometri2/ui/Panel.tsx - sag panel: sekmeli (Sayfa / Katman / Stil)
import { useState } from "react";
import type { SvgApi } from "../useSvgEditor";
import { shapeLabel, sBBox } from "../model";

const PALET = ["#f1efe8", "#ff6b6b", "#ffb86b", "#ffe66d", "#7bd389", "#6bcbff", "#a78bfa", "#ff8fd1", "#8a8f98", "#1b1d22"];
type Sekme = "sayfa" | "katman" | "stil";

export function Panel({ api }: { api: SvgApi }) {
  const s = api.state;
  const page = api.page;
  const [sek, setSek] = useState<Sekme>("sayfa");
  const sel = page.shapes.filter((x) => s.selection.has(x.id));
  const selOne = sel.length === 1 ? sel[0]! : null;

  return (
    <>
      <div className="flex gap-1 mb-2">
        {(["sayfa", "katman", "stil"] as const).map((k) => (
          <button key={k} type="button" className="geo-btn flex-1" data-on={sek === k ? 1 : 0} onClick={() => setSek(k)}>
            {k === "sayfa" ? "Sayfa" : k === "katman" ? "Katman" : "Stil"}
          </button>
        ))}
      </div>

      {sek === "sayfa" && (
        <>
          <div className="geo-row">
            <select className="geo-input flex-1" value={page.id} onChange={(e) => api.openPage(e.target.value)}>
              {s.doc.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <button type="button" className="geo-btn" onClick={() => api.addPage()} title="Yeni sayfa">+</button>
          </div>
          <div className="geo-row">
            <input className="geo-input" style={{ width: 70 }} value={page.name} onChange={(e) => api.patchPage(page.id, { name: e.target.value })} />
            <select className="geo-input" value={page.bg} onChange={(e) => api.patchPage(page.id, { bg: e.target.value as "black" | "white" })}>
              <option value="black">Siyah</option><option value="white">Beyaz</option>
            </select>
          </div>
          <div className="geo-row">
            <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(page.w)} onChange={(e) => api.patchPage(page.id, { w: Math.max(1, Number(e.target.value) || 1) })} />
            <span className="geo-lbl">×</span>
            <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(page.h)} onChange={(e) => api.patchPage(page.id, { h: Math.max(1, Number(e.target.value) || 1) })} />
          </div>
          <div className="geo-row">
            <button type="button" className="geo-btn flex-1" onClick={() => api.removePage(page.id)}>Sayfayı sil</button>
            <input className="geo-input" style={{ width: 44 }} type="number" min={1} value={s.doc.grid.cellW} onChange={(e) => api.setGrid({ cellW: Math.max(1, Number(e.target.value) || 1) })} title="Grid hücre px" />
            <span className="geo-lbl">px grid</span>
          </div>
          <div className="geo-row">
            <button type="button" className="geo-btn flex-1" data-on={s.doc.grid.on ? 1 : 0} onClick={() => api.setGrid({ on: !s.doc.grid.on })}>Grid</button>
            <button type="button" className="geo-btn flex-1" data-on={s.doc.grid.snap ? 1 : 0} onClick={() => api.setGrid({ snap: !s.doc.grid.snap })}>Yapıştır</button>
          </div>
        </>
      )}

      {sek === "katman" && (
        <>
          <div className="geo-row">
            <button type="button" className="geo-btn flex-1" onClick={() => api.addLayer()}>+ Katman</button>
          </div>
          {page.layers.map((l) => (
            <div key={l.id} className="geo-listitem" data-sel={0}>
              <button type="button" className="geo-btn" title="Göster/gizle" onClick={() => api.patchLayer(l.id, { hidden: !l.hidden })}>{l.hidden ? "○" : "●"}</button>
              <button type="button" className="geo-btn" title="Kilitle" onClick={() => api.patchLayer(l.id, { locked: !l.locked })}>{l.locked ? "L" : ""}</button>
              <span className="geo-grow" title="Çift tıkla: adı değiştir" onDoubleClick={() => { const nm = prompt("Katman adı", l.name); if (nm) api.patchLayer(l.id, { name: nm }); }}>{l.name}</span>
              <button type="button" className="geo-btn" onClick={() => api.moveLayer(l.id, -1)}>↑</button>
              <button type="button" className="geo-btn" onClick={() => api.moveLayer(l.id, 1)}>↓</button>
              {page.layers.length > 1 && <button type="button" className="geo-btn" onClick={() => api.removeLayer(l.id)}>×</button>}
            </div>
          ))}
        </>
      )}

      {sek === "stil" && (
        <>
          {sel.length === 0 && <div className="geo-lbl-faint">Bir şekil seç.</div>}
          {sel.length > 0 && (
            <>
              <div className="geo-lbl mb-1">{sel.length === 1 ? shapeLabel(selOne!) : `${sel.length} şekil`}</div>
              <div className="geo-row">
                <span className="geo-lbl">Dolgu</span>
                <input className="geo-color" type="color" value={s.style.fill ?? "#f1efe8"} onChange={(e) => api.applyStyle({ fill: e.target.value })} />
                <button type="button" className="geo-btn" data-on={s.style.fill === null ? 1 : 0} onClick={() => api.applyStyle({ fill: null })}>Yok</button>
              </div>
              <div className="geo-row">
                <span className="geo-lbl">Çizgi</span>
                <input className="geo-color" type="color" value={s.style.stroke ?? "#f1efe8"} onChange={(e) => api.applyStyle({ stroke: e.target.value })} />
                <button type="button" className="geo-btn" data-on={s.style.stroke === null ? 1 : 0} onClick={() => api.applyStyle({ stroke: null })}>Yok</button>
              </div>
              <div className="geo-row">
                <span className="geo-lbl">Kalınlık</span>
                <input className="geo-input" style={{ width: 50 }} type="number" min={0} step={0.25} value={s.style.sw} onChange={(e) => api.applyStyle({ sw: Math.max(0, Number(e.target.value) || 0) })} title="Çizgi kalınlığı (0 = çizgi yok)" />
                <span className="geo-lbl">Opak %</span>
                <input className="geo-input" style={{ width: 50 }} type="number" min={5} max={100} step={5} value={Math.round(s.style.opacity * 100)} onChange={(e) => api.applyStyle({ opacity: Math.max(5, Math.min(100, Math.round((Number(e.target.value) || 100) / 5) * 5)) / 100 })} />
              </div>
              <div className="geo-row">
                <button type="button" className="geo-btn flex-1" data-on={s.style.look === "dolu" ? 1 : 0} onClick={() => api.applyStyle({ look: "dolu" })}>Dolu</button>
                <button type="button" className="geo-btn flex-1" data-on={s.style.look === "cizgi" ? 1 : 0} onClick={() => api.applyStyle({ look: "cizgi" })}>Sadece Çizgi</button>
              </div>
              <div className="flex flex-wrap gap-1 mb-2">
                {PALET.map((c) => <button key={c} type="button" className="geo-swatch" style={{ background: c }} onClick={() => api.applyStyle({ fill: c })} title={c} />)}
              </div>
              <div className="geo-row">
                <select className="geo-input flex-1" value={selOne?.layer ?? page.layers[0]?.id} onChange={(e) => api.assignLayer(e.target.value)} title="Katman">
                  {page.layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <button type="button" className="geo-btn" onClick={() => api.smoothSelected()} title="Köşeleri yumuşat (rect/daire → yumuşak poly)">Yumuşat</button>
                <button type="button" className="geo-btn" onClick={() => api.duplicateSelected()} title="Kopyala (Ctrl+D)">Kopya</button>
                <button type="button" className="geo-btn" onClick={() => api.deleteSelected()} title="Sil (Delete)">Sil</button>
              </div>
              {selOne && <div className="geo-note-sm">{(() => { const b = sBBox(selOne); return `X ${Math.round(b.x)} · Y ${Math.round(b.y)} · ${Math.round(b.w)}×${Math.round(b.h)}`; })()}</div>}
            </>
          )}
        </>
      )}
    </>
  );
}
