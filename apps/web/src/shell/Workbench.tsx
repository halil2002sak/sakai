// shell/Workbench.tsx - sade kabuk: ust bar, sol uygulama rayi, sag arac rayi,
// uygulamaya gore sol/sag paneller, orta icerik + alt panel ve durum cubugu.
import { useRef, useState, type ReactNode } from "react";
import {
  CodeIcon,
  CommandIcon,
  GlobeIcon,
  HistoryIcon,
  IconButton,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  MessageSquareIcon,
  PaletteIcon,
  PanelBottomIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PlusIcon,
  SettingsIcon,
  XIcon,
} from "monocolor/react";
import { Wordmark } from "../icons";
import { PencereKontrol } from "./PencereKontrol";

export type Uygulama = "chat" | "ide" | "studio" | "browser" | "logs" | "settings";

export function YanBaslik({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-9 shrink-0 items-center border-b border-border px-3 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
      {children}
    </div>
  );
}

export function InfoSatir({ etiket, deger }: { etiket: string; deger: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2 border-b border-border pb-2 last:border-b-0 last:pb-0">
      <span className="shrink-0 text-[10px] uppercase tracking-[0.09em] text-faint">{etiket}</span>
      <span className="min-w-0 break-words text-right font-mono text-[11px] text-muted">{deger}</span>
    </div>
  );
}

const UYGULAMALAR: { id: Uygulama; ikon: ReactNode }[] = [
  { id: "chat", ikon: <MessageSquareIcon size="sm" /> },
  { id: "ide", ikon: <CodeIcon size="sm" /> },
  { id: "studio", ikon: <PaletteIcon size="sm" /> },
  { id: "browser", ikon: <GlobeIcon size="sm" /> },
  { id: "logs", ikon: <HistoryIcon size="sm" /> },
  { id: "settings", ikon: <SettingsIcon size="sm" /> },
];

