// geometri4/ui/Chrome.tsx - üst bar (araçlar, sayfa seçici, zoom, ayarlar, yardım)
import { useEffect, useState } from "react";
import { PenLine, Eraser, Hand, Circle, Square, MousePointer, Undo2, Redo2, Trash2, Sun, Moon, FilePlus, Settings2 } from "lucide-react";
import type { Doc, Page } from "../core/model";
import { activePage } from "../core/model";
import { ZOOMS } from "../core/model";

export type Tool = "select" | "draw" | "rect" | "circle" | "eraser" | "page" | "pan";
export const TOOLS: { id: Tool; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: "select", label: "Seç", hint: "Şeklin içine tıkla = seç · tekrar tıkla = bırak · boş sürükle = kutu seçimi · boş tık = bırak", icon: <MousePointer size={16} /> },
  { id: "draw", label: "Kalem", hint: "Sürükle = çizgi (bırak = biter) · 15° açı kilidi", icon: <PenLine size={16} /> },
  { id: "rect", label: "Dikdörtgen", hint: "Sürükle = dikdörtgen çiz (grid'e oturur)", icon: <Square size={16} /> },
  { id: "circle", label: "Yuvarlak", hint: "Merkeze bas, sürükle = yarıçap → daire", icon: <Circle size={16} /> },
  { id: "eraser", label: "Silgi", hint: "Çizgiye tıkla = sil", icon: <Eraser size={16} /> },
  { id: "page", label: "Sayfa", hint: "Sürükle = yeni sayfa kutusu (grid'e oturur)", icon: <FilePlus size={16} /> },
  { id: "pan", label: "Kaydır", hint: "Sürükle = tuvali kaydır · sayfaya tıkla = sayfayı seç · etiket sürükle = taşı · kenar = boyut", icon: <Hand size={16} /> },
];

type Props = {
  doc: Doc; setDoc: (f: (d: Doc) => Doc) => void;
  tool: Tool; setTool: (t: Tool) => void;
  canUndo: boolean; canRedo: boolean;
  undo: () => void; redo: () => void;
  onClear: () => void; onExport: (kind: "svg" | "png") => void;
  onZoom: (z: number) => void; onStepZoom: (dir: number) => void; onFit: () => void;
  openPage: (id: string) => void; onDuplicate: () => void; onRemovePage: () => void;
  onToast: (t: { title: string; hint: string }) => void;
  toast: { id: number; title: string; hint: string } | null;
};

