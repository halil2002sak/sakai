// shell/IcSekmeCubugu.tsx - uygulama ici sekmeler icin ortak cubuk (Editör, Önizleme vb.).
import type { DragEvent as ReactDragEvent, ReactNode } from "react";
import { PlusIcon, XIcon } from "monocolor/react";

export type IcSekme = { id: string; etiket: string; kirli?: boolean; title?: string };

export function IcSekmeCubugu(props: {
  sekmeler: IcSekme[];
  aktifId: string;
  onSec: (id: string) => void;
  onKapat?: (id: string) => void;
  onEkle?: () => void;
  kapatEtiket: string;
  ekleEtiket?: string;
  ikon?: ReactNode;
  ekstra?: ReactNode;
  onSagTik?: (id: string, x: number, y: number) => void;
  onTasi?: (fromId: string, toId: string) => void;
  onBirak?: (hedefId: string, e: ReactDragEvent<HTMLDivElement>) => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {props.ikon && <span className="mr-1 shrink-0 text-faint">{props.ikon}</span>}
      <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {props.sekmeler.map((s) => {
          const secili = s.id === props.aktifId;
          return (
            <div
              key={s.id}
              title={s.title}
              draggable={Boolean(props.onTasi)}
              onContextMenu={(e) => {
                if (!props.onSagTik) return;
                e.preventDefault();
                e.stopPropagation();
                props.onSagTik(s.id, e.clientX, e.clientY);
              }}
              onDragStart={(e) => {
                if (!props.onTasi) return;
                e.dataTransfer.setData("text/sakai-inner-tab", s.id);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (props.onBirak || props.onTasi) e.preventDefault();
              }}
              onDrop={(e) => {
                if (!props.onBirak) return;
                e.preventDefault();
                props.onBirak(s.id, e);
              }}
              className={`group flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11.5px] transition-colors ${
                secili
                  ? "border-border bg-bg-2 text-text"
                  : "border-transparent text-muted hover:bg-surface-2 hover:text-text"
              }`}
            >
              <button
                type="button"
                onClick={() => props.onSec(s.id)}
                className="flex min-w-0 max-w-[180px] items-center gap-1 truncate text-left"
              >
                <span className="min-w-0 truncate">{s.etiket}</span>
                {s.kirli && <span className="shrink-0 text-accent">•</span>}
              </button>
              {props.onKapat && (
                <button
                  type="button"
                  title={props.kapatEtiket}
                  aria-label={props.kapatEtiket}
                  onClick={() => props.onKapat?.(s.id)}
                  className={`grid size-4 shrink-0 place-items-center rounded transition-colors hover:bg-surface-2 hover:text-text ${
                    secili ? "opacity-70" : "opacity-0 group-hover:opacity-70"
                  }`}
                >
                  <XIcon size={10} />
                </button>
              )}
            </div>
          );
        })}
        {props.onEkle && (
          <button
            type="button"
            title={props.ekleEtiket}
            aria-label={props.ekleEtiket}
            onClick={props.onEkle}
            className="grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <PlusIcon size="sm" />
          </button>
        )}
      </div>
      {props.ekstra}
    </div>
  );
}
