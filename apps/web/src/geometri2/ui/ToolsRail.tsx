// geometri2/ui/ToolsRail.tsx - sol dikey araç şeridi: 5 araç (Seç, Kalem, Yuvarlat, Silgi, Kaydır) + mod
import { MousePointer2, PenLine, Spline, CornerDownRight, Eraser, Hand } from "lucide-react";
import type { SvgApi } from "../useSvgEditor";

const S = 17;

export function ToolsRail({ api }: { api: SvgApi }) {
  const s = api.state;
  const setTool = (t: typeof s.tool) => { s.setTool(t); api.refs.freeRef.current = null; api.refs.draftRef.current = null; api.refs.pendingRef.current = null; api.redraw(); };
  const items: { id: string; label: string; icon: React.ReactNode; on: () => void; active: boolean }[] = [
    { id: "select", label: "Seç · taşı, boyutlandır", icon: <MousePointer2 size={S} />, on: () => setTool("select"), active: s.tool === "select" },
    { id: "pen", label: "Kalem · tıkla tıkla nokta ekle, ilk noktaya tıkla kapat", icon: <PenLine size={S} />, on: () => setTool("pen"), active: s.tool === "pen" },
    { id: "node", label: "Düğüm · nokta taşı · duvar ortasından tut = duvarı taşı · iç = şekli taşı", icon: <Spline size={S} />, on: () => setTool("node"), active: s.tool === "node" },
    { id: "round", label: "Yuvarlat · nokta seç, Yuvarlat düğmesiyle köşeyi yuvarlat", icon: <CornerDownRight size={S} />, on: () => setTool("round"), active: s.tool === "round" },
    { id: "erase", label: "Silgi · noktaya tıkla = nokta sil; kenar ortasına tıkla = duvar sil", icon: <Eraser size={S} />, on: () => setTool("erase"), active: s.tool === "erase" },
    { id: "hand", label: "Kaydır · tuvali sürükle", icon: <Hand size={S} />, on: () => setTool("hand"), active: s.tool === "hand" },
  ];
  return (
    <div className="geo-rail">
      {items.map((it) => (
        <button key={it.id} type="button" className="geo-tool" data-on={it.active ? 1 : 0} title={it.label} aria-label={it.label} onClick={it.on}>
          {it.icon}
        </button>
      ))}
      <span className="geo-rail-sep" />
      <button type="button" className="geo-tool" data-on={!s.preview ? 1 : 0} title="Tasarım modu (grid + tutamaçlar)" onClick={() => s.setPreview(false)}>
        <span style={{ width: 13, height: 13, border: "2.4px solid currentColor", borderRadius: 2 }} />
      </button>
      <button type="button" className="geo-tool" data-on={s.preview ? 1 : 0} title="Önizleme (gerçek görünüm, gridsiz)" onClick={() => s.setPreview(true)}>
        <span style={{ width: 13, height: 13, border: "1px solid currentColor", borderRadius: 2 }} />
      </button>
    </div>
  );
}
