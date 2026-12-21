// shell/Workbench.tsx - VS Code benzeri sade kabuk: ust bar, uygulama rayi,
// uygulamaya gore degisen sol/sag paneller, ana icerik ve alt durum cubugu.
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
  MenuSeparator,
  MenuTrigger,
  MessageSquareIcon,
  PaletteIcon,
  PanelBottomIcon,
  PanelLeftIcon,
  PanelRightIcon,
  SettingsIcon,
  XIcon,
} from "monocolor/react";
import { Wordmark } from "../icons";
import { PencereKontrol } from "./PencereKontrol";

export type Uygulama = "chat" | "ide" | "studio" | "browser" | "logs" | "settings";

export function YanBaslik({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-9 shrink-0 items-center border-b border-border px-3 text-[10px] font-semibold uppercase tracking-wider text-faint">
      {children}
    </div>
  );
}

export function InfoSatir({ etiket, deger }: { etiket: string; deger: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <span className="shrink-0 text-[10.5px] uppercase tracking-wider text-faint">{etiket}</span>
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
  onAktif: (u: Uygulama) => void;
  ustBar: ReactNode;
  sol: ReactNode;
  sag: ReactNode;
  solAcik: boolean;
  sagAcik: boolean;
  onSolAcik: () => void;
  onSagAcik: () => void;
  icerik: ReactNode;
  altAcik: boolean;
  altBaslik: string;
  altEylemler?: ReactNode;
  altIcerik: ReactNode;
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

  return (
    <div className="flex h-screen w-screen cursor-default flex-col overflow-hidden bg-bg text-text">
      {/* ust bar: solda Sakai butonu, ortada uygulamaya gore degisen alan, sagda paneller + pencere kontrolleri */}
      <header className="relative flex h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 [-webkit-app-region:drag]">
        <div className="flex shrink-0 items-center [-webkit-app-region:no-drag]">
          <Menu open={menuAcik} onOpenChange={setMenuAcik}>
            <MenuTrigger asChild>
              <button
                type="button"
                className="flex items-center rounded-md px-1.5 py-1 text-text transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                title={t("shell.commands")}
              >
                <Wordmark width={74} />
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

        <div className="pointer-events-auto absolute left-1/2 top-1/2 flex h-8 min-w-0 max-w-[calc(100vw-320px)] -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-lg border border-border bg-bg-2 px-1.5 [-webkit-app-region:no-drag]">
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
          <span className="mx-1 h-4 w-px bg-border" />
          <PencereKontrol t={t} />
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1">
        {/* uygulama rayi */}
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
          <aside className="flex w-60 shrink-0 flex-col overflow-hidden border-r border-border bg-surface">
            {props.sol}
          </aside>
        )}

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">{props.icerik}</main>

          {/* alt panel (orn. terminal): sadece orta alanin altinda, yan panelleri etkilemez */}
          {props.altAcik && (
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
            className={`${props.altAcik ? "flex" : "hidden"} shrink-0 flex-col overflow-hidden border-t border-border bg-bg`}
            style={{ height: altYuk }}
          >
            <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border bg-surface px-2.5">
              <PanelBottomIcon size="xs" className="shrink-0 text-faint" />
              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-faint">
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
          <aside className="flex w-64 shrink-0 flex-col overflow-hidden border-l border-border bg-surface">
            {props.sag}
          </aside>
        )}
      </div>

      {/* alt durum cubugu: uygulamaya gore degisir */}
      <footer className="flex h-6 shrink-0 items-center justify-between gap-3 border-t border-border bg-surface px-2.5 text-[10.5px] text-faint">
        <div className="flex min-w-0 items-center gap-3">{props.durumSol}</div>
        <div className="flex shrink-0 items-center gap-3">{props.durumSag}</div>
      </footer>
    </div>
  );
}

// Re-export the logo-menu icon shortcuts so app.tsx menu items stay in one place.
export { CommandIcon, HistoryIcon, SettingsIcon };
