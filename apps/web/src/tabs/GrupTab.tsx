// tabs/GrupTab.tsx - calisma grubu: bir dis sekme icinde 1-12 uygulama panesi (lego mantigi).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  BookOpenIcon,
  ChevronDownIcon,
  CpuIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  GlobeIcon,
  GripVerticalIcon,
  HistoryIcon,
  ImageIcon,
  KeyIcon,
  LayoutGridIcon,
  LayoutListIcon,
  MessageSquareIcon,
  PaletteIcon,
  PlusIcon,
  SettingsIcon,
  TerminalIcon,
  UserIcon,
  VideoIcon,
  XIcon,
} from "monocolor/react";
import type { ChatAyar } from "../chat";
import { ChatPane } from "../chat";
import type { Mesaj, ModelSatir } from "../api";
import type { Dil } from "../i18n";
import { FilesTab } from "./FilesTab";
import { EditorTab } from "./EditorTab";
import { TerminalTab } from "./TerminalTab";
import { DocsTab } from "./DocsTab";
import { CaptureTab } from "./CaptureTab";
import { StudioView } from "../studio";
import { BrowserView } from "../browser";
import { IcSekmeCubugu } from "../shell/IcSekmeCubugu";
import { MAKS_PANE, slotGecerli, yerlesimNormalle, type PaneSlot } from "../pane-grid";
import {
  DUZEN_MIN,
  DUZEN_TOPLAM,
  duzenDogrula,
  duzenDugumAl,
  duzenGeometri,
  duzenOranAyarla,
  duzenPaneEkle,
  duzenPaneKaldir,
  duzenPaneYerDegistir,
  duzenPanelleri,
  slotlardanDuzen,
  type Duzen,
} from "../workbench-duzen";
import { terminalTasi } from "../terminal-sessions";
import { aiKapsamOdakAyarla } from "../ai-scope";
import { PaneKabuk } from "./pane-kabuk";
import { Btn } from "../ui";
import { ustKatmanAyarla } from "../overlay-layer";

export type GrupPaneTuru =
  | "files"
  | "editor"
  | "terminal"
  | "chat"
  | "browser"
  | "capture"
  | "docs"
  | "studio"
  | "preview"
  | "sessions"
  | "models"
  | "api"
  | "profile"
  | "logs"
  | "settings"
  | "empty";

export type PaneTab = { id: string; tur: GrupPaneTuru; threadId?: string };

export type GrupPane = {
  id: string;
  tur: GrupPaneTuru;
  threadId?: string;
  slot?: PaneSlot;
  /** Pane icindeki uygulama sekmeleri; yoksa tek implicit sekme pane.id/pane.tur. */
  tabs?: PaneTab[];
  aktifTabId?: string;
};

export function paneTablar(pane: GrupPane): PaneTab[] {
  if (pane.tabs?.length) return pane.tabs;
  return [{ id: pane.id, tur: pane.tur, ...(pane.threadId ? { threadId: pane.threadId } : {}) }];
}

export function paneAktifTab(pane: GrupPane): PaneTab {
  const tabs = paneTablar(pane);
  return tabs.find((t) => t.id === pane.aktifTabId) ?? tabs[0]!;
}

type IlkPane = {
  id: string;
  tur: string;
  threadId?: string;
  slot?: PaneSlot;
  tabs?: { id: string; tur: string; threadId?: string }[];
  aktifTabId?: string;
};

const PANE_TURLERI: GrupPaneTuru[] = [
  "files",
  "editor",
  "terminal",
  "chat",
  "browser",
  "capture",
  "docs",
  "studio",
  "preview",
  "sessions",
  "models",
  "api",
  "profile",
  "logs",
  "settings",
];

const DIGER_PANE_TURLERI: GrupPaneTuru[] = ["preview", "sessions", "models", "api", "profile", "logs", "settings"];
const BIRLESIK_PANE_TURLERI: GrupPaneTuru[] = ["files", "editor", "terminal", "studio", "browser"];

export function grupPaneGecerliMi(tur: string): tur is GrupPaneTuru {
  return tur === "empty" || (PANE_TURLERI as string[]).includes(tur);
}

