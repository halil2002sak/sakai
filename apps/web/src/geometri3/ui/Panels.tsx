// geometri3/ui/Panels.tsx - sağ panel sekmeleri: Renk · Katmanlar · Ayarlar
import type { CadApi } from "../useCad";

type P = { api: CadApi };
const PALETTE = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#f1efe8", "#2b2f3a"];

// Katmanlar: her nesne bir satır (Gör/Giz, Kilit, sil, isim)
export function LayersPanel({ api }: P) {
  const pg = api.page; const layers = pg.layers ?? [];
  return (<>
    {!layers.length && <div className="geo-note-sm">Bu sayfada henüz nesne yok — bir şey çizince katmanı burada çıkar.</div>}
    <div className="geo-list">
      {layers.map((l) => {
        const act = pg.activeLayer === l.id;
        return (
          <div key={l.id} className="geo-row" style={{ gap: 4 }}>
            <button type="button" className="geo-btn" data-on={act ? 1 : 0} onClick={() => api.setActiveLayer(l.id)} title="Aktif katman">{act ? "●" : "○"}</button>
            <input className="geo-input" style={{ minWidth: 0, flex: 1 }} value={l.name} onChange={(e) => api.patchLayer(l.id, { name: e.target.value })} />
            <button type="button" className="geo-btn" data-on={l.visible ? 1 : 0} onClick={() => api.patchLayer(l.id, { visible: !l.visible })} title="Göster / gizle">{l.visible ? "👁" : "–"}</button>
            <button type="button" className="geo-btn" data-on={l.locked ? 1 : 0} onClick={() => api.patchLayer(l.id, { locked: !l.locked })} title="Kilitle">{l.locked ? "🔒" : "🔓"}</button>
            <button type="button" className="geo-btn" onClick={() => api.removeLayer(l.id)} title="Katmanı sil">×</button>
          </div>
        );
      })}
    </div>
  </>);
}

// Ayarlar: sayfa + yapıştırma + kalınlık
export function SettingsPanel({ api }: P) {
  const s = api.state;
  return (<>
    <div className="geo-h">Sayfa</div>
    <div className="geo-row">
      <select className="geo-input flex-1" value={api.page.id} onChange={(e) => api.openPage(e.target.value)}>
        {s.doc.pages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <button type="button" className="geo-btn" onClick={() => api.addPage()} title="Yeni sayfa">+</button>
      <button type="button" className="geo-btn" onClick={() => api.removePage(api.page.id)} title="Sayfayı sil">×</button>
    </div>
    <div className="geo-row">
      <select className="geo-input flex-1" value={api.page.bg} onChange={(e) => api.patchPage(api.page.id, { bg: e.target.value as "black" | "white" })}>
        <option value="black">Siyah zemin</option><option value="white">Beyaz zemin</option>
      </select>
      <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(api.page.w)} onChange={(e) => api.patchPage(api.page.id, { w: Math.max(1, Number(e.target.value) || 1) })} title="Genişlik" />
      <span className="geo-lbl">×</span>
      <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(api.page.h)} onChange={(e) => api.patchPage(api.page.id, { h: Math.max(1, Number(e.target.value) || 1) })} title="Yükseklik" />
    </div>
    <div className="geo-h mt-2">Çizgi</div>
    <div className="geo-row">
      <span className="geo-lbl">Kalınlık</span>
      <input className="geo-input" style={{ width: 54 }} type="number" min={0.5} max={80} step={0.5} value={s.wallSW > 0 ? s.wallSW : s.doc.sw}
        onChange={(e) => { const v = Math.max(0.5, Number(e.target.value) || 2); s.setWallSW(v === s.doc.sw ? 0 : v); s.setDoc((d) => ({ ...d, sw: v })); }} title="Yeni çizginin kalınlığı (px)" />
      <button type="button" className="geo-btn" data-on={s.doc.grid.snap ? 1 : 0} onClick={() => api.setGrid({ snap: !s.doc.grid.snap })}>Yapıştır</button>
    </div>
    <div className="geo-h mt-2">Hizalama</div>
    <div className="geo-row">
      <button type="button" className="geo-btn" data-on={s.doc.grid.guides ? 1 : 0} onClick={() => api.setGrid({ guides: !s.doc.grid.guides })}>Kılavuzlar</button>
      <button type="button" className="geo-btn" data-on={s.autoFix ? 1 : 0} onClick={() => s.setAutoFix(!s.autoFix)}>Otomatik düzelt</button>
    </div>
    <div className="geo-row">
      <span className="geo-lbl">Hassas</span>
      <select className="geo-input" value={s.doc.grid.fine ?? 0} onChange={(e) => api.setGrid({ fine: Number(e.target.value) })}>
        <option value={0}>Görünen</option>
        {[1, 2, 4, 8, 16].map((v) => <option key={v} value={v}>{v} px</option>)}
      </select>
      <span className="geo-lbl">Açı</span>
      <select className="geo-input" value={s.doc.grid.angle ?? 45} onChange={(e) => api.setGrid({ angle: Number(e.target.value) })}>
        <option value={0}>Serbest</option>
        {[45, 30, 15, 10, 5].map((v) => <option key={v} value={v}>{v}°</option>)}
      </select>
    </div>
  </>);
}

// Sayfalar: sayfa listesi + ekle/sil
export function PagesPanel({ api }: P) {
  const s = api.state;
  return (<>
    <div className="geo-list">
      {s.doc.pages.map((p, i) => {
        const act = p.id === api.page.id;
        return (
          <div key={p.id} className="geo-row" style={{ gap: 4 }}>
            <button type="button" className="geo-btn" data-on={act ? 1 : 0} onClick={() => { api.openPage(p.id); api.redraw(); }}>{act ? "●" : "○"}</button>
            <input className="geo-input" style={{ minWidth: 0, flex: 1 }} value={p.name} onChange={(e) => api.patchPage(p.id, { name: e.target.value })} />
            <button type="button" className="geo-btn" onClick={() => { api.removePage(p.id); api.redraw(); }} title="Sayfayı sil">×</button>
            <span className="geo-lbl">{i + 1}</span>
          </div>
        );
      })}
    </div>
    <div className="geo-row">
      <button type="button" className="geo-btn flex-1" onClick={() => { api.addPage(); api.redraw(); }}>+ Sayfa</button>
    </div>
  </>);
}