export function Workbench(props: {
  t: (k: string) => string;
  ai: boolean;
  aktif: Uygulama;
  cevrimici: boolean;
  onAktif: (u: Uygulama) => void;
  onPalette: () => void;
  onYeniSohbet: () => void;
  ustBar: ReactNode;
  sol: ReactNode;
  sag: ReactNode;
  solAcik: boolean;
  sagAcik: boolean;
  onSolAcik: () => void;
  onSagAcik: () => void;
  icerik: ReactNode;
  altVar?: boolean;
  altAcik: boolean;
  altBaslik: string;
  altEylemler?: ReactNode;
  altIcerik: ReactNode;
  onAltAcik: () => void;
  onAltKapat: () => void;
  durumSol: ReactNode;
  durumSag: ReactNode;
  menuOgeleri: { etiket: string; ikon: ReactNode; onSelect: () => void }[];
}) {
  const { t, aktif } = props;
  const [menuAcik, setMenuAcik] = useState(false);
  const [altYuk, setAltYuk] = useState(() => {
    const k = Number(localStorage.getItem("sakai_alt_yuk"));
    return Number.isFinite(k) && k >= 120 ? k : 240;
  });
  const altSuruk = useRef<{ basY: number; bas: number } | null>(null);

  function altBas(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    altSuruk.current = { basY: e.clientY, bas: altYuk };
  }
  function altGit(e: React.PointerEvent<HTMLDivElement>) {
    const s = altSuruk.current;
    if (!s) return;
    const y = Math.max(120, Math.min(window.innerHeight * 0.65, s.bas + (s.basY - e.clientY)));
    setAltYuk(y);
    try {
      localStorage.setItem("sakai_alt_yuk", String(Math.round(y)));
    } catch {
      /* kota */
    }
  }
  function altBitir(e: React.PointerEvent<HTMLDivElement>) {
    altSuruk.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* */
    }
  }

  const uygulamalar = props.ai ? UYGULAMALAR : UYGULAMALAR.filter((u) => u.id !== "chat" && u.id !== "logs");

  function sagRayDugme(etiket: string, ikon: ReactNode, onClick: () => void, secili = false) {
    return (
      <button
        type="button"
        title={etiket}
        aria-label={etiket}
        aria-pressed={secili}
        onClick={onClick}
        className={`relative grid size-8 place-items-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
          secili ? "bg-surface-2 text-text" : "text-faint hover:bg-surface-2 hover:text-text"
        }`}
      >
        {secili && <span className="absolute bottom-2 right-0 top-2 w-0.5 rounded-full bg-accent" />}
        {ikon}
      </button>
    );
  }

  return (
    <div className="flex h-screen w-screen cursor-default flex-col overflow-hidden bg-bg text-text">
      {/* ust bar: solda Sakai kelime logosu, ortada uygulamaya gore alan, sagda panel dugmeleri + pencere kontrolleri */}
      <header className="relative flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 [-webkit-app-region:drag]">
        <div className="flex shrink-0 items-center [-webkit-app-region:no-drag]">
          <Menu open={menuAcik} onOpenChange={setMenuAcik}>
            <MenuTrigger asChild>
              <button
                type="button"
                className="flex items-center rounded-md px-1.5 py-1.5 text-text transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                title={t("shell.commands")}
              >
                <Wordmark width={92} />
              </button>
            </MenuTrigger>
            <MenuContent align="start" side="bottom" className="w-52">
              {props.menuOgeleri.map((o) => (
                <MenuItem key={o.etiket} icon={o.ikon} onSelect={o.onSelect}>
                  {o.etiket}
                </MenuItem>
              ))}
            </MenuContent>
          </Menu>
        </div>

        <div className="pointer-events-auto absolute left-1/2 top-1/2 flex h-8 min-w-0 max-w-[calc(100vw-340px)] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-lg border border-border bg-bg-2 px-2 [-webkit-app-region:no-drag]">
          {props.ustBar}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-0.5 [-webkit-app-region:no-drag]">
          <IconButton
            label={t("shell.toggleLeft")}
            size="sm"
            variant="ghost"
            aria-pressed={props.solAcik}
            className={`size-7 rounded-md ${props.solAcik ? "bg-surface-2 text-text" : ""}`}
            onClick={props.onSolAcik}
          >
            <PanelLeftIcon size="sm" />
          </IconButton>
          {props.altVar !== false && (
            <IconButton
              label={t("shell.toggleBottom")}
              size="sm"
              variant="ghost"
              aria-pressed={props.altAcik}
              className={`size-7 rounded-md ${props.altAcik ? "bg-surface-2 text-text" : ""}`}
              onClick={props.onAltAcik}
            >
              <PanelBottomIcon size="sm" />
            </IconButton>
          )}
          <IconButton
            label={t("shell.toggleRight")}
            size="sm"
            variant="ghost"
            aria-pressed={props.sagAcik}
            className={`size-7 rounded-md ${props.sagAcik ? "bg-surface-2 text-text" : ""}`}
            onClick={props.onSagAcik}
          >
            <PanelRightIcon size="sm" />
          </IconButton>
          <span className="mx-1.5 h-4 w-px bg-border" />
          <PencereKontrol t={t} />
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1">
        {/* sol uygulama rayi */}
        <nav className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-border bg-surface p-1.5">
          {uygulamalar.map((u) => {
            const secili = props.aktif === u.id;
            return (
              <button
                key={u.id}
                type="button"
                title={t(`tab.${u.id}`)}
                aria-current={secili ? "page" : undefined}
                onClick={() => props.onAktif(u.id)}
                className={`relative flex w-12 flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10px] leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent ${
                  secili ? "bg-surface-2 text-text" : "text-faint hover:bg-surface-2 hover:text-muted"
                }`}
              >
                {secili && <span className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-accent" />}
                {u.ikon}
                <span className="max-w-full truncate">{t(`tab.${u.id}`)}</span>
              </button>
            );
          })}
        </nav>

        {props.solAcik && (
          <aside className="flex w-[248px] shrink-0 flex-col overflow-hidden border-r border-border bg-surface">
            {props.sol}
          </aside>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">{props.icerik}</main>

          {/* alt panel (orn. terminal): sadece orta alanin altinda, yan panelleri etkilemez */}
          {props.altVar !== false && props.altAcik && (
            <div
              className="group relative h-1 shrink-0 cursor-row-resize"
              onPointerDown={altBas}
              onPointerMove={altGit}
              onPointerUp={altBitir}
              onPointerCancel={altBitir}
            >
              <span className="absolute inset-x-0 top-0 h-px bg-border transition-colors group-hover:bg-accent" />
            </div>
          )}
          <section
            className={`${props.altVar !== false && props.altAcik ? "flex" : "hidden"} shrink-0 flex-col overflow-hidden border-t border-border bg-bg`}
            style={{ height: altYuk }}
          >
            <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
              <PanelBottomIcon size="xs" className="shrink-0 text-faint" />
              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {props.altBaslik}
              </span>
              <span className="flex-1" />
              {props.altEylemler}
              <IconButton
                label={t("action.close")}
                size="sm"
                variant="ghost"
                className="size-6 shrink-0"
                onClick={props.onAltKapat}
              >
                <XIcon size="xs" />
              </IconButton>
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{props.altIcerik}</div>
          </section>
        </div>

        {props.sagAcik && (
          <aside className="flex w-[272px] shrink-0 flex-col overflow-hidden border-l border-border bg-surface">
            {props.sag}
          </aside>
        )}

        {/* sag arac rayi */}
        <nav className="flex w-12 shrink-0 flex-col items-center gap-1 border-l border-border bg-surface py-2">
          {sagRayDugme(t("shell.commands"), <CommandIcon size="sm" />, props.onPalette)}
          {props.altVar !== false &&
            sagRayDugme(t("shell.toggleBottom"), <PanelBottomIcon size="sm" />, props.onAltAcik, props.altAcik)}
          {props.ai && sagRayDugme(t("cmd.newChat"), <PlusIcon size="sm" />, props.onYeniSohbet)}
          <span
            className="mt-auto grid size-8 place-items-center"
            title={props.cevrimici ? t("status.connected") : t("status.offline")}
          >
            <span className={`size-2 rounded-full ${props.cevrimici ? "bg-accent" : "bg-faint"}`} />
          </span>
        </nav>
      </div>

      {/* alt durum cubugu: yalniz durum bilgisi */}
      <footer className="flex h-[30px] shrink-0 items-center justify-between gap-4 border-t border-border bg-surface px-3 text-[10.5px] text-faint">
        <div className="flex min-w-0 items-center gap-3">{props.durumSol}</div>
        <div className="flex shrink-0 items-center gap-3">{props.durumSag}</div>
      </footer>
    </div>
  );
}