export function yeniGrupPaneId(): string {
  return `gp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function paneIkon(tur: GrupPaneTuru): ReactNode {
  if (tur === "empty") return <PlusIcon size="xs" />;
  if (tur === "files") return <FolderIcon size="xs" />;
  if (tur === "editor") return <FileIcon size="xs" />;
  if (tur === "terminal") return <TerminalIcon size="xs" />;
  if (tur === "chat") return <MessageSquareIcon size="xs" />;
  if (tur === "browser") return <GlobeIcon size="xs" />;
  if (tur === "capture") return <VideoIcon size="xs" />;
  if (tur === "studio") return <PaletteIcon size="xs" />;
  if (tur === "preview") return <ImageIcon size="xs" />;
  if (tur === "sessions") return <LayoutListIcon size="xs" />;
  if (tur === "models") return <CpuIcon size="xs" />;
  if (tur === "api") return <KeyIcon size="xs" />;
  if (tur === "profile") return <UserIcon size="xs" />;
  if (tur === "logs") return <HistoryIcon size="xs" />;
  if (tur === "settings") return <SettingsIcon size="xs" />;
  return <BookOpenIcon size="xs" />;
}

export function paneEtiket(tur: GrupPaneTuru, t: (k: string) => string): string {
  if (tur === "empty") return t("grup.emptyPane");
  if (tur === "files") return t("tab.files");
  if (tur === "editor") return t("tab.editor");
  if (tur === "terminal") return t("tab.terminal");
  if (tur === "chat") return t("tab.chat");
  if (tur === "browser") return t("tab.browser");
  if (tur === "capture") return t("tab.capture");
  if (tur === "studio") return t("tab.studio");
  if (tur === "preview") return t("tab.preview");
  if (tur === "sessions") return t("tab.sessions");
  if (tur === "models") return t("tab.models");
  if (tur === "api") return t("tab.api");
  if (tur === "profile") return t("tab.profile");
  if (tur === "logs") return t("tab.logs");
  if (tur === "settings") return t("tab.settings");
  return t("tab.docs");
}

function paneAciklama(tur: GrupPaneTuru, t: (k: string) => string): string {
  if (tur === "empty") return t("grup.pickApp");
  if (tur === "files") return t("home.hint.files");
  if (tur === "editor") return t("editor.empty");
  if (tur === "terminal") return t("home.hint.terminal");
  if (tur === "chat") return t("home.hint.chat");
  if (tur === "browser") return t("home.hint.browser");
  if (tur === "capture") return t("capture.hint");
  if (tur === "studio") return t("home.hint.studio");
  if (tur === "preview") return t("preview.noFiles");
  if (tur === "sessions") return t("tab.sessions");
  if (tur === "models") return t("home.hint.models");
  if (tur === "api") return t("api.local");
  if (tur === "profile") return t("tab.profile");
  if (tur === "logs") return t("home.hint.logs");
  if (tur === "settings") return t("home.hint.settings");
  return t("home.hint.docs");
}

function EditorPane(props: {
  t: (k: string) => string;
  aktif: boolean;
  istek: { path: string; n: number } | null;
  baslik?: ReactNode;
  kapat?: ReactNode;
  onOpenFiles?: () => void;
}) {
  const { t } = props;
  const [dosyalar, setDosyalar] = useState<{ path: string; ad: string }[]>(() => {
    if (!props.istek) return [];
    const path = props.istek.path;
    return [{ path, ad: path.split("/").pop() ?? path }];
  });
  const [aktifPath, setAktifPath] = useState(() => props.istek?.path ?? "");
  const [kirli, setKirli] = useState<Record<string, boolean>>({});
  const [silOnay, setSilOnay] = useState<string | null>(null);
  const sonIstek = useRef(props.istek?.n ?? 0);

  useEffect(() => {
    if (!props.istek || props.istek.n === sonIstek.current) return;
    sonIstek.current = props.istek.n;
    const path = props.istek.path;
    const ad = path.split("/").pop() ?? path;
    setDosyalar((l) => (l.some((f) => f.path === path) ? l : [...l, { path, ad }]));
    setAktifPath(path);
  }, [props.istek]);

  useEffect(() => {
    if (!dosyalar.length) {
      if (aktifPath) setAktifPath("");
      return;
    }
    if (!dosyalar.some((f) => f.path === aktifPath)) {
      setAktifPath(dosyalar[dosyalar.length - 1]!.path);
    }
  }, [dosyalar, aktifPath]);

  function kapatZorla(path: string) {
    setDosyalar((l) => l.filter((f) => f.path !== path));
    setKirli((eski) => {
      if (!eski[path]) return eski;
      const yeni = { ...eski };
      delete yeni[path];
      return yeni;
    });
  }

  function kapat(path: string) {
    if (kirli[path]) setSilOnay(path);
    else kapatZorla(path);
  }

  return (
    <PaneKabuk
      baslik={props.baslik}
      kapat={props.kapat}
      arac={
        dosyalar.length > 0 ? (
          <IcSekmeCubugu
            sekmeler={dosyalar.map((f) => ({ id: f.path, etiket: f.ad, kirli: Boolean(kirli[f.path]), title: f.path }))}
            aktifId={aktifPath}
            onSec={setAktifPath}
            onKapat={kapat}
            kapatEtiket={t("action.close")}
          />
        ) : (
          <span className="text-[10.5px] font-medium text-muted">{t("tab.editor")}</span>
        )
      }
      icerik={
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {dosyalar.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <span className="grid size-11 place-items-center rounded-xl border border-border bg-surface text-faint">
                <FileIcon size="lg" />
              </span>
              <p className="max-w-[300px] text-[12px] leading-relaxed text-muted">{t("editor.empty")}</p>
              {props.onOpenFiles && (
                <Btn variant="default" size="sm" onClick={props.onOpenFiles}>
                  <FolderOpenIcon size="sm" />
                  <span>{t("editor.openFiles")}</span>
                </Btn>
              )}
            </div>
          ) : (
            dosyalar.map((f) => (
              <div
                key={f.path}
                className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${f.path === aktifPath ? "flex" : "hidden"}`}
              >
                <EditorTab
                  t={t}
                  path={f.path}
                  aktif={props.aktif && f.path === aktifPath}
                  onDirty={(p, d) =>
                    setKirli((eski) => {
                      if (Boolean(eski[p]) === d) return eski;
                      const yeni = { ...eski };
                      if (d) yeni[p] = true;
                      else delete yeni[p];
                      return yeni;
                    })
                  }
                />
              </div>
            ))
          )}
          {silOnay && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-black-1/60 p-3">
              <div className="flex w-full max-w-[260px] flex-col gap-2.5 rounded-lg border border-border bg-surface p-3">
                <p className="text-[12px] text-text">{t("ide.unsaved")}</p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSilOnay(null)}
                    className="h-7 rounded-md px-2 text-[11px] text-muted hover:bg-surface-2 hover:text-text"
                  >
                    {t("action.cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const p = silOnay;
                      setSilOnay(null);
                      if (p) kapatZorla(p);
                    }}
                    className="h-7 rounded-md border border-border bg-surface-2 px-2 text-[11px] text-text hover:bg-surface"
                  >
                    {t("action.close")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}

