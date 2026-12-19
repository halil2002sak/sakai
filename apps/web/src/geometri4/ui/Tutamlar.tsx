// geometri4/ui/Tutamlar.tsx — seçim kutusu + tutamaçlar (DOM katmanı; Paper'a hiç girmez)
// Kutu/tutamaçlar ekran koordinatında div'lerdir. Sürükleme pointer olaylarıyla başlatılır;
// motor (boyutlandir / rotAci) Editor tarafında çalışır ve bu katmana yeni kutu ölçüsü "guncelle" ile verilir.
import { useEffect, useRef } from "react";

export type KutuEkran = { left: number; top: number; width: number; height: number };
export type TutamId = "tl" | "tr" | "bl" | "br" | "rot";

const KOSELER: { id: "tl" | "tr" | "bl" | "br"; cr: string; style: React.CSSProperties }[] = [
  { id: "tl", cr: "nwse", style: { left: 0, top: 0 } },
  { id: "tr", cr: "nesw", style: { right: 0, top: 0 } },
  { id: "bl", cr: "nesw", style: { left: 0, bottom: 0 } },
  { id: "br", cr: "nwse", style: { right: 0, bottom: 0 } },
];

export type TutamKatmani = {
  /** seçim kutusunu ekran koordinatıyla göster/güncelle; null → gizle */
  guncelle: (k: KutuEkran | null) => void;
};

export function Tutamlar(props: {
  katRef: React.MutableRefObject<TutamKatmani | null>;
  onDown: (e: React.PointerEvent, id: TutamId) => void;
}) {
  const { katRef, onDown } = props;
  const kutuRef = useRef<HTMLDivElement | null>(null);
  const icRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const guncelle = (k: KutuEkran | null) => {
      const el = kutuRef.current, ic = icRef.current;
      if (!el || !ic) return;
      if (!k) { el.style.display = "none"; return; }
      el.style.display = "block";
      el.style.left = `${k.left}px`;
      el.style.top = `${k.top}px`;
      el.style.width = `${k.width}px`;
      el.style.height = `${k.height}px`;
      ic.style.display = "block";
    };
    katRef.current = { guncelle };
    guncelle(null);
    return () => { katRef.current = null; };
  }, [katRef]);

  const tut = (id: TutamId) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onDown(e, id);
  };

  return (
    <div ref={kutuRef} className="geo-tutam-kutu" style={{ display: "none" }}>
      <div ref={icRef} className="geo-tutam-ic">
        {KOSELER.map((k) => (
          <div key={k.id} className={`geo-tutam geo-tutam-${k.id}`} style={{ ...k.style, cursor: `${k.cr}-resize` }}
            data-tutam={k.id} onPointerDown={tut(k.id)} />
        ))}
        <div className="geo-tutam-cizgi" />
        <div className="geo-tutam-rot" data-tutam="rot" onPointerDown={tut("rot")} />
      </div>
    </div>
  );
}
