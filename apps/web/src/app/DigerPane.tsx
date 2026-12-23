// app/DigerPane.tsx - gruplu panelerde "diger" uygulama icerikleri (onizleme, oturumlar, modeller, api, profil, loglar, ayarlar).
import type { ReactNode } from "react";
import { Button } from "monocolor/react";
import { FolderOpenIcon, ImageIcon } from "monocolor/react";
import type { Mesaj, ModelSatir, ThreadSatir } from "../api";
import type { Dil } from "../i18n";
import { LogsView } from "../logs";
import { SessionsView } from "../sessions";
import { ApiTab } from "../tabs/ApiTab";
import { ModelsTab } from "../tabs/ModelsTab";
import { PreviewTab } from "../tabs/PreviewTab";
import { ProfileTab } from "../tabs/ProfileTab";
import type { GrupPaneTuru } from "../tabs/GrupTab";
import { SURUM } from "./yardimci";

export function DigerPane(props: {
  tur: GrupPaneTuru;
  t: (k: string) => string;
  dil: Dil;
  gateway: string;
  model: string;
  modeller: ModelSatir[];
  onModel: (ref: string) => void;
  onYenile: () => void;
  acik: boolean;
  onizlemeDosyalar: { path: string; ad: string }[];
  aktifOnizlemePath: string;
  onOpenFiles: () => void;
  onOpenEditor: (path: string) => void;
  onOpenStudioFile: (path: string) => void;
  threads: ThreadSatir[];
  arsiv: boolean;
  onArsiv: (v: boolean) => void;
  onSohbetAc: (id: string) => void;
  onYeniSohbet: () => void;
  onOturumSil: (id: string) => void;
  onOturumGeriAl: (id: string) => void;
  isim: string;
  onIsim: (v: string) => void;
  avatar: string;
  onAvatar: (v: string) => void;
  olaylar: string[];
  bilgi: string;
  why: { mesajlar: Mesaj[]; index: number } | null;
  onWhyKapat: () => void;
  onOlaylariTemizle: () => void;
  logSekme: "etkinlik" | "gelistirici";
  onLogSekme: (s: "etkinlik" | "gelistirici") => void;
  ayarlarIcerik: ReactNode;
}) {
  const {
    t,
    dil,
    gateway,
    model,
    modeller,
    acik,
    onizlemeDosyalar,
    aktifOnizlemePath,
    threads,
    arsiv,
    isim,
    avatar,
    olaylar,
    bilgi,
    why,
    logSekme,
  } = props;
  const tur = props.tur;
  if (tur === "preview") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {onizlemeDosyalar.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <ImageIcon size="lg" className="text-faint" />
            <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("preview.noFiles")}</p>
            <Button variant="primary" size="sm" className="gap-1.5" onClick={props.onOpenFiles}>
              <FolderOpenIcon size="sm" />
              <span>{t("preview.openFiles")}</span>
            </Button>
          </div>
        ) : (
          onizlemeDosyalar.map((f) => (
            <div
              key={f.path}
              className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${f.path === aktifOnizlemePath ? "flex" : "hidden"}`}
            >
              <PreviewTab t={t} path={f.path} onEdit={props.onOpenEditor} onStudio={props.onOpenStudioFile} />
            </div>
          ))
        )}
      </div>
    );
  }
  if (tur === "sessions") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <SessionsView
          threads={threads}
          arsiv={arsiv}
          onArsiv={props.onArsiv}
          onOpen={props.onSohbetAc}
          onNew={props.onYeniSohbet}
          onDelete={props.onOturumSil}
          onRestore={props.onOturumGeriAl}
          t={t}
        />
      </div>
    );
  }
  if (tur === "models") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ModelsTab
          gateway={gateway}
          modeller={modeller}
          model={model}
          onModel={props.onModel}
          onChanged={props.onYenile}
          t={t}
        />
      </div>
    );
  }
  if (tur === "api") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ApiTab gateway={gateway} acik={acik} t={t} />
      </div>
    );
  }
  if (tur === "profile") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ProfileTab
          name={isim}
          onName={props.onIsim}
          avatar={avatar}
          onAvatar={props.onAvatar}
          lang={dil}
          gateway={gateway}
          version={SURUM}
          sessions={threads.length}
          messages={threads.reduce((a, x) => a + x.count, 0)}
          models={modeller.length}
          t={t}
        />
      </div>
    );
  }
  if (tur === "logs") {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <LogsView
          olaylar={olaylar}
          bilgi={bilgi}
          why={why}
          onCloseWhy={props.onWhyKapat}
          onClear={props.onOlaylariTemizle}
          sekme={logSekme}
          onSekme={props.onLogSekme}
          t={t}
        />
      </div>
    );
  }
  if (tur === "settings") {
    return <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{props.ayarlarIcerik}</div>;
  }
  return null;
}
