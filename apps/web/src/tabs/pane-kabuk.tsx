// tabs/pane-kabuk.tsx - her uygulama panesinin ortak iskeleti: ince header (tutac + pane sekmeleri + uygulama araclari + kapat), main, opsiyonel footer.
import { createContext, useContext, type ReactNode } from "react";

/** Pane sekmeleri cubugunu uygulama header'ina tasimak icin baglam (GrupTab saglar). */
export const PaneSekmeContext = createContext<(() => ReactNode) | null>(null);

export function PaneKabuk(props: {
  baslik: ReactNode;
  arac?: ReactNode;
  kapat?: ReactNode;
  icerik: ReactNode;
  alt?: ReactNode;
}) {
  const sekmeCubugu = useContext(PaneSekmeContext);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      <header className="flex h-9 shrink-0 items-stretch border-b border-border bg-surface">
        {props.baslik}
        {sekmeCubugu && (
          <div className="flex min-w-0 max-w-[45%] shrink-0 items-center gap-0.5 overflow-x-auto py-1 pl-1">
            {sekmeCubugu()}
          </div>
        )}
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden px-2">{props.arac}</div>
        {props.kapat}
      </header>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{props.icerik}</div>
      {props.alt && (
        <footer className="flex h-9 shrink-0 items-stretch border-t border-border bg-surface">{props.alt}</footer>
      )}
    </div>
  );
}
