// app/AyarlarGorunumu.tsx - ayarlar ekrani: solda bolumler, sagda SettingsView + temalar.
import type { ReactNode } from "react";
import type { Dil } from "../i18n";
import type { Onay } from "../info";
import { SettingsView, type AyarBolum } from "../settings";
import type { Tema } from "../theme";
import { ThemesView } from "../themes";
import type { ShellDef } from "../win";

const BOLUMLER: [AyarBolum, string][] = [
  ["general", "settings.general"],
  ["appearance", "theme.title"],
  ["advanced", "settings.advanced"],
];

export function AyarlarGorunumu(props: {
  t: (k: string) => string;
  ayarBolum: AyarBolum;
  onAyarBolum: (b: AyarBolum) => void;
  gateway: string;
  onGateway: (v: string) => void;
  dil: Dil;
  onDil: (d: Dil) => void;
  ai: boolean;
  onAi: (v: boolean) => void;
  shell: string;
  shells: ShellDef[];
  onShell: (v: string) => void;
  surum: string;
  onKurulumTekrar: () => void;
  temalar: Tema[];
  aktifTema: Tema;
  onTemaSec: (id: string) => void;
  onTemaKaydet: (tema: Tema) => void;
  onTemaSil: (id: string) => void;
  onOnay: (o: Onay | null) => void;
}) {
  const { t } = props;
  let temalarIcerik: ReactNode = (
    <ThemesView
      temalar={props.temalar}
      aktifId={props.aktifTema.id}
      duzenle
      onSec={props.onTemaSec}
      onKaydet={props.onTemaKaydet}
      onSil={(id) =>
        props.onOnay({
          baslik: t("theme.deleteAsk"),
          onay: t("theme.delete"),
          tehlike: true,
          onYes: () => props.onTemaSil(id),
        })
      }
      t={t}
    />
  );
  return (
    <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
      <aside className="flex w-[200px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border bg-surface p-3">
        <span className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
          {t("settings.title")}
        </span>
        {BOLUMLER.map(([bolum, anahtar]) => {
          const secili = props.ayarBolum === bolum;
          return (
            <button
              key={bolum}
              type="button"
              onClick={() => props.onAyarBolum(bolum)}
              className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] transition-colors ${
                secili ? "bg-surface-2 font-medium text-text" : "text-muted hover:bg-surface-2 hover:text-text"
              }`}
            >
              <span className={`size-1.5 shrink-0 rounded-full ${secili ? "bg-accent" : "bg-border"}`} />
              {t(anahtar)}
            </button>
          );
        })}
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <SettingsView
          gateway={props.gateway}
          onGateway={props.onGateway}
          lang={props.dil}
          onLang={props.onDil}
          ai={props.ai}
          onAi={props.onAi}
          shell={props.shell}
          shells={props.shells}
          onShell={props.onShell}
          version={props.surum}
          bolum={props.ayarBolum}
          onReplayWelcome={props.onKurulumTekrar}
          themes={temalarIcerik}
          t={t}
        />
      </div>
    </div>
  );
}
