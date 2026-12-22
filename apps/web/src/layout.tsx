// layout.tsx - ortak sayfa duzeni sablonlari: tutarli bosluk, baslik ve kart dili.
import type { ReactNode } from "react";

export function Sayfa(props: { children: ReactNode; genis?: boolean; className?: string }) {
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-bg">
      <div
        className={`mx-auto flex w-full flex-col gap-8 px-7 pb-16 pt-6 ${props.genis ? "max-w-[1080px]" : "max-w-[960px]"} ${props.className ?? ""}`}
      >
        {props.children}
      </div>
    </div>
  );
}

export function Bolum(props: { baslik: string; aciklama?: string; children: ReactNode; sag?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <header className="flex items-end gap-3 border-b border-border pb-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold tracking-tight text-text">{props.baslik}</h2>
          {props.aciklama && <p className="mt-1 text-[12px] leading-relaxed text-muted">{props.aciklama}</p>}
        </div>
        {props.sag}
      </header>
      {props.children}
    </section>
  );
}

export function Kart(props: { baslik?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col rounded-xl border border-border bg-surface p-4 ${props.className ?? ""}`}>
      {props.baslik && (
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{props.baslik}</h3>
      )}
      <div className={props.baslik ? "mt-3 flex flex-col" : "flex flex-col"}>{props.children}</div>
    </div>
  );
}

export function Satir(props: { etiket: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border py-2.5 text-[12.5px] text-text last:border-b-0">
      <span className="min-w-0">{props.etiket}</span>
      <div className="flex shrink-0 items-center gap-2">{props.children}</div>
    </div>
  );
}

export function Not(props: { children: ReactNode }) {
  return <p className="mt-2 text-[11px] leading-relaxed text-faint">{props.children}</p>;
}

export function Etiket(props: { children: ReactNode }) {
  return <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">{props.children}</span>;
}
