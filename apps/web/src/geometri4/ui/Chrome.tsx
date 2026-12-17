// geometri4/ui/Chrome.tsx - üst bar (araçlar, sayfa seçici, zoom, ayarlar, yardım)
import { useEffect, useState } from "react";
import { PenLine, Eraser, Hand, Circle, Square, MousePointer, Undo2, Redo2, Trash2, Sun, Moon, FilePlus, Settings2 } from "lucide-react";
import type { Doc, Page } from "../core/model";
import { activePage } from "../core/model";
import { ZOOMS } from "../core/model";

export type Tool = "select" | "shape" | "bend" | "point" | "wall" | "rect" | "circle" | "eraser" | "page" | "pan";
export const TOOLS: { id: Tool; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: "select", label: "Seç", hint: "Şeklin içine tıkla = seç · tekrar tıkla = bırak · boş sürükle = kutu seçimi · boş tık = bırak", icon: <MousePointer size={16} /> },
  { id: "bend", label: "Esnet", hint: "Duvarı seç, orta tutamaçtan çek = yay (hamur)", icon: <PenLine size={16} /> },
  { id: "point", label: "Kolon", hint: "Tıkla = kolon koy · kolonu sürükle = taşı", icon: <PenLine size={16} /> },
  { id: "wall", label: "Duvar", hint: "Kolon→kolon sürükle (veya tık-tık) = duvar", icon: <PenLine size={16} /> },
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
  panelTab: "settings" | "help" | null;
  openPanel: (t: "settings" | "help" | null) => void;
  shapeMode: "line" | "rect" | "circle"; setShapeMode: (m: "line" | "rect" | "circle") => void;
};

export function Bar(p: Props) {
  const s = p.doc; const page = activePage(s);
  useEffect(() => { const t = TOOLS.find((x) => x.id === p.tool); if (t) p.onToast({ title: t.label, hint: t.hint }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.tool]);

  return (
    <div className="geo-bar">
      <div className="geo-tools">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" className="geo-tool" data-on={p.tool === t.id ? 1 : 0} title={`${t.label} — ${t.hint}`} aria-label={t.label}
            onClick={() => { p.setTool(t.id); p.openPanel(null); }}>{t.icon}</button>
        ))}
      </div>
      {p.tool === "wall" && (<>
        <span className="geo-sep" />
        {(["line", "rect", "circle"] as const).map((m) => (
          <button key={m} type="button" className="geo-btn" data-on={p.shapeMode === m ? 1 : 0} onClick={() => p.setShapeMode(m)}
            title={m === "line" ? "Çizgi (sürükle)" : m === "rect" ? "Dikdörtgen (sürükle)" : "Daire (merkez + sürükle)"}>
            {m === "line" ? "Çizgi" : m === "rect" ? "Dikdörtgen" : "Daire"}
          </button>
        ))}
      </>)}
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
      <button type="button" className="geo-btn" data-on={p.panelTab === "help" ? 1 : 0} onClick={() => p.openPanel(p.panelTab === "help" ? null : "help")} title="Yardım" aria-label="Yardım">?</button>
      <button type="button" className="geo-btn" data-on={p.panelTab === "settings" ? 1 : 0} onClick={() => p.openPanel(p.panelTab === "settings" ? null : "settings")} title="Ayarlar" aria-label="Ayarlar"><Settings2 size={15} /></button>

    </div>
  );
}
void activePage; void (null as unknown as Page); void Sun; void Moon;