export function Bar(p: Props) {
  const [gear, setGear] = useState(false);
  const [help, setHelp] = useState(false);
  const s = p.doc; const page = activePage(s);
  useEffect(() => { const t = TOOLS.find((x) => x.id === p.tool); if (t) p.onToast({ title: t.label, hint: t.hint }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.tool]);

  return (
    <div className="geo-bar">
      <div className="geo-tools">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className="geo-tool" data-on={p.tool === t.id ? 1 : 0} title={`${t.label} — ${t.hint}`} aria-label={t.label}
            onClick={() => { p.setTool(t.id); setGear(false); setHelp(false); }}>{t.icon}</button>
        ))}
      </div>
      <span className="geo-sep" />
      <select className="geo-input" value={page.id} onChange={(e) => p.openPage(e.target.value)} title="Sayfa seç" aria-label="Sayfa seç" style={{ maxWidth: 110 }}>
        {s.pages.map((pg) => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
      </select>
      <span className="geo-optnote">{page.points.length ? `${page.walls.length} duvar · ${page.layers.length} katman` : "boş sayfa"}</span>
      <span className="flex-1" />
      <button type="button" className="geo-btn" onClick={p.undo} disabled={!p.canUndo} title="Geri al (Ctrl+Z)" aria-label="Geri al"><Undo2 size={15} /></button>
      <button type="button" className="geo-btn" onClick={p.redo} disabled={!p.canRedo} title="İleri al (Ctrl+Y)" aria-label="İleri al"><Redo2 size={15} /></button>
      <button type="button" className="geo-btn" onClick={p.onClear} title="Sayfayı temizle" aria-label="Sayfayı temizle"><Trash2 size={15} /></button>
      <span className="geo-sep" />
      <button type="button" className="geo-btn" onClick={() => p.onExport("svg")}>SVG</button>
      <button type="button" className="geo-btn" onClick={() => p.onExport("png")}>PNG</button>
      <span className="geo-sep" />
      <button type="button" className="geo-btn" onClick={() => p.onStepZoom(-1)} title="Uzaklaş" aria-label="Uzaklaş">−</button>
      <select className="geo-input" value={s.zoom} onChange={(e) => p.onZoom(Number(e.target.value))} title="Zoom (100% = gerçek boyut)">
        {ZOOMS.map((z) => <option key={z} value={z}>{z}%</option>)}
        {!ZOOMS.includes(s.zoom) && <option value={s.zoom}>{s.zoom}%</option>}
      </select>
      <button type="button" className="geo-btn" onClick={() => p.onStepZoom(1)} title="Yakınlaş" aria-label="Yakınlaş">+</button>
      <button type="button" className="geo-btn" onClick={p.onFit} title="Tam sayfa (sayfayı ekrana sığdır)" aria-label="Tam sayfa">⤢</button>
      <button type="button" className="geo-btn" data-on={help ? 1 : 0} onClick={() => { setHelp(!help); setGear(false); }} title="Yardım" aria-label="Yardım">?</button>
      <button type="button" className="geo-btn" data-on={gear ? 1 : 0} onClick={() => { setGear(!gear); setHelp(false); }} title="Ayarlar" aria-label="Ayarlar"><Settings2 size={15} /></button>

      {help && (
        <div className="geo-help" onPointerDown={(e) => e.stopPropagation()}>
          <div className="geo-h">Hızlı rehber</div>
          <div className="geo-help-row"><b>Seç</b> şeklin içine tıkla → seç · tekrar tıkla → bırak · boş sürükle → kutu seçimi</div>
          <div className="geo-help-row"><b>Kalem</b> sürükle → tek çizgi (bırakınca biter)</div>
          <div className="geo-help-row"><b>Dikdörtgen</b> sürükle → kutu · <b>Yuvarlak</b> merkez + sürükle → daire</div>
          <div className="geo-help-row"><b>Silgi</b> çizgiye tıkla → sil · <b>Sayfa</b> sürükle → yeni sayfa</div>
          <div className="geo-help-row"><b>Sayfa seç</b> etiketine tıkla · etiket sürükle → taşı · kenar sürükle → boyut</div>
          <div className="geo-help-row"><b>Geri</b> Ctrl+Z · <b>Sil</b> seçiliyken Delete · <b>Zoom</b> Ctrl+tekerlek · ⤢ tam sayfa</div>
        </div>
      )}
      {gear && (
        <div className="geo-gear" onPointerDown={(e) => e.stopPropagation()}>
          <div className="geo-h">Grid</div>
          <div className="geo-row">
            <button type="button" className="geo-btn" data-on={s.grid.on ? 1 : 0} onClick={() => p.setDoc((d) => ({ ...d, grid: { ...d.grid, on: !d.grid.on } }))}>Grid</button>
            <button type="button" className="geo-btn" data-on={s.grid.snap ? 1 : 0} onClick={() => p.setDoc((d) => ({ ...d, grid: { ...d.grid, snap: !d.grid.snap } }))}>Yapıştır</button>
            <button type="button" className="geo-btn" data-on={s.grid.guides ? 1 : 0} onClick={() => p.setDoc((d) => ({ ...d, grid: { ...d.grid, guides: !d.grid.guides } }))}>Kılavuz</button>
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Hücre</span>
            <select className="geo-input" value={[8, 16, 32, 64, 128, 256].includes(s.grid.cell) ? s.grid.cell : "ozel"} onChange={(e) => { const v = Number(e.target.value); if (v) p.setDoc((d) => ({ ...d, grid: { ...d.grid, cell: v } })); }}>
              {[8, 16, 32, 64, 128, 256].map((v) => <option key={v} value={v}>{v} px</option>)}
              {![8, 16, 32, 64, 128, 256].includes(s.grid.cell) && <option value="ozel">Özel</option>}
            </select>
            <input className="geo-input" style={{ width: 54 }} type="number" min={1} step={1} value={s.grid.cell} onChange={(e) => p.setDoc((d) => ({ ...d, grid: { ...d.grid, cell: Math.max(1, Number(e.target.value) || 1) } }))} title="Özel hücre (px)" />
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Açı</span>
            <select className="geo-input" value={s.grid.angle} onChange={(e) => p.setDoc((d) => ({ ...d, grid: { ...d.grid, angle: Number(e.target.value) } }))} title="Kalem yön kilidi (0 = serbest)">
              <option value={0}>Serbest</option>
              {[45, 30, 15, 10, 5].map((v) => <option key={v} value={v}>{v}°</option>)}
            </select>
          </div>
          <div className="geo-h mt-2">Çizgi</div>
          <div className="geo-row">
            <span className="geo-lbl">Kalınlık</span>
            <input className="geo-input" style={{ width: 54 }} type="number" min={0.5} max={80} step={0.5} value={s.sw} onChange={(e) => p.setDoc((d) => ({ ...d, sw: Math.max(0.5, Number(e.target.value) || 2) }))} />
          </div>
          <div className="geo-h mt-2">Sayfa</div>
          <div className="geo-row">
            <select className="geo-input flex-1" value={page.bg} onChange={(e) => p.setDoc((d) => ({ ...d, pages: d.pages.map((x) => (x.id === page.id ? { ...x, bg: e.target.value as "black" | "white" } : x)) }))}>
              <option value="black">Siyah zemin</option><option value="white">Beyaz zemin</option>
            </select>
          </div>
          <div className="geo-row">
            <span className="geo-lbl">Boyut</span>
            <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(page.w)} onChange={(e) => p.setDoc((d) => ({ ...d, pages: d.pages.map((x) => (x.id === page.id ? { ...x, w: Math.max(1, Number(e.target.value) || 1) } : x)) }))} />
            <span className="geo-lbl">×</span>
            <input className="geo-input" style={{ width: 62 }} type="number" value={Math.round(page.h)} onChange={(e) => p.setDoc((d) => ({ ...d, pages: d.pages.map((x) => (x.id === page.id ? { ...x, h: Math.max(1, Number(e.target.value) || 1) } : x)) }))} />
          </div>
        </div>
      )}
    </div>
  );
}
void activePage; void (null as unknown as Page); void Sun; void Moon;
