// shell/TabWorkbench.tsx - Chrome benzeri tek pencere kabugu:
// ustte logo + komut cubugu + pencere dugmesi, altinda sekme seridi, ortada icerik.
import { useEffect, useState, type ReactNode } from "react";
import { PlusIcon, XIcon } from "monocolor/react";
import { PencereKontrol } from "./PencereKontrol";
import type { Sekme } from "../tabs";
import { ustKatmanAyarla } from "../overlay-layer";

export function TabWorkbench(props: {
  t: (k: string) => string;
  sekmeler: Sekme[];
  aktifId: string;
  onAktif: (id: string) => void;
  onKapat: (id: string) => void;
  onKapatDigerleri: (id: string) => void;
  onKapatSag: (id: string) => void;
  onTasi: (fromId: string, toId: string) => void;
  onBirlestir?: (fromId: string, toId: string) => void;
  onYeniSekme: () => void;
  onPalette: () => void;
  sekmeIkon: (s: Sekme) => ReactNode;
  sekmeBaslik: (s: Sekme) => string;
  ustBar: ReactNode;
  ustBarGizle?: boolean;
  ray?: ReactNode;
  icerik: ReactNode;
  durum?: ReactNode;
  durumKontrol?: boolean;
}) {
  const { t } = props;
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [surukId, setSurukId] = useState<string | null>(null);
  const [birlesHedef, setBirlesHedef] = useState<string | null>(null);
  useEffect(() => {
    ustKatmanAyarla("tab-menu", Boolean(menu));
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const kapat = (e: PointerEvent) => {
      if (e.button === 2) return;
      const el = document.querySelector("[data-sekme-sagmenu]");
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    const blur = () => setMenu(null);
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", blur);
    };
  }, [menu]);

  const menuSol = menu ? Math.max(8, Math.min(menu.x, window.innerWidth - 220)) : 0;
  const menuUst = menu ? Math.max(8, Math.min(menu.y, window.innerHeight - 160)) : 0;
  const menuIdx = menu ? props.sekmeler.findIndex((x) => x.id === menu.id) : -1;
  const menuSon = menuIdx === props.sekmeler.length - 1;
  const menuTek = props.sekmeler.length <= 1;

  return (
    <div className="flex h-screen w-screen cursor-default overflow-hidden bg-bg text-text">
      {props.ray}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {/* ust satir: sekme seridi + pencere dugmesi */}
      <header className="relative flex h-10 shrink-0 items-center gap-2 border-b border-border bg-bg pl-2 pr-1 [-webkit-app-region:drag]">
        <div className="sekme-serit relative z-10 flex min-w-0 flex-1 items-end gap-0.5 self-stretch overflow-x-auto pt-2">
          {props.sekmeler.map((s) => {
            const aktif = s.id === props.aktifId;
            const baslik = props.sekmeBaslik(s);
            return (
              <div
                key={s.id}
                role="tab"
                aria-selected={aktif}
                title={baslik}
                draggable
                onClick={() => props.onAktif(s.id)}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    props.onKapat(s.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  if (menu?.id === s.id) {
                    setMenu(null);
                    return;
                  }
                  setMenu({ x: e.clientX, y: e.clientY, id: s.id });
                }}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", s.id);
                  e.dataTransfer.effectAllowed = "move";
                  setSurukId(s.id);
                }}
                onDragEnd={() => {
                  setSurukId(null);
                  setBirlesHedef(null);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  const r = e.currentTarget.getBoundingClientRect();
                  const oran = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
                  const orta = oran > 0.3 && oran < 0.7;
                  e.dataTransfer.dropEffect = orta ? "link" : "move";
                  setBirlesHedef(orta && surukId && surukId !== s.id ? s.id : null);
                }}
                onDragLeave={() => {
                  if (birlesHedef === s.id) setBirlesHedef(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = e.dataTransfer.getData("text/plain") || surukId;
                  const r = e.currentTarget.getBoundingClientRect();
                  const oran = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
                  const orta = oran > 0.3 && oran < 0.7;
                  setBirlesHedef(null);
                  setSurukId(null);
                  if (!from || from === s.id) return;
                  if (orta && props.onBirlestir) props.onBirlestir(from, s.id);
                  else props.onTasi(from, s.id);
                }}
                className={`group flex h-8 min-w-0 max-w-[210px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 px-2.5 text-[12px] transition-colors [-webkit-app-region:no-drag] ${
                  surukId === s.id ? "opacity-50" : ""
                } ${
                  birlesHedef === s.id ? "outline outline-1 -outline-offset-1 outline-accent bg-surface-2" : ""
                } ${
                  aktif
                    ? "border-border bg-surface text-text"
                    : "border-transparent bg-transparent text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                <span className="shrink-0 text-faint">{props.sekmeIkon(s)}</span>
                <span className="min-w-0 flex-1 truncate">{baslik}</span>
                <button
                  type="button"
                  title={t("action.close")}
                  aria-label={t("action.close")}
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onKapat(s.id);
                  }}
                  className={`grid size-4 shrink-0 place-items-center rounded transition-colors hover:bg-surface-2 hover:text-text ${
                    aktif ? "opacity-70" : "opacity-0 group-hover:opacity-70"
                  }`}
                >
                  <XIcon size={11} />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            title={t("shell.newTab")}
            aria-label={t("shell.newTab")}
            onClick={props.onYeniSekme}
            className="mb-0.5 grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
          >
            <PlusIcon size="sm" />
          </button>
        </div>
        <div id="sakai-sekme-ekstra" className="flex shrink-0 items-center gap-2 [-webkit-app-region:no-drag]" />
        <div className="flex shrink-0 items-center [-webkit-app-region:no-drag]">
          <PencereKontrol t={t} />
        </div>
        {/* sekme seridinin alt cizgisi: aktif sekme yuzeyi bu cizgiyi keser */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-px bg-border" />
      </header>

      {/* aktif sekmeye ozel arac cubugu */}
      {!props.ustBarGizle && (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">{props.ustBar}</div>
        </div>
      )}

      {/* icerik: tum sekmeler mount kalir, yalniz aktif olan gorunur */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">{props.icerik}</div>

      {props.durum && (
        <footer
          className={`flex shrink-0 items-center gap-3 border-t border-border bg-surface px-3 text-[10.5px] text-faint ${
            props.durumKontrol ? "h-10" : "h-6"
          }`}
        >
          {props.durum}
        </footer>
      )}

      {menu && (
        <div
          data-sekme-sagmenu
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMenu(null);
          }}
          className="fixed z-[80] w-52 rounded-lg border border-border bg-surface p-1 text-text"
          style={{ left: menuSol, top: menuUst }}
        >
          <button
            type="button"
            onClick={() => {
              setMenu(null);
              props.onKapat(menu.id);
            }}
            className="flex w-full items-center rounded-md px-2 py-2 text-left text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            {t("action.close")}
          </button>
          <button
            type="button"
            disabled={menuTek}
            onClick={() => {
              setMenu(null);
              props.onKapatDigerleri(menu.id);
            }}
            className="flex w-full items-center rounded-md px-2 py-2 text-left text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
          >
            {t("tab.closeOthers")}
          </button>
          <button
            type="button"
            disabled={menuSon}
            onClick={() => {
              setMenu(null);
              props.onKapatSag(menu.id);
            }}
            className="flex w-full items-center rounded-md px-2 py-2 text-left text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
          >
            {t("tab.closeRight")}
          </button>
        </div>
      )}
      </div>
    </div>
  );
}
