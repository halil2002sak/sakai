// geometri4/ui/SidePanel.tsx - sağdan açılan panel: Ayarlar · Yardım
import type { Doc, Page } from "../core/model";
import type { Tool } from "./Chrome";

type Props = {
  tab: "settings" | "help" | null;
  setTab: (t: "settings" | "help" | null) => void;
  doc: Doc; setDoc: (f: (d: Doc) => Doc) => void;
  page: Page;
  tool?: Tool;
  onYeniSayfa?: () => void;
  onKopyaSayfa?: () => void;
  onSilSayfa?: () => void;
};

export function SidePanel({ tab, setTab, doc, setDoc, page, tool, onYeniSayfa, onKopyaSayfa, onSilSayfa }: Props) {
  if (!tab) return null;
  const s = doc;
  const setGrid = (patch: Partial<Doc["grid"]>) => setDoc((d) => ({ ...d, grid: { ...d.grid, ...patch } }));
  const setPage = (patch: Partial<Page>) => setDoc((d) => ({ ...d, pages: d.pages.map((p) => (p.id === page.id ? { ...p, ...patch } : p)) }));

  return (
    <div className="geo-side" onPointerDown={(e) => e.stopPropagation()}>
      <div className="geo-side-head">
        <div className="geo-side-tabs">
          <button type="button" className="geo-tab" data-on={tab === "settings" ? 1 : 0} onClick={() => setTab("settings")}>Ayarlar</button>
          <button type="button" className="geo-tab" data-on={tab === "help" ? 1 : 0} onClick={() => setTab("help")}>Yardım</button>
        </div>
        <button type="button" className="geo-side-x" onClick={() => setTab(null)} title="Kapat" aria-label="Kapat">×</button>
      </div>
      <div className="geo-side-body">
        {tab === "settings" && (<>
          <div className="geo-h">Noktalı kağıt</div>
          <div className="geo-row">
            <button type="button" className="geo-btn" data-on={s.grid.on ? 1 : 0} onClick={() => setGrid({ on: !s.grid.on })}>Noktalar</button>
            <button type="button" className="geo-btn" data-on={s.grid.snap ? 1 : 0} onClick={() => setGrid({ snap: !s.grid.snap })}>Yapıştır</button>
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Aralık</span>
            <select className="geo-input" value={[8, 16, 32, 64, 128, 256].includes(s.grid.cell) ? s.grid.cell : "ozel"} onChange={(e) => { const v = Number(e.target.value); if (v) setGrid({ cell: v }); }}>
              {[8, 16, 32, 64, 128, 256].map((v) => <option key={v} value={v}>{v} px</option>)}
              {![8, 16, 32, 64, 128, 256].includes(s.grid.cell) && <option value="ozel">Özel</option>}
            </select>
            <input className="geo-input" style={{ width: 54 }} type="number" min={1} step={1} value={s.grid.cell} onChange={(e) => setGrid({ cell: Math.max(1, Number(e.target.value) || 1) })} title="Özel aralık (px)" />
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Açı</span>
            <select className="geo-input" value={s.grid.angle} onChange={(e) => setGrid({ angle: Number(e.target.value) })} title="Duvar yön kilidi (0 = serbest)">
              <option value={0}>Serbest</option>
              {[45, 30, 15, 10, 5].map((v) => <option key={v} value={v}>{v}°</option>)}
            </select>
          </div>
          <div className="geo-h mt-2">Çizgi</div>
          <div className="geo-row">
            <span className="geo-lbl">Kalınlık</span>
            <input className="geo-input" style={{ width: 54 }} type="number" min={0.5} max={80} step={0.5} value={s.sw} onChange={(e) => setDoc((d) => ({ ...d, sw: Math.max(0.5, Number(e.target.value) || 2) }))} />
          </div>
          {tool === "page" && (<>
            <div className="geo-h mt-2">Sayfa</div>
            <div className="geo-row">
              <span className="geo-lbl">Ad</span>
              <input className="geo-input flex-1" value={page.name} onChange={(e) => setPage({ name: e.target.value })} aria-label="Sayfa adı" />
            </div>
            <div className="geo-row">
              <span className="geo-lbl">Boyut</span>
              <input className="geo-input" style={{ width: 62 }} type="number" min={60} value={page.w} onChange={(e) => setPage({ w: Math.max(60, Math.round(Number(e.target.value) || page.w)) })} aria-label="Sayfa genişliği" />
              <span className="geo-lbl">×</span>
              <input className="geo-input" style={{ width: 62 }} type="number" min={60} value={page.h} onChange={(e) => setPage({ h: Math.max(60, Math.round(Number(e.target.value) || page.h)) })} aria-label="Sayfa yüksekliği" />
            </div>
            <div className="geo-row">
              <span className="geo-lbl">Zemin</span>
              <select className="geo-input flex-1" value={page.bg} onChange={(e) => setPage({ bg: e.target.value as "black" | "white" })}>
                <option value="black">Siyah</option><option value="white">Beyaz</option>
              </select>
            </div>
            <div className="geo-row">
              <button type="button" className="geo-btn" onClick={onYeniSayfa}>+ Sayfa</button>
              <button type="button" className="geo-btn" onClick={onKopyaSayfa}>Kopyala</button>
              <button type="button" className="geo-btn" onClick={onSilSayfa}>Sil</button>
            </div>
          </>)}
        </>)}
        {tab === "help" && (<>
          <div className="geo-help-row"><b>Seç</b> şeklin içine tıkla = seç · üst üste varsa tekrar tıkla = sıradaki · boş sürükle = kutu seçimi · sürükle = taşı</div>
          <div className="geo-help-row"><b>Kolon</b> tıkla = nokta koy · noktayı sürükle = taşı</div>
          <div className="geo-help-row"><b>Duvar</b> kolon→kolon sürükle (veya tık-tık) = duvar · duvar gövdesine tıkla = T bağlantısı (kolon doğar, duvar bölünür)</div>
          <div className="geo-help-row"><b>Esnet</b> duvarı seç, orta tutamaçtan çek = yay</div>
          <div className="geo-help-row"><b>Silgi</b> duvara tıkla = sil · duvar boyunca sürükle = bölümü cımbızla al</div>
          <div className="geo-help-row"><b>Shape Builder</b> bölgelere tıkla = seç → Birleştir / Çıkar / Kesiştir / Ayır</div>
          <div className="geo-help-row"><b>Sayfa</b> sürükle = yeni sayfa · başlıktaki ad / boyut alanlarıyla düzenle</div>
          <div className="geo-help-row"><b>Geri</b> Ctrl+Z · <b>Sil</b> Delete · <b>Zoom</b> Ctrl+tekerlek · <b>Kaydır</b> tekerlek · ⤢ tam sayfa</div>
        </>)}
      </div>
    </div>
  );
}
