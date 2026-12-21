// shell/layout.tsx - uygulama kabuk sablonlari (monocolor anlamsal siniflar)
// Yeni uygulama eklerken: bir sablon sec (Canvas/Chat/Explore/Board/Console) ve icerigi `orta`ya koy.
import type { CSSProperties, ReactNode } from "react";

type Bolum = ReactNode | undefined | null | false;

export type UygulamaProps = {
  ust?: Bolum;    // ust cubuk (uygulama basligi + eylemler)
  sol?: Bolum;    // sol cubuk (liste / navigasyon)
  sag?: Bolum;    // sag cubuk (panel / ayarlar)
  alt?: Bolum;    // alt cubuk (durum / giris)
  solGen?: number; // sol cubuk genisligi (px)
  sagGen?: number; // sag cubuk genisligi (px)
  children: ReactNode; // orta icerik
};

/** Genel uygulama iskeleti: 3 sutun (sol | orta | sag) x 3 satir (ust / orta / alt). */
export function UygulamaKabuk({ ust, sol, sag, alt, solGen, sagGen, children }: UygulamaProps) {
  const style: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `${sol ? (solGen ?? 220) : 0}px 1fr ${sag ? (sagGen ?? 260) : 0}px`,
    gridTemplateRows: `${ust ? "auto" : "0"} 1fr ${alt ? "auto" : "0"}`,
    minHeight: 0, minWidth: 0, flex: 1, height: "100%",
  };
  return (
    <div className="bg-bg text-text" style={style} data-slot="app-shell">
      {ust && (
        <div
          className="flex min-h-9 flex-wrap items-center gap-2 border-b border-border bg-surface px-3"
          style={{ gridColumn: "1 / -1", gridRow: 1 }}
          data-slot="app-shell-top"
        >
          {ust}
        </div>
      )}
      {sol && (
        <div
          className="min-h-0 min-w-0 overflow-auto border-r border-border bg-surface"
          style={{ gridColumn: 1, gridRow: 2 }}
          data-slot="app-shell-left"
        >
          {sol}
        </div>
      )}
      <div
        className="flex min-h-0 min-w-0 flex-col overflow-auto"
        style={{ gridColumn: 2, gridRow: 2 }}
        data-slot="app-shell-main"
      >
        {children}
      </div>
      {sag && (
        <div
          className="min-h-0 min-w-0 overflow-auto border-l border-border bg-surface"
          style={{ gridColumn: 3, gridRow: 2 }}
          data-slot="app-shell-right"
        >
          {sag}
        </div>
      )}
      {alt && (
        <div
          className="flex min-h-9 items-center gap-2 border-t border-border bg-surface px-3"
          style={{ gridColumn: "1 / -1", gridRow: 3 }}
          data-slot="app-shell-bottom"
        >
          {alt}
        </div>
      )}
    </div>
  );
}

/** 1) KANVAS: ust bar + tam ekran orta + (sag panel) - SVG Editor gibi cizim uygulamalari */
export function CanvasShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }

/** 2) SOHBET: ust (sohbet sekmeleri) + orta (mesajlar) + alt (giris) - Chat */
export function ChatShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }

/** 3) KESIF: sol agac + orta icerik + sag onizleme - Files / Browser */
export function ExploreShell(p: UygulamaProps) { return <UygulamaKabuk {...p} solGen={p.solGen ?? 240} sagGen={p.sagGen ?? 280} />; }

/** 4) PANO: ust bar + ortalanmis kart izgarasi - Home / Sessions / Settings */
export function BoardShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }

/** 5) KONSOL: ust bar + monospace icerik + alt durum - Terminal / Logs / API / Dev */
export function ConsoleShell(p: UygulamaProps) { return <UygulamaKabuk {...p} />; }