function ChatGrupPane(props: {
  t: (k: string) => string;
  gateway: string;
  ayar: ChatAyar;
  modeller: ModelSatir[];
  onModel: (ref: string) => void;
  onEvent: (line: string) => void;
  onInfo: (v: string) => void;
  onPick: (v: string) => void;
  onWhy: (mesajlar: Mesaj[], index: number) => void;
  onOpenLog: () => void;
  onThreads: () => void;
  ilkThreadId?: string;
  onThreadId?: (id: string) => void;
}) {
  const [threadId, setThreadId] = useState(props.ilkThreadId ?? "");
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <ChatPane
        gateway={props.gateway}
        threadId={threadId}
        ayar={props.ayar}
        t={props.t}
        onThread={(id) => {
          setThreadId(id);
          props.onThreadId?.(id);
          props.onThreads();
        }}
        onThreads={props.onThreads}
        onPick={props.onPick}
        onEvent={props.onEvent}
        onInfo={props.onInfo}
        onWhy={props.onWhy}
        onOpenLog={props.onOpenLog}
        modeller={props.modeller}
        onModel={props.onModel}
      />
    </div>
  );
}

function BrowserGrupPane(props: {
  paneId: string;
  t: (k: string) => string;
  aktif: boolean;
  onOdak: () => void;
  baslik?: ReactNode;
  kapat?: ReactNode;
  istek?: { url: string; n: number } | null;
}) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (props.istek?.url) setUrl(props.istek.url);
  }, [props.istek?.n, props.istek?.url]);
  const aracId = `gp-browser-${props.paneId}`;
  return (
    <PaneKabuk
      baslik={props.baslik}
      kapat={props.kapat}
      arac={<div id={aracId} className="flex min-w-0 flex-1 items-center" />}
      icerik={
        <BrowserView
          id={`gp-${props.paneId}`}
          url={url}
          aktif={props.aktif}
          onOdak={props.onOdak}
          onUrl={(u) => setUrl(u)}
          onYeniSekme={(u) => setUrl(u)}
          t={props.t}
          gomulu
          ustHedefId={aracId}
        />
      }
    />
  );
}

