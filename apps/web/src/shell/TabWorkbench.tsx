// shell/TabWorkbench.tsx - Chrome benzeri tek pencere kabugu:
// ustte sekme seridi + pencere kontrolleri, altinda aktif sekmeye ozel arac cubugu, ortada icerik.
import { useState, type ReactNode } from "react";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger, PlusIcon, XIcon } from "monocolor/react";
import { Wordmark } from "../icons";
import { PencereKontrol } from "./PencereKontrol";
import type { Sekme, SekmeTuru } from "../tabs";

export function TabWorkbench(props: {
  t: (k: string) => string;
  sekmeler: Sekme[];
  aktifId: string;
  onAktif: (id: string) => void;
  onKapat: (id: string) => void;
  onEkle: (tur: SekmeTuru) => void;
  onPalette: () => void;
  sekmeIkon: (s: Sekme) => ReactNode;
  sekmeBaslik: (s: Sekme) => string;
  ekleOgeleri: { tur: SekmeTuru; ad: string; ikon: ReactNode }[];
  ustBar: ReactNode;
  icerik: ReactNode;
}) {
  const { t } = props;
  const [menuAcik, setMenuAcik] = useState(false);

  return (
    <div className="flex h-screen w-screen cursor-default flex-col overflow-hidden bg-bg text-text">
      {/* sekme seridi + pencere kontrolleri */}
      <header className="flex h-10 shrink-0 items-center gap-2 bg-bg pl-2 pr-1 [-webkit-app-region:drag]">
        <button
          type="button"
          onClick={props.onPalette}
          title={t("shell.commands")}
          className="flex shrink-0 items-center rounded-md px-1.5 py-1.5 text-text transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
        >
          <Wordmark width={84} />
        </button>

        <div className="sekme-serit flex min-w-0 flex-1 items-end gap-0.5 self-stretch overflow-x-auto pt-2">
          {props.sekmeler.map((s) => {
            const aktif = s.id === props.aktifId;
            const baslik = props.sekmeBaslik(s);
            return (
              <div
                key={s.id}
                role="tab"
                aria-selected={aktif}
                title={baslik}
                onClick={() => props.onAktif(s.id)}
                className={`group flex h-8 min-w-0 max-w-[210px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t-lg border border-b-0 px-2.5 text-[12px] transition-colors [-webkit-app-region:no-drag] ${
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
          <Menu open={menuAcik} onOpenChange={setMenuAcik}>
            <MenuTrigger asChild>
              <button
                type="button"
                title={t("shell.newTab")}
                aria-label={t("shell.newTab")}
                className="mb-0.5 grid size-7 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
              >
                <PlusIcon size="sm" />
              </button>
            </MenuTrigger>
            <MenuContent align="start" side="bottom" className="w-48">
              <MenuLabel>{t("shell.newTab")}</MenuLabel>
              {props.ekleOgeleri.map((o) => (
                <MenuItem key={o.tur} icon={o.ikon} onSelect={() => props.onEkle(o.tur)}>
                  {o.ad}
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>

        <div className="flex shrink-0 items-center [-webkit-app-region:no-drag]">
          <PencereKontrol t={t} />
        </div>
      </header>

      {/* aktif sekmeye ozel arac cubugu */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">{props.ustBar}</div>
      </div>

      {/* icerik: tum sekmeler mount kalir, yalniz aktif olan gorunur */}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">{props.icerik}</div>
    </div>
  );
}
