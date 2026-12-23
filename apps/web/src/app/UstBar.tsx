// app/UstBar.tsx - aktif dis sekmeye ozel arac cubugu (sohbet, dosyalar, editor, tarayici, loglar...).
import type { Dispatch, ReactNode, SetStateAction } from "react";
import {
  BookOpenIcon,
  Button,
  CpuIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  GlobeIcon,
  Grid2x2Icon,
  IconButton,
  ImageIcon,
  KeyIcon,
  MessageSquareIcon,
  PanelLeftIcon,
  PlusIcon,
  RotateCwIcon,
  SaveIcon,
  SettingsIcon,
  TrashIcon,
  UserIcon,
} from "monocolor/react";
import type { ModelSatir } from "../api";
import { MAKS_PANE } from "../pane-grid";
import { Segmented } from "../ui";
import { gelistiriciModu } from "../win";
import { IcSekmeCubugu } from "../shell/IcSekmeCubugu";
import type { Sekme } from "../tabs";
import { hostOf, type TarayiciSekme } from "./yardimci";

export function UstBar(props: {
  aktifSekme: Sekme;
  t: (k: string) => string;
  sekmeler: Sekme[];
  threads: { id: string; title?: string; count: number }[];
  sekmeAc: (tur: Sekme["tur"], ek?: Partial<Sekme>) => string;
  yeniSohbet: () => void;
  kokDizin: string;
  editorDosyalar: { path: string; ad: string }[];
  aktifEditorPath: string;
  kirliDosyalar: Record<string, boolean>;
  setAktifEditorPath: (p: string) => void;
  editorDosyaKapat: (path: string) => void;
  onizlemeDosyalar: { path: string; ad: string }[];
  aktifOnizlemePath: string;
  setAktifOnizlemePath: (p: string) => void;
  onizlemeDosyaKapat: (path: string) => void;
  tarayiciSekmeler: TarayiciSekme[];
  aktifTarayiciId: string;
  setAktifTarayiciId: (id: string) => void;
  tarayiciKapat: (id: string) => void;
  tarayiciYeni: () => void;
  setTarayiciMenu: Dispatch<SetStateAction<{ tip: "tab" | "pane"; x: number; y: number; tabId: string; paneId?: string } | null>>;
  tarayiciSekmeBirlestir: (from: string, to: string) => void;
  tarayiciPaneTasi: (tabId: string, paneId: string, hedefTabId: string) => void;
  tarayiciBol: (tabId: string) => void;
  olaylar: string[];
  logSekme: "etkinlik" | "gelistirici";
  setLogSekme: (s: "etkinlik" | "gelistirici") => void;
  setOlaylar: Dispatch<SetStateAction<string[]>>;
  modeller: ModelSatir[];
}) {
  const {
    aktifSekme,
    t,
    sekmeler,
    threads,
    sekmeAc,
    yeniSohbet,
    kokDizin,
    editorDosyalar,
    aktifEditorPath,
    kirliDosyalar,
    setAktifEditorPath,
    editorDosyaKapat,
    onizlemeDosyalar,
    aktifOnizlemePath,
    setAktifOnizlemePath,
    onizlemeDosyaKapat,
    tarayiciSekmeler,
    aktifTarayiciId,
    setAktifTarayiciId,
    tarayiciKapat,
    tarayiciYeni,
    setTarayiciMenu,
    tarayiciSekmeBirlestir,
    tarayiciPaneTasi,
    tarayiciBol,
    olaylar,
    logSekme,
    setLogSekme,
    setOlaylar,
    modeller,
  } = props;
  let ustBar: ReactNode = null;
  if (aktifSekme.tur === "chat") {
    ustBar = (
      <>
        <IconButton
          label={t("tab.sessions")}
          size="sm"
          variant="ghost"
          aria-pressed={sekmeler.some((x) => x.tur === "sessions")}
          className={`size-7 shrink-0 ${sekmeler.some((x) => x.tur === "sessions") ? "bg-surface-2 text-text" : ""}`}
          onClick={() => sekmeAc("sessions")}
        >
          <PanelLeftIcon size="sm" />
        </IconButton>
        <span className="h-4 w-px shrink-0 bg-border" />
        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-text">
          {threads.find((x) => x.id === aktifSekme.threadId)?.title || t("cmd.newChat")}
        </span>
        <IconButton label={t("cmd.newChat")} size="sm" variant="ghost" className="size-7 shrink-0" onClick={yeniSohbet}>
          <PlusIcon size="sm" />
        </IconButton>
      </>
    );
  } else if (aktifSekme.tur === "sessions") {
    ustBar = (
      <>
        <MessageSquareIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[12px] font-medium text-text">{t("tab.sessions")}</span>
        <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-faint">{threads.length}</span>
        <span className="flex-1" />
      </>
    );
  } else if (aktifSekme.tur === "group") {
    ustBar = null;
  } else if (aktifSekme.tur === "files") {
    ustBar = (
      <>
        <FolderIcon size="xs" className="shrink-0 text-faint" />
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">
          {kokDizin || t("files.chooseHint")}
        </span>
        <IconButton
          label={t("files.choose")}
          size="sm"
          variant="ghost"
          className="size-7 shrink-0"
          onClick={() => window.dispatchEvent(new Event("sakai:files-choose"))}
        >
          <FolderOpenIcon size="sm" />
        </IconButton>
        <IconButton
          label={t("ide.refresh")}
          size="sm"
          variant="ghost"
          className="size-7 shrink-0"
          onClick={() => window.dispatchEvent(new Event("sakai:files-refresh"))}
        >
          <RotateCwIcon size="sm" />
        </IconButton>
        <IconButton
          label={t("files.new")}
          size="sm"
          variant="ghost"
          className="size-7 shrink-0"
          onClick={() => window.dispatchEvent(new Event("sakai:files-new"))}
        >
          <PlusIcon size="sm" />
        </IconButton>
        <IconButton
          label={t("files.newFolder")}
          size="sm"
          variant="ghost"
          className="size-7 shrink-0"
          onClick={() => window.dispatchEvent(new Event("sakai:files-new-folder"))}
        >
          <FolderPlusIcon size="sm" />
        </IconButton>
      </>
    );
  } else if (aktifSekme.tur === "editor") {
    const kirli = Boolean(aktifEditorPath && kirliDosyalar[aktifEditorPath]);
    ustBar = (
      <>
        <IcSekmeCubugu
          ikon={<FileIcon size="xs" />}
          sekmeler={editorDosyalar.map((f) => ({
            id: f.path,
            etiket: f.ad,
            kirli: Boolean(kirliDosyalar[f.path]),
            title: f.path,
          }))}
          aktifId={aktifEditorPath}
          onSec={setAktifEditorPath}
          onKapat={editorDosyaKapat}
          kapatEtiket={t("action.close")}
        />
        {aktifEditorPath && (
          <Button
            variant={kirli ? "secondary" : "ghost"}
            size="sm"
            className="h-7 shrink-0 gap-1.5 text-[11px]"
            disabled={!kirli}
            onClick={() => window.dispatchEvent(new CustomEvent("sakai:editor-save", { detail: aktifEditorPath }))}
          >
            <SaveIcon size="xs" />
            <span>{t("action.save")}</span>
          </Button>
        )}
      </>
    );
  } else if (aktifSekme.tur === "terminal") {
    ustBar = <div id="sakai-terminal-ust" className="flex min-w-0 flex-1 items-center" />;
  } else if (aktifSekme.tur === "preview") {
    ustBar = (
      <IcSekmeCubugu
        ikon={<ImageIcon size="xs" />}
        sekmeler={onizlemeDosyalar.map((f) => ({ id: f.path, etiket: f.ad, title: f.path }))}
        aktifId={aktifOnizlemePath}
        onSec={setAktifOnizlemePath}
        onKapat={onizlemeDosyaKapat}
        kapatEtiket={t("action.close")}
      />
    );
  } else if (aktifSekme.tur === "studio") {
    ustBar = <div id="sakai-studio-ust" className="flex min-w-0 flex-1 items-center" />;
  } else if (aktifSekme.tur === "browser") {
    const aktifBrowserTab = tarayiciSekmeler.find((x) => x.id === aktifTarayiciId);
    ustBar = (
      <IcSekmeCubugu
        ikon={<GlobeIcon size="xs" />}
        sekmeler={tarayiciSekmeler.map((tb) => {
          const p = tb.panes.find((x) => x.id === tb.aktifPaneId) ?? tb.panes[0];
          return {
            id: tb.id,
            etiket: p?.ad || (p?.url ? hostOf(p.url) : t("tab.newBrowser")),
            title: p?.url || t("tab.newBrowser"),
          };
        })}
        aktifId={aktifTarayiciId}
        onSec={setAktifTarayiciId}
        onKapat={tarayiciKapat}
        onEkle={tarayiciYeni}
        kapatEtiket={t("action.close")}
        ekleEtiket={t("tab.newBrowser")}
        onSagTik={(id, x, y) => setTarayiciMenu({ tip: "tab", x, y, tabId: id })}
        onTasi={(from, to) => tarayiciSekmeBirlestir(from, to)}
        onBirak={(hedefId, e) => {
          const paneVeri = e.dataTransfer.getData("text/sakai-pane");
          if (paneVeri) {
            try {
              const d = JSON.parse(paneVeri) as { tabId?: string; paneId?: string };
              if (d.tabId && d.paneId && d.tabId !== hedefId) tarayiciPaneTasi(d.tabId, d.paneId, hedefId);
            } catch {
              /* */
            }
            return;
          }
          const tabKaynak = e.dataTransfer.getData("text/sakai-inner-tab");
          if (tabKaynak && tabKaynak !== hedefId) tarayiciSekmeBirlestir(tabKaynak, hedefId);
        }}
        ekstra={
          <IconButton
            label={t("browser.split")}
            size="sm"
            variant="ghost"
            disabled={!aktifBrowserTab || aktifBrowserTab.panes.length >= MAKS_PANE}
            className="size-7 shrink-0"
            onClick={() => tarayiciBol(aktifTarayiciId)}
          >
            <Grid2x2Icon size="sm" />
          </IconButton>
        }
      />
    );
  } else if (aktifSekme.tur === "logs") {
    ustBar = (
      <>
        <span className="shrink-0 text-[12px] font-medium text-text">{t("tab.logs")}</span>
        <span className="font-mono text-[10.5px] tabular-nums text-faint">{olaylar.length}</span>
        <span className="flex-1" />
        {gelistiriciModu() && (
          <Segmented
            size="sm"
            value={logSekme}
            options={[
              { value: "etkinlik" as const, label: t("logs.tab.activity") },
              { value: "gelistirici" as const, label: t("logs.tab.dev") },
            ]}
            onChange={setLogSekme}
          />
        )}
        {(!gelistiriciModu() || logSekme === "etkinlik") && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 shrink-0 gap-1.5 text-[11px] text-muted hover:text-text"
            onClick={() => setOlaylar([])}
          >
            <TrashIcon size="xs" />
            <span>{t("action.clear")}</span>
          </Button>
        )}
      </>
    );
  } else if (aktifSekme.tur === "models") {
    ustBar = (
      <>
        <CpuIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[12px] font-medium text-text">{t("tab.models")}</span>
        <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-faint">{modeller.length}</span>
        <span className="flex-1" />
      </>
    );
  } else if (aktifSekme.tur === "api") {
    ustBar = (
      <>
        <KeyIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[12px] font-medium text-text">{t("tab.api")}</span>
        <span className="flex-1" />
      </>
    );
  } else if (aktifSekme.tur === "profile") {
    ustBar = (
      <>
        <UserIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[12px] font-medium text-text">{t("tab.profile")}</span>
        <span className="flex-1" />
      </>
    );
  } else if (aktifSekme.tur === "docs") {
    ustBar = (
      <>
        <BookOpenIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[12px] font-medium text-text">{t("tab.docs")}</span>
        <span className="flex-1" />
      </>
    );
  } else if (aktifSekme.tur === "settings") {
    ustBar = (
      <>
        <SettingsIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[12px] font-medium text-text">{t("tab.settings")}</span>
        <span className="flex-1" />
      </>
    );
  } else {
    ustBar = null;
  }

  return ustBar;
}