export function GrupTab(props: {
  tabId: string;
  ilkPaneler?: IlkPane[];
  aktif: boolean;
  paneleriKaydet: (panes: IlkPane[]) => void;
  t: (k: string) => string;
  dil: Dil;
  gateway: string;
  shells: { id: string; ad: string }[];
  shell: string;
  onShell: (v: string) => void;
  ayar: ChatAyar;
  modeller: ModelSatir[];
  model: string;
  onModel: (ref: string) => void;
  olay: (line: string) => void;
  bilgiAyarla: (v: string) => void;
  secilenModelAyarla: (v: string) => void;
  threadlerYukle: () => void;
  openLogs: () => void;
  onOpenFiles?: () => void;
  whyAyarla: (v: { mesajlar: Mesaj[]; index: number } | null) => void;
  kokDizin?: string;
  onKok?: (k: string) => void;
  digerPane?: (tur: GrupPaneTuru) => ReactNode;
  ilkDuzen?: Duzen;
  duzeniKaydet: (duzen: Duzen | null) => void;
  bosUst?: ReactNode;
}) {
  const { t } = props;
  const [paneler, setPaneler] = useState<GrupPane[]>(() => {
    const ham = (props.ilkPaneler ?? [])
      .filter((p) => grupPaneGecerliMi(p.tur))
      .map((p) => {
        const pane: GrupPane = { id: p.id, tur: p.tur as GrupPaneTuru };
        if (p.threadId) pane.threadId = p.threadId;
        if (slotGecerli(p.slot)) pane.slot = { ...p.slot };
        if (Array.isArray(p.tabs)) {
          const tabs: PaneTab[] = p.tabs
            .filter((t) => t && typeof t.id === "string" && grupPaneGecerliMi(String(t.tur)) && t.tur !== "empty")
            .map((t) => ({ id: t.id, tur: t.tur as GrupPaneTuru, ...(t.threadId ? { threadId: t.threadId } : {}) }));
          if (tabs.length) {
            const aktif = tabs.find((t) => t.id === p.aktifTabId) ?? tabs[0]!;
            pane.tabs = tabs;
            pane.aktifTabId = aktif.id;
            pane.tur = aktif.tur;
            if (aktif.threadId) pane.threadId = aktif.threadId;
          }
        }
        return pane;
      });
    if (!ham.length) return [];
    const slots = yerlesimNormalle(ham.map((p) => p.slot));
    return ham.map((p, i) => ({ ...p, slot: slots[i]! }));
  });
  const [duzen, setDuzen] = useState<Duzen>(() => {
    if (!paneler.length) return { tip: "pane", paneId: "" };
    const idler = new Set(paneler.map((p) => p.id));
    const kayitli = duzenDogrula(props.ilkDuzen, idler);
    if (kayitli) return kayitli;
    return (
      slotlardanDuzen(paneler.map((p) => ({ id: p.id, slot: p.slot ?? { x: 0, y: 0, w: 48, h: 48 } }))) ?? {
        tip: "pane",
        paneId: paneler[0]!.id,
      }
    );
  });
  const [odak, setOdak] = useState(() => paneler[0]?.id ?? "");
  const [paneMenu, setPaneMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [tabMenu, setTabMenu] = useState<{ paneId: string; x: number; y: number } | null>(null);
  const [editorIstek, setEditorIstek] = useState<{ path: string; n: number } | null>(null);
  const [surukId, setSurukId] = useState<string | null>(null);
  const [browserIstek, setBrowserIstek] = useState<{ paneId: string; url: string; n: number } | null>(null);
  const [ustHedef, setUstHedef] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    setUstHedef(props.aktif ? document.getElementById("sakai-sekme-ekstra") : null);
  }, [props.aktif]);

  useEffect(() => {
    if (!props.aktif) setPaneMenu(null);
  }, [props.aktif]);

  useEffect(() => {
    window.dispatchEvent(new Event("sakai:layout-degisti"));
  }, [duzen]);

  useEffect(() => {
    ustKatmanAyarla(`pane-menu-${props.tabId}`, Boolean(paneMenu));
  }, [paneMenu, props.tabId]);

  useEffect(() => {
    ustKatmanAyarla(`pane-tab-menu-${props.tabId}`, Boolean(tabMenu));
  }, [tabMenu, props.tabId]);

  useEffect(() => {
    if (!props.aktif) setTabMenu(null);
  }, [props.aktif]);

  useEffect(() => {
    if (!tabMenu) return;
    const kapat = (e: PointerEvent) => {
      if (e.button === 2) return;
      const el = document.querySelector("[data-pane-tab-menu]");
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setTabMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTabMenu(null);
    };
    const blur = () => setTabMenu(null);
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", blur);
    };
  }, [tabMenu]);

  useEffect(() => {
    if (!paneMenu) return;
    const kapat = (e: PointerEvent) => {
      if (e.button === 2) return;
      const el = document.querySelector("[data-pane-menu]");
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setPaneMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPaneMenu(null);
    };
    const blur = () => setPaneMenu(null);
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", blur);
    };
  }, [paneMenu]);

  useEffect(() => {
    props.paneleriKaydet(
      paneler.map((p) => {
        const pane: IlkPane = { id: p.id, tur: p.tur };
        if (p.threadId) pane.threadId = p.threadId;
        if (p.slot) pane.slot = { ...p.slot };
        if (p.tabs?.length) {
          pane.tabs = p.tabs.map((t) => ({ id: t.id, tur: t.tur, ...(t.threadId ? { threadId: t.threadId } : {}) }));
          if (p.aktifTabId) pane.aktifTabId = p.aktifTabId;
        }
        return pane;
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneler]);

  useEffect(() => {
    props.duzeniKaydet(paneler.length ? duzen : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duzen, paneler.length]);

  function paneUygulamaAc(paneId: string, tur: GrupPaneTuru) {
    setPaneler((l) => l.map((p) => (p.id === paneId ? { ...p, tur } : p)));
    setOdak(paneId);
  }

  function paneTabDurum(pane: GrupPane, tabs: PaneTab[], aktifId: string): GrupPane {
    const aktif = tabs.find((t) => t.id === aktifId) ?? tabs[0]!;
    return {
      ...pane,
      tabs,
      aktifTabId: aktif.id,
      tur: aktif.tur,
      threadId: aktif.threadId,
    };
  }

  function paneTabSec(paneId: string, tabId: string) {
    setPaneler((l) =>
      l.map((p) => {
        if (p.id !== paneId) return p;
        const tabs = paneTablar(p);
        if (!tabs.some((t) => t.id === tabId)) return p;
        if (!p.tabs?.length) return p;
        return paneTabDurum(p, tabs, tabId);
      }),
    );
    setOdak(paneId);
  }

  function paneTabEkle(paneId: string, tur: GrupPaneTuru) {
    setPaneler((l) =>
      l.map((p) => {
        if (p.id !== paneId) return p;
        if (p.tur === "empty" && !p.tabs?.length) return { ...p, tur };
        const mevcut = paneTablar(p);
        const vars = mevcut.find((t) => t.tur === tur);
        if (vars) return p.tabs?.length ? paneTabDurum(p, mevcut, vars.id) : p;
        const yeni: PaneTab = { id: yeniGrupPaneId(), tur };
        return paneTabDurum(p, [...mevcut, yeni], yeni.id);
      }),
    );
    setOdak(paneId);
  }

  function paneTabKapat(paneId: string, tabId: string) {
    setPaneler((l) =>
      l.map((p) => {
        if (p.id !== paneId) return p;
        const tabs = paneTablar(p);
        if (tabs.length <= 1) return p;
        const idx = tabs.findIndex((t) => t.id === tabId);
        if (idx < 0) return p;
        const kalan = tabs.filter((t) => t.id !== tabId);
        const aktif =
          p.aktifTabId === tabId
            ? (kalan[Math.min(idx, kalan.length - 1)] ?? kalan[0]!)
            : (kalan.find((t) => t.id === p.aktifTabId) ?? kalan[0]!);
        return paneTabDurum(p, kalan, aktif.id);
      }),
    );
  }

  function ilkPaneAc(tur: GrupPaneTuru) {
    const id = yeniGrupPaneId();
    setPaneler([{ id, tur }]);
    setDuzen({ tip: "pane", paneId: id });
    setOdak(id);
  }

  function bosPaneAc(yon: "sag" | "alt") {
    if (paneler.length >= MAKS_PANE) return;
    const yeniId = yeniGrupPaneId();
    const taban = paneler.find((p) => p.id === odak)?.id ?? paneler[0]?.id;
    if (!taban) return;
    setPaneler((l) => [...l, { id: yeniId, tur: "empty" }]);
    setDuzen((d) => duzenPaneEkle(d, taban, yeniId, yon));
    setOdak(yeniId);
  }

  function ayiriciSurukle(
    e: React.PointerEvent,
    yol: number[],
    idx: number,
    yatay: boolean,
    alanW: number,
    alanH: number,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const kap = e.currentTarget.parentElement?.parentElement;
    if (!kap) return;
    const rect = kap.getBoundingClientRect();
    const boyut = ((yatay ? rect.width : rect.height) * (yatay ? alanW : alanH)) / 100;
    if (boyut <= 0) return;
    const basAgac = duzen;
    const dugum = duzenDugumAl(basAgac, yol);
    if (!dugum || dugum.tip === "pane") return;
    const a0 = dugum.cocuklar[idx]?.oran;
    const b0 = dugum.cocuklar[idx + 1]?.oran;
    if (a0 === undefined || b0 === undefined) return;
    const toplam = a0 + b0;
    const basCoord = yatay ? e.clientX : e.clientY;
    const hareket = (ev: PointerEvent) => {
      const cur = yatay ? ev.clientX : ev.clientY;
      const ham = Math.round(((cur - basCoord) / boyut) * DUZEN_TOPLAM);
      const a = Math.max(DUZEN_MIN, Math.min(toplam - DUZEN_MIN, Math.round(a0 + ham)));
      setDuzen(duzenOranAyarla(basAgac, yol, idx, a, toplam - a));
    };
    const bitir = () => {
      window.removeEventListener("pointermove", hareket);
      window.removeEventListener("pointerup", bitir);
    };
    window.addEventListener("pointermove", hareket);
    window.addEventListener("pointerup", bitir);
  }

  function paneKapat(id: string) {
    if (paneler.length <= 1) {
      setPaneler([]);
      setDuzen({ tip: "pane", paneId: "" });
      setOdak("");
      return;
    }
    const yeniDuzen = duzenPaneKaldir(duzen, id);
    const kalan = paneler.filter((p) => p.id !== id);
    setPaneler(kalan);
    if (yeniDuzen) setDuzen(yeniDuzen);
    if (odak === id) {
      const ilk = yeniDuzen ? duzenPanelleri(yeniDuzen)[0] : kalan[0]?.id;
      if (ilk) setOdak(ilk);
    }
  }

  function digerPaneleriKapat(id: string) {
    const hedef = paneler.find((p) => p.id === id);
    if (!hedef) return;
    setPaneler([hedef]);
    setDuzen({ tip: "pane", paneId: id });
    setOdak(id);
  }

  function dosyaAc(path: string) {
    let hedef =
      paneler.find((p) => p.id === odak && p.tur === "editor") ?? paneler.find((p) => p.tur === "editor");
    if (!hedef) {
      if (paneler.length >= MAKS_PANE) return;
      const yeniId = yeniGrupPaneId();
      const yeniHedef: GrupPane = { id: yeniId, tur: "editor" };
      hedef = yeniHedef;
      const taban = paneler[0]?.id ?? yeniId;
      setPaneler((l) => [...l, yeniHedef]);
      setDuzen((d) => duzenPaneEkle(d, taban, yeniId, "sag"));
    }
    setOdak(hedef.id);
    setEditorIstek({ path, n: Date.now() });
  }

  function tasi(kaynakId: string, hedefId: string) {
    if (kaynakId === hedefId) return;
    if (!paneler.some((p) => p.id === kaynakId) || !paneler.some((p) => p.id === hedefId)) return;
    setDuzen((d) => duzenPaneYerDegistir(d, kaynakId, hedefId));
  }

  const say = paneler.length;

  function paneTutac(pane: GrupPane, odakta: boolean): ReactNode {
    return (
      <div
        draggable
        title={paneEtiket(pane.tur, t)}
        aria-label={paneEtiket(pane.tur, t)}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/sakai-grup-pane", pane.id);
          e.dataTransfer.effectAllowed = "move";
          setSurukId(pane.id);
        }}
        onDragEnd={() => setSurukId(null)}
        onClick={() => setOdak(pane.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOdak(pane.id);
          if (paneMenu?.id === pane.id) setPaneMenu(null);
          else setPaneMenu({ x: e.clientX, y: e.clientY, id: pane.id });
        }}
        className={`flex w-7 shrink-0 cursor-grab items-center justify-center active:cursor-grabbing ${
          odakta ? "text-accent" : "text-faint"
        } transition-colors hover:bg-surface-2 hover:text-text`}
      >
        <GripVerticalIcon size={12} />
      </div>
    );
  }

  function paneKapatDugmesi(pane: GrupPane): ReactNode {
    return (
      <button
        type="button"
        title={t("browser.closePane")}
        aria-label={t("browser.closePane")}
        onClick={() => paneKapat(pane.id)}
        className="grid w-7 shrink-0 place-items-center text-faint transition-colors hover:bg-bg-2 hover:text-text"
      >
        <XIcon size={11} />
      </button>
    );
  }

  const grupAraclari = say > 0 ? (
    <span className="min-w-0 truncate text-[10.5px] font-medium text-faint">
      {say}/{MAKS_PANE} {t("grup.panes")}
    </span>
  ) : null;

  function paneTabIcerigi(
    pane: GrupPane,
    tab: PaneTab,
    tutac: ReactNode,
    kapatDugmesi: ReactNode,
    aktifMi: boolean,
    odakta: boolean,
  ): ReactNode {
    const tur = tab.tur;
    const etkin = props.aktif && odakta && aktifMi;
    if (tur === "empty") {
      return (
        <PaneKabuk
          baslik={tutac}
          kapat={kapatDugmesi}
          icerik={
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto p-3">
              <div className="m-auto flex w-full max-w-[540px] flex-col gap-2">
                <span className="text-center text-[11px] text-faint">{t("grup.pickApp")}</span>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {PANE_TURLERI.map((x) => (
                    <button
                      key={x}
                      type="button"
                      onClick={() => paneUygulamaAc(pane.id, x)}
                      className="flex items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-left text-[11px] text-muted transition-colors hover:border-border-strong hover:bg-surface-2 hover:text-text"
                    >
                      <span className="grid size-6 shrink-0 place-items-center rounded border border-border bg-bg-2 text-faint">
                        {paneIkon(x)}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{paneEtiket(x, t)}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          }
        />
      );
    }
    if (tur === "files") {
      return (
        <FilesTab
          gateway={props.gateway}
          t={t}
          onOpenFile={dosyaAc}
          onKok={(k) => props.onKok?.(k)}
          yerelArac
          baslik={tutac}
          kapat={kapatDugmesi}
        />
      );
    }
    if (tur === "editor") {
      return (
        <EditorPane
          t={t}
          aktif={etkin}
          istek={editorIstek}
          baslik={tutac}
          kapat={kapatDugmesi}
          onOpenFiles={props.onOpenFiles}
        />
      );
    }
    if (tur === "terminal") {
      return (
        <TerminalTab
          t={t}
          shell={props.shell}
          shells={props.shells}
          onShell={props.onShell}
          aktif={etkin}
          gomulu
          baslik={tutac}
          kapat={kapatDugmesi}
          paneKey={pane.id}
        />
      );
    }
    if (tur === "chat") {
      return (
        <PaneKabuk
          baslik={tutac}
          kapat={kapatDugmesi}
          arac={<span className="text-[10.5px] font-medium text-muted">{paneEtiket(tur, t)}</span>}
          icerik={
            <ChatGrupPane
              t={t}
              gateway={props.gateway}
              ayar={props.ayar}
              modeller={props.modeller}
              onModel={props.onModel}
              onEvent={props.olay}
              onInfo={props.bilgiAyarla}
              onPick={props.secilenModelAyarla}
              onWhy={(mesajlar, index) => {
                props.whyAyarla({ mesajlar, index });
                props.openLogs();
              }}
              onOpenLog={props.openLogs}
              onThreads={props.threadlerYukle}
              ilkThreadId={tab.threadId}
              onThreadId={(id) =>
                setPaneler((l) =>
                  l.map((p) => {
                    if (p.id !== pane.id) return p;
                    if (p.tabs?.length) {
                      const tabs = p.tabs.map((x) => (x.id === tab.id ? { ...x, threadId: id } : x));
                      return p.aktifTabId === tab.id
                        ? { ...p, tabs, threadId: id }
                        : { ...p, tabs };
                    }
                    return { ...p, threadId: id };
                  }),
                )
              }
            />
          }
        />
      );
    }
    if (tur === "browser") {
      return (
        <BrowserGrupPane
          paneId={pane.id}
          t={t}
          aktif={props.aktif && aktifMi}
          onOdak={() => setOdak(pane.id)}
          baslik={tutac}
          kapat={kapatDugmesi}
          istek={browserIstek?.paneId === pane.id ? browserIstek : undefined}
        />
      );
    }
    if (tur === "capture") {
      return (
        <PaneKabuk
          baslik={tutac}
          kapat={kapatDugmesi}
          arac={<span className="text-[10.5px] font-medium text-muted">{paneEtiket(tur, t)}</span>}
          icerik={<CaptureTab t={t} aktif={etkin} />}
        />
      );
    }
    if (tur === "studio") {
      return (
        <PaneKabuk
          baslik={tutac}
          kapat={kapatDugmesi}
          arac={
            <div id={`gp-studio-${pane.id}`} className="flex min-w-0 flex-1 items-center overflow-x-auto" />
          }
          icerik={
            <StudioView
              gateway={props.gateway}
              t={t}
              aktif={props.aktif && aktifMi}
              gomulu
              ustHedefId={`gp-studio-${pane.id}`}
            />
          }
        />
      );
    }
    if (tur === "docs") {
      return (
        <PaneKabuk
          baslik={tutac}
          kapat={kapatDugmesi}
          arac={<span className="text-[10.5px] font-medium text-muted">{paneEtiket(tur, t)}</span>}
          icerik={<DocsTab dil={props.dil} aktif={props.aktif && aktifMi} />}
        />
      );
    }
    if (DIGER_PANE_TURLERI.includes(tur)) {
      return (
        <PaneKabuk
          baslik={tutac}
          kapat={kapatDugmesi}
          arac={<span className="text-[10.5px] font-medium text-muted">{paneEtiket(tur, t)}</span>}
          icerik={props.digerPane?.(tur)}
        />
      );
    }
    return null;
  }

  function paneKutusu(pane: GrupPane): ReactNode {
    const odakta = pane.id === odak;
    const tutac = paneTutac(pane, odakta);
    const kapatDugmesi = paneKapatDugmesi(pane);
    const tablar = paneTablar(pane);
    const aktifTab = paneAktifTab(pane);
    const aktifTur = aktifTab.tur;
    return (
      <div
        key={pane.id}
        data-pane-id={pane.id}
        onPointerDownCapture={() => setOdak(pane.id)}
        onContextMenu={(e) => {
          const hedef = e.target instanceof HTMLElement ? e.target : null;
          if (hedef?.closest("input, textarea, [contenteditable='true'], canvas, select, [data-studio-ctx]")) return;
          e.preventDefault();
          e.stopPropagation();
          setOdak(pane.id);
          if (paneMenu?.id === pane.id) setPaneMenu(null);
          else setPaneMenu({ x: e.clientX, y: e.clientY, id: pane.id });
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("text/sakai-term-tab") && aktifTur === "terminal") {
            e.preventDefault();
            return;
          }
          if (e.dataTransfer.types.includes("text/sakai-grup-pane") && surukId && surukId !== pane.id) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDrop={(e) => {
          const termVeri = e.dataTransfer.getData("text/sakai-term-tab");
          if (termVeri && aktifTur === "terminal") {
            e.preventDefault();
            try {
              const d = JSON.parse(termVeri) as { paneKey?: string; id?: string };
              if (d.paneKey && d.id) {
                terminalTasi(d.paneKey, pane.id, d.id);
                setOdak(pane.id);
              }
            } catch {
              /* gecersiz birakma */
            }
            return;
          }
          const kaynak = e.dataTransfer.getData("text/sakai-grup-pane") || surukId;
          if (kaynak) {
            e.preventDefault();
            e.stopPropagation();
            if (kaynak !== pane.id) tasi(kaynak, pane.id);
          }
          setSurukId(null);
        }}
        className={`group/pane relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg ${
          odakta ? "outline outline-1 -outline-offset-1 outline-accent/70" : ""
        } ${surukId === pane.id ? "opacity-50" : ""}`}
      >
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          <div className="flex h-7 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-border bg-bg-2 px-1">
            {tablar.map((tab) => {
              const secili = tab.id === aktifTab.id;
              return (
                <div
                  key={tab.id}
                  className={`flex h-5 shrink-0 items-center gap-0.5 rounded-md border px-1 text-[10.5px] transition-colors ${
                    secili
                      ? "border-border bg-surface text-text"
                      : "border-transparent text-muted hover:bg-surface-2 hover:text-text"
                  }`}
                >
                  <button
                    type="button"
                    title={paneEtiket(tab.tur, t)}
                    onClick={() => paneTabSec(pane.id, tab.id)}
                    className="flex h-full min-w-0 max-w-[140px] items-center gap-1"
                  >
                    <span className="shrink-0 text-faint">{paneIkon(tab.tur)}</span>
                    <span className="truncate">{paneEtiket(tab.tur, t)}</span>
                  </button>
                  {tablar.length > 1 && (
                    <button
                      type="button"
                      title={t("grup.closeTab")}
                      aria-label={t("grup.closeTab")}
                      onClick={(e) => {
                        e.stopPropagation();
                        paneTabKapat(pane.id, tab.id);
                      }}
                      className="grid size-4 shrink-0 place-items-center rounded text-faint transition-colors hover:bg-bg-2 hover:text-text"
                    >
                      <XIcon size={9} />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              title={t("grup.addTab")}
              aria-label={t("grup.addTab")}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setTabMenu({ paneId: pane.id, x: r.left, y: r.bottom + 2 });
              }}
              className="grid size-5 shrink-0 place-items-center rounded text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <PlusIcon size={11} />
            </button>
          </div>
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {tablar.map((tab) => (
              <div
                key={tab.id}
                className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
                  tab.id === aktifTab.id ? "flex" : "hidden"
                }`}
              >
                {paneTabIcerigi(pane, tab, tutac, kapatDugmesi, tab.id === aktifTab.id, odakta)}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const { dikdortgenler, ayiricilar } = useMemo(() => duzenGeometri(duzen), [duzen]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      {ustHedef ? (
        createPortal(grupAraclari, ustHedef)
      ) : (
        <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">{grupAraclari}</div>
      )}

      {say === 0 ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-7 overflow-y-auto p-6">
          {props.bosUst}
          <div className="flex w-full max-w-[560px] flex-col gap-2">
            <span className="text-center text-[11px] text-faint">{t("grup.pickApp")}</span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {PANE_TURLERI.map((tur) => (
                <button
                  key={tur}
                  type="button"
                  onClick={() => ilkPaneAc(tur)}
                  className="flex items-center gap-2 rounded-md border border-border bg-surface px-2.5 py-2 text-left text-[11.5px] text-muted transition-colors hover:border-border-strong hover:bg-surface-2 hover:text-text"
                >
                  <span className="grid size-6 shrink-0 place-items-center rounded border border-border bg-bg-2 text-faint">
                    {paneIkon(tur)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{paneEtiket(tur, t)}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {paneler.map((pane) => {
            const rect = dikdortgenler[pane.id];
            if (!rect) return null;
            return (
              <div
                key={pane.id}
                className="absolute flex min-h-0 min-w-0 overflow-hidden"
                style={{
                  left: `${rect.x}%`,
                  top: `${rect.y}%`,
                  width: `${rect.w}%`,
                  height: `${rect.h}%`,
                }}
              >
                {paneKutusu(pane)}
              </div>
            );
          })}
          {ayiricilar.map((a) => (
            <div
              key={`${a.yol.join(".")}:${a.idx}`}
              className="absolute z-20"
              style={
                a.yatay
                  ? { left: `${a.x}%`, top: `${a.y}%`, width: 1, height: `${a.h}%` }
                  : { left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: 1 }
              }
            >
              <div className="absolute inset-0 bg-border" />
              <div
                title={t("grup.resize")}
                onPointerDown={(e) => ayiriciSurukle(e, a.yol, a.idx, a.yatay, a.w, a.h)}
                className={`absolute z-30 hover:bg-accent/40 ${
                  a.yatay
                    ? "-bottom-0 -left-1 -right-1 -top-0 cursor-col-resize"
                    : "-bottom-1 -left-0 -right-0 -top-1 cursor-row-resize"
                }`}
              />
            </div>
          ))}
        </div>
      )}

      {tabMenu && (() => {
        const pane = paneler.find((p) => p.id === tabMenu.paneId);
        if (!pane) return null;
        const mevcutTurler = new Set(paneTablar(pane).map((t) => t.tur));
        const secenekler = PANE_TURLERI.filter((x) => !mevcutTurler.has(x));
        const sol = Math.max(8, Math.min(tabMenu.x, window.innerWidth - 232));
        const ust = Math.max(8, Math.min(tabMenu.y, window.innerHeight - 330));
        return createPortal(
          <div
            data-pane-tab-menu
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setTabMenu(null);
            }}
            className="fixed z-[120] flex max-h-[320px] w-56 flex-col gap-1 overflow-y-auto rounded-lg border border-border bg-surface p-1.5 text-text"
            style={{ left: sol, top: ust }}
          >
            <span className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
              {t("grup.addTab")}
            </span>
            {secenekler.length === 0 ? (
              <span className="px-2 py-2 text-[11px] text-faint">{t("grup.allAppsOpen")}</span>
            ) : (
              <div className="grid grid-cols-2 gap-1">
                {secenekler.map((tur) => (
                  <button
                    key={tur}
                    type="button"
                    onClick={() => {
                      paneTabEkle(pane.id, tur);
                      setTabMenu(null);
                    }}
                    className="flex min-w-0 items-center gap-1.5 rounded-md border border-border bg-bg-2 px-1.5 py-1.5 text-left text-[10.5px] text-muted transition-colors hover:border-border-strong hover:bg-surface-2 hover:text-text"
                  >
                    <span className="grid size-5 shrink-0 place-items-center rounded border border-border bg-surface text-faint">
                      {paneIkon(tur)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{paneEtiket(tur, t)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>,
          document.body,
        );
      })()}

      {paneMenu && (() => {
        const hedef = paneler.find((p) => p.id === paneMenu.id);
        if (!hedef) return null;
        const sol = Math.max(8, Math.min(paneMenu.x, window.innerWidth - 200));
        const ust = Math.max(8, Math.min(paneMenu.y, window.innerHeight - 300));
        return createPortal(
          <div
            data-pane-menu
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setPaneMenu(null);
            }}
            className="fixed z-[120] w-48 rounded-lg border border-border bg-surface p-1 text-text"
            style={{ left: sol, top: ust }}
          >
            <button
              type="button"
              disabled={say >= MAKS_PANE}
              onClick={() => {
                bosPaneAc("sag");
                setPaneMenu(null);
              }}
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
            >
              {t("grup.addPane.col")}
            </button>
            <button
              type="button"
              disabled={say >= MAKS_PANE}
              onClick={() => {
                bosPaneAc("alt");
                setPaneMenu(null);
              }}
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
            >
              {t("grup.addPane.row")}
            </button>
            <button
              type="button"
              disabled={say <= 1}
              onClick={() => {
                digerPaneleriKapat(hedef.id);
                setPaneMenu(null);
              }}
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
            >
              {t("browser.paneMenu.closeOthers")}
            </button>
            <button
              type="button"
              onClick={() => {
                paneKapat(hedef.id);
                setPaneMenu(null);
              }}
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-bad transition-colors hover:bg-bad/10"
            >
              {t("browser.closePane")}
            </button>
          </div>,
          document.body,
        );
      })()}
    </div>
  );
}
