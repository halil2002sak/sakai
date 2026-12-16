// shell/layout.tsx - uygulama kabuk şablonları (üst / sol / orta / sağ / alt)
// Yeni uygulama eklerken: bir şablon seç (Canvas/Chat/Explore/Board/Console) ve içeriği `orta`ya koy.
import type { CSSProperties, ReactNode } from "react";

type Bolum = ReactNode | undefined | null | false;

export type UygulamaProps = {
  ust?: Bolum;    // üst çubuk (uygulama başlığı + eylemler)
  sol?: Bolum;    // sol çubuk (liste / navigasyon)
  sag?: Bolum;    // sağ çubuk (panel / ayarlar)
  alt?: Bolum;    // alt çubuk (durum / giriş)
  solGen?: number; // sol çubuk genişliği (px)
  sagGen?: number; // sağ çubuk genişliği (px)
  children: ReactNode; // orta içerik
};

/** Genel uygulama iskeleti: 3 sütun (sol | orta | sag) × 3 satır (ust / orta / alt). */
export function UygulamaKabuk({ ust, sol, sag, alt, solGen, sagGen, children }: UygulamaProps) {
  const style: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `${sol ? (solGen ?? 220) : 0}px 1fr ${sag ? (sagGen ?? 260) : 0}px`,
    gridTemplateRows: `${ust ? "auto" : "0"} 1fr ${alt ? "auto" : "0"}`,
    minHeight: 0, minWidth: 0, flex: 1, height: "100%",
  };
  return (
    <div className="uygulama-kabuk" style={style}>
      {ust && <div className="uk-ust" style={{ gridColumn: "1 / -1", gridRow: 1 }}>{ust}</div>}
      {sol && <div className="uk-sol" style={{ gridColumn: 1, gridRow: 2 }}>{sol}</div>}
      <div className="uk-orta" style={{ gridColumn: 2, gridRow: 2 }}>{children}</div>
      {sag && <div className="uk-sag" style={{ gridColumn: 3, gridRow: 2 }}>{sag}</div>}
      {alt && <div className="uk-alt" style={{ gridColumn: "1 / -1", gridRow: 3 }}>{alt}</div>}
    </div>
  );
}

/** 1) KANVAS: üst bar + tam ekran orta + (sağ panel) — SVG Editör gibi çizim uygulamaları */
export function CanvasShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }

/** 2) SOHBET: üst (sohbet sekmeleri) + orta (mesajlar) + alt (giriş) — Chat */
export function ChatShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }

/** 3) KEŞİF: sol ağaç + orta içerik + sağ önizleme — Files / Browser */
export function ExploreShell(p: UygulamaProps) { return <UygulamaKabuk {...p} solGen={p.solGen ?? 240} sagGen={p.sagGen ?? 280} />; }

/** 4) PANO: üst bar + ortalanmış kart ızgarası — Home / Sessions / Settings */
export function BoardShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }

/** 5) KONSOL: üst bar + monospace içerik + alt durum — Terminal / Logs / API / Dev */
export function ConsoleShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }
