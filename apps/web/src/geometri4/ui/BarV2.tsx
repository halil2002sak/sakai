// geometri4/ui/BarV2.tsx - SVG Editör üst barı (2 satır, kapsüllü gruplar, taşmaz/scroll yok)
import { useEffect } from "react";
import { PenLine, Eraser, Hand, Circle, Square, MousePointer, Undo2, Redo2, Trash2, FilePlus, Settings2, Minus, Plus, Maximize2, HelpCircle, Combine, PaintBucket, Spline } from "lucide-react";
import type { Doc, Page } from "../core/model";
import { activePage, ZOOMS } from "../core/model";
import type { Tool } from "./Chrome";

export const TOOLS: { id: Tool; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: "select", label: "Seç", hint: "Şeklin içine tıkla = seç · tekrar tıkla = bırak · boş sürükle = kutu seçimi", icon: <MousePointer size={15} /> },
  { id: "bend", label: "Esnet", hint: "Duvarı seç, orta tutamaçtan çek = yay (hamur)", icon: <Spline size={15} /> },
  { id: "point", label: "Kolon", hint: "Tıkla = kolon koy · kolonu sürükle = taşı", icon: <Circle size={13} /> },
  { id: "wall", label: "Duvar", hint: "Kolon→kolon sürükle (veya tık-tık) = duvar", icon: <PenLine size={15} /> },
  { id: "shape", label: "Shape Builder", hint: "Bölgelere tıkla (seç) → Birleştir / Çıkar / Kesiştir / Ayır", icon: <Combine size={15} /> },
  { id: "eraser", label: "Silgi", hint: "Çizgiye tıkla = sil", icon: <Eraser size={15} /> },
  { id: "page", label: "Sayfa", hint: "Sürükle = yeni sayfa kutusu", icon: <FilePlus size={15} /> },
  { id: "pan", label: "Kaydır", hint: "Sürükle = kaydır · sayfaya tıkla = seç", icon: <Hand size={15} /> },
];

type Props = {
  doc: Doc; setDoc: (f: (d: Doc) => Doc) => void;
  tool: Tool; setTool: (t: Tool) => void;
  canUndo: boolean; canRedo: boolean;
  undo: () => void; redo: () => void;
  onClear: () => void; onExport: (kind: "svg" | "png") => void;
  onZoom: (z: number) => void; onStepZoom: (dir: number) => void; onFit: () => void;
  openPage: (id: string) => void;
  onToast: (t: { title: string; hint: string }) => void;
  panelTab: "settings" | "help" | null;
  openPanel: (t: "settings" | "help" | null) => void;
  shapeMode: "line" | "rect" | "circle"; setShapeMode: (m: "line" | "rect" | "circle") => void;
  selected: Set<string>;
  fillColor: string; setFillColor: (c: string) => void;
  onFill: (c: string | undefined) => void;
  onUnion: () => void;
  onMinus: () => void;
  onIntersect: () => void;
  onDetach: () => void;
};

const PALETTE = ["#4a7fc0", "#e05a5a", "#4caf50", "#f0a030", "#9b59b6", "#22b8cf", "#f1efe8", "#2b2f3a"];

