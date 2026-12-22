// shell/TabWorkbench.tsx - Chrome benzeri tek pencere kabugu:
// ustte logo + komut cubugu + pencere dugmesi, altinda sekme seridi, ortada icerik.
import { useEffect, useState, type ReactNode } from "react";
import { PlusIcon, SearchIcon, XIcon } from "monocolor/react";
import { LogoMark } from "../icons";
import { PencereKontrol } from "./PencereKontrol";
import type { Sekme } from "../tabs";

export function TabWorkbench(props: {
  t: (k: string) => string;
  sekmeler: Sekme[];
  aktifId: string;
  onAktif: (id: string) => void;
  onKapat: (id: string) => void;
  onKapatDigerleri: (id: string) => void;
  onKapatSag: (id: string) => void;
  onTasi: (fromId: string, toId: string) => void;
  onYeniSekme: () => void;
  onHome: () => void;
  onPalette: () => void;
  sekmeIkon: (s: Sekme) => ReactNode;
  sekmeBaslik: (s: Sekme) => string;
  ustBar: ReactNode;
  ustBarGizle?: boolean;
  icerik: ReactNode;
  durum?: ReactNode;
  durumKontrol?: boolean;
}) {
  const { t } = props;
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [surukId, setSurukId] = useState<string | null>(null);

  useEffect(() => {
    if (!menu) return;
    const kapat = (e: PointerEvent) => {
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
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      {/* ust satir: logo + komut cubugu + pencere dugmesi */}
      <header className="relative flex h-10 shrink-0 items-center gap-2 bg-bg pl-2 pr-1 [-webkit-app-region:drag]">
        <button
          type="button"
          onClick={props.onHome}
          title={t("tab.home")}
          aria-label={t("tab.home")}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-text transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
        >
          <LogoMark size={22} />
        </button>
        <button
          type="button"
          onClick={props.onPalette}
          title={t("shell.commands")}
          className="mx-auto flex h-8 w-full max-w-[620px] items-center gap-2.5 rounded-lg border border-border bg-bg-2 px-3 text-[12px] text-faint transition-colors hover:border-border-strong hover:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
        >
          <SearchIcon size="sm" className="shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">{t("home.search")}</span>
          <span className="shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-faint">
            Ctrl K
          </span>
        </button>
        <div className="flex shrink-0 items-center [-webkit-app-region:no-drag]">
          <PencereKontrol t={t} />
        </div>
      </header>

      {/* sekme seridi */}
      <div className="relative flex h-9 shrink-0 items-center gap-2 bg-bg pl-2 pr-1">
        <div className="sekme-serit relative z-10 flex min-w-0 flex-1 items-end gap-0.5 self-stretch overflow-x-auto pt-1">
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
                  setMenu({ x: e.clientX, y: e.clientY, id: s.id });
                }}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", s.id);
                  e.dataTransfer.effectAllowed = "move";
                  setSurukId(s.id);
                }}
                onDragEnd={() => setSurukId(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = e.dataTransfer.getData("text/plain");
                  if (from && from !== s.id) props.onTasi(from, s.id);
                  setSurukId(null);
                }}
                className={`group flex h-8 min-w-0 max-w-[210px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 px-2.5 text-[12px] transition-colors [-webkit-app-region:no-drag] ${
                  surukId === s.id ? "opacity-50" : ""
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
        {/* sekme seridinin alt cizgisi: aktif sekme yuzeyi bu cizgiyi keser */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-px bg-border" />
      </div>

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
