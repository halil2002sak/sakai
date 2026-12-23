// tabs/pane-kabuk.tsx - her uygulama panesinin ortak iskeleti: ince header (tutac + uygulama araclari + kapat), main, opsiyonel footer.
// Pane sekmeleri bu kabugun ustunde ayri bir pane cubugunda yasar; uygulama icerigi pane sekmelerinden bagimsizdir.
import type { ReactNode } from "react";

export function PaneKabuk(props: {
  baslik: ReactNode;
  arac?: ReactNode;
  kapat?: ReactNode;
  icerik: ReactNode;
  alt?: ReactNode;
}) {
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      <header className="flex h-9 shrink-0 items-stretch border-b border-border bg-surface">
        {props.baslik}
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
