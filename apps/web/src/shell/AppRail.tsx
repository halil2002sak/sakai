// shell/AppRail.tsx - Discord tarzi sol dikey uygulama rayi (yalniz ikonlar).
import type { ReactNode } from "react";

export type RayOge = {
  id: string;
  etiket: string;
  ikon: ReactNode;
  aktif?: boolean;
  onClick: () => void;
};

function RayDugme({ oge }: { oge: RayOge }) {
  return (
    <div className="relative flex w-full justify-center">
      {oge.aktif && (
        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-accent" />
      )}
      <button
        type="button"
        title={oge.etiket}
        aria-label={oge.etiket}
        aria-pressed={oge.aktif}
        onClick={oge.onClick}
        className={`grid size-9 place-items-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag] ${
          oge.aktif
            ? "border-border bg-surface-2 text-text"
            : "border-transparent text-muted hover:border-border hover:bg-surface-2 hover:text-text"
        }`}
      >
        {oge.ikon}
      </button>
    </div>
  );
}

export function AppRail(props: { ust: RayOge[]; alt: RayOge[]; etiket: string; baslik?: ReactNode }) {
  return (
    <nav
      aria-label={props.etiket}
      className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-border bg-bg py-2"
    >
      {props.baslik && (
        <>
          <div className="flex w-full shrink-0 justify-center">{props.baslik}</div>
          <span className="my-0.5 h-px w-6 shrink-0 bg-border" />
        </>
      )}
      <div className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto overflow-x-hidden">
        {props.ust.map((o) => (
          <RayDugme key={o.id} oge={o} />
        ))}
      </div>
      {props.alt.length > 0 && (
        <>
          <span className="my-0.5 h-px w-6 shrink-0 bg-border" />
          <div className="flex flex-col items-center gap-1">
            {props.alt.map((o) => (
              <RayDugme key={o.id} oge={o} />
            ))}
          </div>
        </>
      )}
    </nav>
  );
}
