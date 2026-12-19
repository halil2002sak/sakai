// geometri4/ui/Tutamlar.tsx — seçim kutusu + tutamaçlar (DOM katmanı; Paper'a hiç girmez)
// react-moveable ile: kutu = target div (ekran koordinatında). Moveable'ın olayları Editor'a ham
// bilgi olarak iletilir; motor (boyutlandir / rotAci / snap) Editor'da çalışır, sonra "guncelle"
// ile yeni kutu ölçüsü bu katmana geri verilir.
import { useCallback, useRef, useEffect, useState } from "react";
import { useRef as useR } from "react";
import Moveable from "react-moveable";

export type KutuEkran = { left: number; top: number; width: number; height: number };

/** Moveable → Editor'e iletilen ham olay bilgileri (ekran px / derece) */
export type TutamOlay =
  | { tip: "resizeStart" }
  | { tip: "resize"; width: number; height: number; direction: number[] }
  | { tip: "resizeEnd" }
  | { tip: "rotateStart" }
  | { tip: "rotate"; aci: number }
  | { tip: "rotateEnd" };

export type TutamKatmani = {
  /** seçim kutusunu ekran koordinatıyla göster/güncelle; null → gizle */
  guncelle: (k: KutuEkran | null) => void;
};

export function Tutamlar(props: {
  katRef: React.MutableRefObject<TutamKatmani | null>;
  onOlay: (o: TutamOlay) => void;
}) {
  const { katRef, onOlay } = props;
  const kutuRef = useRef<HTMLDivElement | null>(null);
  const mvRef = useRef<Moveable | null>(null);
  // Moveable, target ref'i dolu olunca monte edilmeli (ilk render'da ref henüz null)
  const [hazir, setHazir] = useState(false);
  useEffect(() => { setHazir(true); }, []);
  // seçim yokken Moveable hiç render edilmez (kontrol kutusu görünmez)
  const [gorunur, setGorunur] = useState(false);
  /** Moveable'ın kutu üzerine yazdığı stil mirasını engellemek için kendi ölçümüz */
  const olcuRef = useRef<KutuEkran | null>(null);

  const yazKutu = useCallback((k: KutuEkran | null) => {
    const el = kutuRef.current;
    if (!el) return;
    olcuRef.current = k;
    if (!k) {
      el.style.display = "none";
      setGorunur(false);
      return;
    }
    el.style.display = "block";
    setGorunur(true);
    el.style.left = `${k.left}px`;
    el.style.top = `${k.top}px`;
    el.style.width = `${k.width}px`;
    el.style.height = `${k.height}px`;
    // Moveable'ın transform'u bizim yazdığımız konumu ezmesin: olayiçinde sıfırlayacağız
    mvRef.current?.updateRect?.();
  }, []);

  useEffect(() => {
    katRef.current = { guncelle: yazKutu };
    yazKutu(null);
    return () => { katRef.current = null; };
  }, [katRef, yazKutu]);

  const bosMu = () => olcuRef.current === null;

  return (
    <>
    <div ref={kutuRef} className="geo-tutam-kutu" style={{ display: "none" }} />
    {hazir && gorunur && (
      <Moveable
        ref={mvRef}
        target={kutuRef}
        container={null}
        origin={false}
        edge={true}
        draggable={false}
        resizable={true}
        rotatable={true}
        keepRatio={false}
        throttleDrag={0}
        throttleResize={0}
        throttleRotate={0}
        pinchable={false}
        onResizeStart={() => { if (!bosMu()) onOlay({ tip: "resizeStart" }); }}
        onResize={(e) => {
          if (bosMu()) return;
          onOlay({ tip: "resize", width: e.width, height: e.height, direction: e.direction });
          e.target.style.transform = "";
        }}
        onResizeEnd={() => { onOlay({ tip: "resizeEnd" }); }}
        onRotateStart={() => { if (!bosMu()) onOlay({ tip: "rotateStart" }); }}
        onRotate={(e) => {
          if (bosMu()) return;
          onOlay({ tip: "rotate", aci: e.rotation });
          e.target.style.transform = "";
        }}
        onRotateEnd={() => { onOlay({ tip: "rotateEnd" }); }}
      />
    )}
    </>
  );
}