export function BarV2(p: Props) {
  const s = p.doc; const page = activePage(s);
  const effTool = p.tool; // "wall" → şekil modu bar'da
  useEffect(() => { const t = TOOLS.find((x) => x.id === p.tool); if (t) p.onToast({ title: t.label, hint: t.hint }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.tool]);

  return (
    <div className="geo-bar2">
      {/* satır 1: araçlar · şekil modu · sayfa · sağ eylemler */}
      <div className="geo-bar2-r">
        <div className="geo-pill">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" className="geo-tool" data-on={p.tool === t.id ? 1 : 0} title={`${t.label} — ${t.hint}`} aria-label={t.label}
              onClick={() => { p.setTool(t.id); p.openPanel(null); }}>{t.icon}</button>
          ))}
        </div>
        {effTool === "wall" && (
          <div className="geo-pill">
            {(["rect", "circle"] as const).map((m) => (
              <button key={m} type="button" className="geo-tool" data-on={p.shapeMode === m ? 1 : 0} onClick={() => p.setShapeMode(m)}
                title={m === "rect" ? "Dikdörtgen" : "Daire"} aria-label={m}>
                {m === "rect" ? <Square size={15} /> : <Circle size={15} />}
              </button>
            ))}
          </div>
        )}
        <div className="geo-pill geo-pill-pad">
          <select className="geo-input geo-input-ghost" value={page.id} onChange={(e) => p.openPage(e.target.value)} title="Sayfa seç" aria-label="Sayfa seç">
            {s.pages.map((pg) => <option key={pg.id} value={pg.id}>{pg.name}</option>)}
          </select>
          <span className="geo-optnote geo-hide-sm">{page.walls.length ? `${page.walls.length} duvar · ${page.layers.length} katman` : "boş sayfa"}</span>
        </div>
        <span className="flex-1" />
        {p.selected.size > 0 && (
          <div className="geo-pill geo-pill-pad geo-pal">
            {PALETTE.map((c) => (
              <button key={c} type="button" className="geo-swatch" style={{ background: c, borderColor: p.fillColor === c ? "#fff" : undefined }} title={c}
                onClick={() => { p.setFillColor(c); p.onFill(c); }} />
            ))}
            <input type="color" className="geo-swatch-input" value={p.fillColor} onChange={(e) => { p.setFillColor(e.target.value); p.onFill(e.target.value); }} title="Özel renk" />
            <button type="button" className="geo-tool" onClick={() => p.onFill(undefined)} title="Dolguyu kaldır" aria-label="Dolguyu kaldır"><PaintBucket size={14} /></button>
            {p.tool === "shape" && (
              <div className="geo-pill geo-shapetools">
                <button type="button" className="geo-btn geo-btn-ghost" onClick={p.onUnion} title="Seçili bölgeleri birleştir (union)">Birleştir</button>
                <button type="button" className="geo-btn geo-btn-ghost" onClick={p.onMinus} title="İlk seçili bölgeden diğerlerini çıkar (difference)">Çıkar</button>
                <button type="button" className="geo-btn geo-btn-ghost" onClick={p.onIntersect} title="Seçili bölgelerin kesişimini al (intersect)">Kesiştir</button>
                <button type="button" className="geo-btn geo-btn-ghost" onClick={p.onDetach} title="Seçili bölgenin sınırlarını ayır (bölgeyi bağımsız yap)">Ayır</button>
              </div>
            )}
          </div>
        )}
        <div className="geo-pill">
          <button type="button" className="geo-tool" onClick={p.undo} disabled={!p.canUndo} title="Geri al (Ctrl+Z)" aria-label="Geri al"><Undo2 size={15} /></button>
          <button type="button" className="geo-tool" onClick={p.redo} disabled={!p.canRedo} title="İleri al (Ctrl+Y)" aria-label="İleri al"><Redo2 size={15} /></button>
          <button type="button" className="geo-tool" onClick={p.onClear} title="Sayfayı temizle" aria-label="Sayfayı temizle"><Trash2 size={15} /></button>
        </div>
        <div className="geo-pill">
          <button type="button" className="geo-btn geo-btn-ghost" onClick={() => p.onExport("svg")}>SVG</button>
          <button type="button" className="geo-btn geo-btn-ghost" onClick={() => p.onExport("png")}>PNG</button>
        </div>
        <div className="geo-pill">
          <button type="button" className="geo-tool" onClick={() => p.onStepZoom(-1)} title="Uzaklaş" aria-label="Uzaklaş"><Minus size={15} /></button>
          <select className="geo-input geo-input-ghost geo-zoom" value={s.zoom} onChange={(e) => p.onZoom(Number(e.target.value))} title="Zoom (100% = gerçek boyut)">
            {ZOOMS.map((z) => <option key={z} value={z}>{z}%</option>)}
            {!ZOOMS.includes(s.zoom) && <option value={s.zoom}>{s.zoom}%</option>}
          </select>
          <button type="button" className="geo-tool" onClick={() => p.onStepZoom(1)} title="Yakınlaş" aria-label="Yakınlaş"><Plus size={15} /></button>
          <button type="button" className="geo-tool" onClick={p.onFit} title="Tam sayfa" aria-label="Tam sayfa"><Maximize2 size={14} /></button>
        </div>
        <div className="geo-pill">
          <button type="button" className="geo-tool" data-on={p.panelTab === "help" ? 1 : 0} onClick={() => p.openPanel(p.panelTab === "help" ? null : "help")} title="Yardım" aria-label="Yardım"><HelpCircle size={15} /></button>
          <button type="button" className="geo-tool" data-on={p.panelTab === "settings" ? 1 : 0} onClick={() => p.openPanel(p.panelTab === "settings" ? null : "settings")} title="Ayarlar" aria-label="Ayarlar"><Settings2 size={15} /></button>
        </div>
      </div>
    </div>
  );
}
