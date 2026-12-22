// tabs/GrupTab.tsx - calisma grubu: bir dis sekme icinde 1-16 uygulama panesi (lego mantigi).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  BookOpenIcon,
  ChevronDownIcon,
  CpuIcon,
  FileIcon,
  FolderIcon,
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
import { StudioView } from "../studio";
import { BrowserView } from "../browser";
import { IcSekmeCubugu } from "../shell/IcSekmeCubugu";
import {
  MAKS_PANE,
  MIN_SLOT,
  SLOT_COLS,
  SLOT_ROWS,
  duzenIzgara,
  enBuyukBosSlot,
  esitSatirlar,
  esitSutunlar,
  slotCakisma,
  slotGecerli,
  slotHucreleri,
  varsayilanYerlesim,
  yerlesimNormalle,
  type PaneSlot,
} from "../pane-grid";
import { terminalTasi } from "../terminal-sessions";
import { aiKapsamOdakAyarla } from "../ai-scope";
import { PaneKabuk } from "./pane-kabuk";

export type GrupPaneTuru =
  | "files"
  | "editor"
  | "terminal"
  | "chat"
  | "browser"
  | "docs"
  | "studio"
  | "preview"
  | "sessions"
  | "models"
  | "api"
  | "profile"
  | "logs"
  | "settings";

export type GrupPane = { id: string; tur: GrupPaneTuru; threadId?: string; slot?: PaneSlot };

const PANE_TURLERI: GrupPaneTuru[] = [
  "files",
  "editor",
  "terminal",
  "chat",
  "browser",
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
  return (PANE_TURLERI as string[]).includes(tur);
}

export function yeniGrupPaneId(): string {
  return `gp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function paneIkon(tur: GrupPaneTuru): ReactNode {
  if (tur === "files") return <FolderIcon size="xs" />;
  if (tur === "editor") return <FileIcon size="xs" />;
  if (tur === "terminal") return <TerminalIcon size="xs" />;
  if (tur === "chat") return <MessageSquareIcon size="xs" />;
  if (tur === "browser") return <GlobeIcon size="xs" />;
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
  if (tur === "files") return t("tab.files");
  if (tur === "editor") return t("tab.editor");
  if (tur === "terminal") return t("tab.terminal");
  if (tur === "chat") return t("tab.chat");
  if (tur === "browser") return t("tab.browser");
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
  if (tur === "files") return t("home.hint.files");
  if (tur === "editor") return t("editor.empty");
  if (tur === "terminal") return t("home.hint.terminal");
  if (tur === "chat") return t("home.hint.chat");
  if (tur === "browser") return t("home.hint.browser");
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
        ) : undefined
      }
      icerik={
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {dosyalar.length === 0 ? (
            <div className="grid min-h-0 flex-1 place-items-center p-5 text-center">
              <p className="max-w-[260px] text-[12px] leading-relaxed text-muted">{t("grup.editorEmpty")}</p>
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
  return (
    <PaneKabuk
      baslik={props.baslik}
      kapat={props.kapat}
      icerik={
        <BrowserView
          id={`gp-${props.paneId}`}
          url={url}
          aktif={props.aktif}
          onOdak={props.onOdak}
          onUrl={(u) => setUrl(u)}
          t={props.t}
          gomulu
        />
      }
    />
  );
}

export function GrupTab(props: {
  tabId: string;
  ilkPaneler?: { id: string; tur: string; threadId?: string; slot?: PaneSlot }[];
  aktif: boolean;
  paneleriKaydet: (panes: { id: string; tur: string; threadId?: string; slot?: PaneSlot }[]) => void;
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
  whyAyarla: (v: { mesajlar: Mesaj[]; index: number } | null) => void;
  kokDizin?: string;
  onKok?: (k: string) => void;
  digerPane?: (tur: GrupPaneTuru) => ReactNode;
}) {
  const { t } = props;
  const [paneler, setPaneler] = useState<GrupPane[]>(() => {
    const ham = (props.ilkPaneler ?? [])
      .filter((p) => grupPaneGecerliMi(p.tur))
      .map((p) => {
        const pane: GrupPane = { id: p.id, tur: p.tur as GrupPaneTuru };
        if (p.threadId) pane.threadId = p.threadId;
        if (slotGecerli(p.slot)) pane.slot = { ...p.slot };
        return pane;
      });
    const slots = yerlesimNormalle(ham.map((p) => p.slot));
    return ham.map((p, i) => ({ ...p, slot: slots[i]! }));
  });
  const [odak, setOdak] = useState(() => paneler[0]?.id ?? "");
  const [menuAcik, setMenuAcik] = useState(false);
  const [paneMenu, setPaneMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [editorIstek, setEditorIstek] = useState<{ path: string; n: number } | null>(null);
  const [surukId, setSurukId] = useState<string | null>(null);
  const [surukHedef, setSurukHedef] = useState<
    { tip: "pane"; id: string } | { tip: "bos"; slot: PaneSlot } | null
  >(null);
  const [duzenAcik, setDuzenAcik] = useState(false);
  const duzenRef = useRef<HTMLDivElement | null>(null);
  const [browserIstek, setBrowserIstek] = useState<{ paneId: string; url: string; n: number } | null>(null);
  const [boyutOnizleme, setBoyutOnizleme] = useState<Record<string, PaneSlot> | null>(null);
  const izgaraRef = useRef<HTMLDivElement | null>(null);
  const [ustHedef, setUstHedef] = useState<HTMLElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setUstHedef(props.aktif ? document.getElementById("sakai-sekme-ekstra") : null);
  }, [props.aktif]);

  useEffect(() => {
    props.paneleriKaydet(
      paneler.map((p) => {
        const pane: { id: string; tur: string; threadId?: string; slot?: PaneSlot } = { id: p.id, tur: p.tur };
        if (p.threadId) pane.threadId = p.threadId;
        if (p.slot) pane.slot = { ...p.slot };
        return pane;
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paneler]);

  useEffect(() => {
    if (!paneler.length) {
      if (odak) setOdak("");
      return;
    }
    if (!paneler.some((p) => p.id === odak)) setOdak(paneler[paneler.length - 1]!.id);
  }, [paneler, odak]);

  useEffect(() => {
    if (!menuAcik) return;
    const kapat = (e: PointerEvent) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      setMenuAcik(false);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuAcik(false);
    };
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
    };
  }, [menuAcik]);

  useEffect(() => {
    if (!paneMenu) return;
    const kapat = (e?: Event) => {
      if (e && e.target instanceof Element && e.target.closest("[data-pane-menu]")) return;
      setPaneMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPaneMenu(null);
    };
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", kapat);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", kapat);
    };
  }, [paneMenu]);

  useEffect(() => {
    if (!props.aktif || !odak) return;
    aiKapsamOdakAyarla(odak);
  }, [props.aktif, odak]);

  useEffect(() => {
    if (!props.aktif) return;
    const dosyaDinle = (e: Event) => {
      const path = (e as CustomEvent<{ path?: string }>).detail?.path;
      if (path) dosyaAc(path);
    };
    const tarayiciDinle = (e: Event) => {
      const url = (e as CustomEvent<{ url?: string }>).detail?.url;
      if (!url) return;
      const hedef =
        paneler.find((p) => p.tur === "browser" && p.id === odak) ?? paneler.find((p) => p.tur === "browser");
      if (!hedef) return;
      setBrowserIstek({ paneId: hedef.id, url, n: Date.now() });
      setOdak(hedef.id);
    };
    window.addEventListener("sakai:grup-dosya-ac", dosyaDinle);
    window.addEventListener("sakai:grup-browser-git", tarayiciDinle);
    return () => {
      window.removeEventListener("sakai:grup-dosya-ac", dosyaDinle);
      window.removeEventListener("sakai:grup-browser-git", tarayiciDinle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.aktif, paneler, odak]);

  useEffect(() => {
    if (!duzenAcik) return;
    const kapat = (e: PointerEvent) => {
      if (duzenRef.current && e.target instanceof Node && duzenRef.current.contains(e.target)) return;
      setDuzenAcik(false);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDuzenAcik(false);
    };
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
    };
  }, [duzenAcik]);

  function duzenUygula(slots: PaneSlot[] | null) {
    if (!slots) return;
    setPaneler((l) => l.map((p, i) => ({ ...p, slot: slots[i] ?? p.slot })));
    setDuzenAcik(false);
  }

  function paneYonTasi(paneId: string, yon: "left" | "right" | "up" | "down") {
    setPaneler((l) => {
      const a = l.find((p) => p.id === paneId);
      if (!a?.slot) return l;
      const as = a.slot;
      const adaylar = l
        .filter((p) => p.id !== paneId && p.slot)
        .filter((p) => {
          const sl = p.slot!;
          const yOv = sl.y < as.y + as.h && sl.y + sl.h > as.y;
          const xOv = sl.x < as.x + as.w && sl.x + sl.w > as.x;
          if (yon === "left") return sl.x + sl.w <= as.x && yOv;
          if (yon === "right") return sl.x >= as.x + as.w && yOv;
          if (yon === "up") return sl.y + sl.h <= as.y && xOv;
          return sl.y >= as.y + as.h && xOv;
        });
      if (!adaylar.length) return l;
      adaylar.sort((p, q) => {
        const ps = p.slot!;
        const qs = q.slot!;
        if (yon === "left") return qs.x + qs.w - (ps.x + ps.w);
        if (yon === "right") return ps.x - qs.x;
        if (yon === "up") return qs.y + qs.h - (ps.y + ps.h);
        return ps.y - qs.y;
      });
      const b = adaylar[0]!;
      const bs = b.slot!;
      return l.map((p) =>
        p.id === paneId ? { ...p, slot: bs } : p.id === b.id ? { ...p, slot: as } : p,
      );
    });
  }

  function bosOnizlemeHesapla(clientX: number, clientY: number, kaynak: GrupPane): PaneSlot | null {
    const izgara = izgaraRef.current;
    if (!izgara || !kaynak.slot) return null;
    const gr = izgara.getBoundingClientRect();
    const hucreW = gr.width / SLOT_COLS;
    const hucreH = gr.height / SLOT_ROWS;
    const x = Math.round((clientX - gr.left) / hucreW - kaynak.slot.w / 2);
    const y = Math.round((clientY - gr.top) / hucreH - kaynak.slot.h / 2);
    const aday = {
      ...kaynak.slot,
      x: Math.max(0, Math.min(SLOT_COLS - kaynak.slot.w, x)),
      y: Math.max(0, Math.min(SLOT_ROWS - kaynak.slot.h, y)),
    };
    if (!slotGecerli(aday)) return null;
    if (paneler.some((p) => p.id !== kaynak.id && p.slot && slotCakisma(aday, p.slot))) return null;
    return aday;
  }

  function paneEkle(liste: GrupPane[], yeni: GrupPane): GrupPane[] {
    const slots = liste.map((p) => p.slot);
    const gecerli = slots.every((s) => slotGecerli(s));
    const cakisiyor =
      gecerli &&
      liste.some((a, i) => liste.slice(i + 1).some((b) => slotCakisma(a.slot!, b.slot!)));
    if (!gecerli || cakisiyor) {
      const def = varsayilanYerlesim(liste.length + 1);
      return [...liste, yeni].map((p, i) => ({ ...p, slot: def[i]! }));
    }
    const dolu = new Set<string>();
    for (const p of liste) for (const c of slotHucreleri(p.slot!)) dolu.add(c);
    const bos = enBuyukBosSlot(dolu);
    if (bos) return [...liste, { ...yeni, slot: bos }];
    const def = varsayilanYerlesim(liste.length + 1);
    return [...liste, yeni].map((p, i) => ({ ...p, slot: def[i]! }));
  }

  function boyutAdayi(
    paneId: string,
    bas: PaneSlot,
    kenar: "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw",
    dc: number,
    dr: number,
  ): Record<string, PaneSlot> | null {
    const map = new Map<string, PaneSlot>();
    for (const p of paneler) if (p.slot) map.set(p.id, { ...p.slot });
    const a0 = map.get(paneId);
    if (!a0) return null;
    let cur = a0;
    // yatay: sol veya sag kenar
    if (kenar.includes("w")) {
      const yeniX = Math.max(0, Math.min(cur.x + cur.w - MIN_SLOT, cur.x + dc));
      const g = yeniX - cur.x;
      if (g !== 0) {
        const eskiSol = cur.x;
        const komsular = [...map.entries()].filter(
          ([id, s]) =>
            id !== paneId &&
            Math.abs(s.x + s.w - eskiSol) < 0.0001 &&
            s.y < cur.y + cur.h &&
            s.y + s.h > cur.y,
        );
        for (const [id, s] of komsular) {
          const yeniW = s.w + g;
          if (yeniW < MIN_SLOT) return null;
          map.set(id, { ...s, w: yeniW });
        }
        cur = { ...cur, x: yeniX, w: cur.w - g };
        map.set(paneId, cur);
      }
    } else if (kenar.includes("e")) {
      const yeniW = Math.max(MIN_SLOT, Math.min(SLOT_COLS - cur.x, cur.w + dc));
      const g = yeniW - cur.w;
      if (g !== 0) {
        const eskiSag = cur.x + cur.w;
        const komsular = [...map.entries()].filter(
          ([id, s]) =>
            id !== paneId &&
            Math.abs(s.x - eskiSag) < 0.0001 &&
            s.y < cur.y + cur.h &&
            s.y + s.h > cur.y,
        );
        for (const [id, s] of komsular) {
          const yeniX = s.x + g;
          const yeniGen = s.w - g;
          if (yeniGen < MIN_SLOT || yeniX < 0 || yeniX + yeniGen > SLOT_COLS) return null;
          map.set(id, { ...s, x: yeniX, w: yeniGen });
        }
        cur = { ...cur, w: yeniW };
        map.set(paneId, cur);
      }
    }
    // dikey: ust veya alt kenar
    if (kenar.includes("n")) {
      const yeniY = Math.max(0, Math.min(cur.y + cur.h - MIN_SLOT, cur.y + dr));
      const g = yeniY - cur.y;
      if (g !== 0) {
        const eskiUst = cur.y;
        const komsular = [...map.entries()].filter(
          ([id, s]) =>
            id !== paneId &&
            Math.abs(s.y + s.h - eskiUst) < 0.0001 &&
            s.x < cur.x + cur.w &&
            s.x + s.w > cur.x,
        );
        for (const [id, s] of komsular) {
          const yeniH = s.h + g;
          if (yeniH < MIN_SLOT) return null;
          map.set(id, { ...s, h: yeniH });
        }
        cur = { ...cur, y: yeniY, h: cur.h - g };
        map.set(paneId, cur);
      }
    } else if (kenar.includes("s")) {
      const yeniH = Math.max(MIN_SLOT, Math.min(SLOT_ROWS - cur.y, cur.h + dr));
      const g = yeniH - cur.h;
      if (g !== 0) {
        const eskiAlt = cur.y + cur.h;
        const komsular = [...map.entries()].filter(
          ([id, s]) =>
            id !== paneId &&
            Math.abs(s.y - eskiAlt) < 0.0001 &&
            s.x < cur.x + cur.w &&
            s.x + s.w > cur.x,
        );
        for (const [id, s] of komsular) {
          const yeniY = s.y + g;
          const yeniYuk = s.h - g;
          if (yeniYuk < MIN_SLOT || yeniY < 0 || yeniY + yeniYuk > SLOT_ROWS) return null;
          map.set(id, { ...s, y: yeniY, h: yeniYuk });
        }
        cur = { ...cur, h: yeniH };
        map.set(paneId, cur);
      }
    }
    const liste = [...map.entries()];
    for (const [, sl] of liste) {
      if (!slotGecerli(sl) || sl.w < MIN_SLOT || sl.h < MIN_SLOT) return null;
    }
    for (let i = 0; i < liste.length; i++) {
      for (let j = i + 1; j < liste.length; j++) {
        if (slotCakisma(liste[i]![1], liste[j]![1])) return null;
      }
    }
    return Object.fromEntries(liste);
  }

  function yenidenBoyutBasla(
    e: React.PointerEvent,
    paneId: string,
    kenar: "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw",
  ) {
    e.preventDefault();
    e.stopPropagation();
    const pane = paneler.find((p) => p.id === paneId);
    const bas = pane?.slot;
    const izgara = izgaraRef.current;
    if (!bas || !izgara) return;
    const gr = izgara.getBoundingClientRect();
    const basX = e.clientX;
    const basY = e.clientY;
    let son: Record<string, PaneSlot> | null = null;
    const hareket = (ev: PointerEvent) => {
      const hamDc = Math.round((ev.clientX - basX) / (gr.width / SLOT_COLS));
      const hamDr = Math.round((ev.clientY - basY) / (gr.height / SLOT_ROWS));
      const dc = kenar.includes("e") || kenar.includes("w") ? hamDc : 0;
      const dr = kenar.includes("n") || kenar.includes("s") ? hamDr : 0;
      const aday = boyutAdayi(paneId, bas, kenar, dc, dr);
      if (!aday) return;
      son = aday;
      setBoyutOnizleme(aday);
    };
    const bitir = () => {
      window.removeEventListener("pointermove", hareket);
      window.removeEventListener("pointerup", bitir);
      const sonuc = son;
      setBoyutOnizleme(null);
      if (!sonuc) return;
      setPaneler((l) => l.map((p) => (sonuc[p.id] ? { ...p, slot: sonuc[p.id]! } : p)));
    };
    window.addEventListener("pointermove", hareket);
    window.addEventListener("pointerup", bitir);
  }

  function paneAc(tur: GrupPaneTuru) {
    if (paneler.length >= MAKS_PANE) {
      setMenuAcik(false);
      return;
    }
    const yeni: GrupPane = { id: yeniGrupPaneId(), tur };
    setPaneler((l) => paneEkle(l, yeni));
    setOdak(yeni.id);
    setMenuAcik(false);
  }

  function paneKapat(id: string) {
    setPaneler((l) => l.filter((p) => p.id !== id));
  }

  function digerPaneleriKapat(id: string) {
    setPaneler((l) => {
      const hedef = l.find((p) => p.id === id);
      return hedef ? [hedef] : l;
    });
    setOdak(id);
  }

  function dosyaAc(path: string) {
    let hedef =
      paneler.find((p) => p.id === odak && p.tur === "editor") ?? paneler.find((p) => p.tur === "editor");
    if (!hedef) {
      if (paneler.length >= MAKS_PANE) return;
      const yeniHedef: GrupPane = { id: yeniGrupPaneId(), tur: "editor" };
      hedef = yeniHedef;
      setPaneler((l) => paneEkle(l, yeniHedef));
    }
    setOdak(hedef.id);
    setEditorIstek({ path, n: Date.now() });
  }

  function tasi(kaynakId: string, hedefId: string) {
    if (kaynakId === hedefId) return;
    setPaneler((l) => {
      const a = l.find((p) => p.id === kaynakId);
      const b = l.find((p) => p.id === hedefId);
      if (!a || !b) return l;
      const aSlot = a.slot;
      const bSlot = b.slot;
      return l.map((p) =>
        p.id === kaynakId ? { ...p, slot: bSlot ?? p.slot } : p.id === hedefId ? { ...p, slot: aSlot ?? p.slot } : p,
      );
    });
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
        onDragEnd={() => {
          setSurukId(null);
          setSurukHedef(null);
        }}
        onClick={() => setOdak(pane.id)}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOdak(pane.id);
          setPaneMenu({ x: e.clientX, y: e.clientY, id: pane.id });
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

  const grupAraclari = (
    <>
      <span className="min-w-0 truncate text-[10.5px] font-medium text-faint">
        {say}/{MAKS_PANE} {t("grup.panes")}
      </span>
      {say > 1 && (
        <div ref={duzenRef} className="relative">
          <button
            type="button"
            onClick={() => setDuzenAcik((v) => !v)}
            title={t("grup.layout")}
            className="flex h-6 items-center gap-1 rounded-md border border-border bg-bg-2 px-2 text-[10.5px] text-muted transition-colors hover:border-border-strong hover:text-text"
          >
            <LayoutGridIcon size="xs" />
            <span>{t("grup.layout")}</span>
            <ChevronDownIcon size="xs" className="text-faint" />
          </button>
          {duzenAcik && (
            <div className="absolute right-0 top-full z-50 mt-1 flex w-44 flex-col rounded-lg border border-border bg-surface p-1 text-text">
              {(
                [
                  { etiket: t("grup.layout.cols"), slotlar: esitSutunlar(say) },
                  { etiket: t("grup.layout.rows"), slotlar: esitSatirlar(say) },
                  { etiket: t("grup.layout.grid"), slotlar: duzenIzgara(say) },
                  { etiket: t("grup.resetLayout"), slotlar: varsayilanYerlesim(say) },
                ] as { etiket: string; slotlar: PaneSlot[] | null }[]
              ).map((o) => (
                <button
                  key={o.etiket}
                  type="button"
                  disabled={!o.slotlar}
                  onClick={() => duzenUygula(o.slotlar)}
                  className="flex items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
                >
                  {o.etiket}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div ref={menuRef} className="relative">
        <button
          type="button"
          onClick={() => setMenuAcik((v) => !v)}
          disabled={say >= MAKS_PANE}
          title={t("grup.addPane")}
          className="flex h-6 items-center gap-1 rounded-md border border-border bg-bg-2 px-2 text-[10.5px] text-muted transition-colors hover:border-border-strong hover:text-text disabled:pointer-events-none disabled:opacity-40"
        >
          <PlusIcon size="xs" />
          <span>{t("grup.addPane")}</span>
          <ChevronDownIcon size="xs" className="text-faint" />
        </button>
        {menuAcik && (
          <div className="absolute right-0 top-full z-50 mt-1 flex w-52 flex-col rounded-lg border border-border bg-surface p-1 text-text">
            {PANE_TURLERI.map((tur) => {
              const adet = paneler.filter((p) => p.tur === tur).length;
              const dolu = say >= MAKS_PANE;
              return (
                <button
                  key={tur}
                  type="button"
                  disabled={dolu}
                  onClick={() => paneAc(tur)}
                  className="flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
                >
                  <span className="shrink-0 text-faint">{paneIkon(tur)}</span>
                  <span className="min-w-0 flex-1 truncate">{paneEtiket(tur, t)}</span>
                  {adet > 0 && <span className="shrink-0 font-mono text-[10px] tabular-nums text-faint">×{adet}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );

  const etkinSlotlar = new Map<string, PaneSlot>();
  for (const p of paneler) {
    if (!p.slot) continue;
    etkinSlotlar.set(p.id, boyutOnizleme?.[p.id] ?? p.slot);
  }
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg">
      {ustHedef ? (
        createPortal(grupAraclari, ustHedef)
      ) : (
        <div className="flex h-8 shrink-0 items-center gap-2 border-b border-border bg-surface px-2">{grupAraclari}</div>
      )}

      {say === 0 ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto p-6 text-center">
          <div className="flex flex-col items-center gap-2">
            <LayoutGridIcon size="lg" className="text-faint" />
            <p className="max-w-[360px] text-[12px] leading-relaxed text-muted">{t("grup.empty")}</p>
          </div>
          <div className="grid w-full max-w-[560px] grid-cols-2 gap-2 sm:grid-cols-3">
            {PANE_TURLERI.map((tur) => (
              <button
                key={tur}
                type="button"
                onClick={() => paneAc(tur)}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:border-border-strong hover:bg-surface-2"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-bg-2 text-muted">
                  {paneIkon(tur)}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="truncate text-[11.5px] font-medium text-text">{paneEtiket(tur, t)}</span>
                  <span className="line-clamp-2 text-[10px] leading-snug text-faint">{paneAciklama(tur, t)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div
          ref={izgaraRef}
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("text/sakai-grup-pane")) return;
            e.preventDefault();
            const kaynak = paneler.find((p) => p.id === surukId);
            if (!kaynak?.slot) return;
            const aday = bosOnizlemeHesapla(e.clientX, e.clientY, kaynak);
            setSurukHedef((eski) => {
              if (!aday) return eski?.tip === "bos" ? null : eski;
              if (
                eski?.tip === "bos" &&
                eski.slot.x === aday.x &&
                eski.slot.y === aday.y &&
                eski.slot.w === aday.w &&
                eski.slot.h === aday.h
              ) {
                return eski;
              }
              return { tip: "bos", slot: aday };
            });
          }}
          onDrop={(e) => {
            const veri = e.dataTransfer.getData("text/sakai-grup-pane");
            if (!veri) return;
            e.preventDefault();
            const kaynak = paneler.find((p) => p.id === veri);
            setSurukHedef(null);
            setSurukId(null);
            if (!kaynak?.slot) return;
            const aday = bosOnizlemeHesapla(e.clientX, e.clientY, kaynak);
            if (!aday) return;
            setPaneler((l) => l.map((p) => (p.id === kaynak.id ? { ...p, slot: aday } : p)));
            setOdak(kaynak.id);
          }}
          className="relative grid min-h-0 min-w-0 flex-1 gap-0 bg-bg"
          style={{
            gridTemplateColumns: `repeat(${SLOT_COLS}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${SLOT_ROWS}, minmax(0, 1fr))`,
            backgroundImage:
              "linear-gradient(to right, color-mix(in srgb, var(--line, #26262b) 30%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--line, #26262b) 30%, transparent) 1px, transparent 1px)",
            backgroundSize: `calc(100% / ${SLOT_COLS}) calc(100% / ${SLOT_ROWS})`,
          }}
        >
          {paneler.map((pane, idx) => {
            const odakta = pane.id === odak;
            const tutac = paneTutac(pane, odakta);
            const kapatDugmesi = paneKapatDugmesi(pane);
            const slot = etkinSlotlar.get(pane.id) ?? { x: 0, y: 0, w: 1, h: 1 };
            return (
              <div
                key={pane.id}
                data-pane-id={pane.id}
                style={{ gridColumn: `${slot.x + 1} / span ${slot.w}`, gridRow: `${slot.y + 1} / span ${slot.h}` }}
                onPointerDownCapture={() => setOdak(pane.id)}
                onContextMenu={(e) => {
                  const hedef = e.target instanceof HTMLElement ? e.target : null;
                  if (hedef?.closest("input, textarea, [contenteditable='true'], .xterm, canvas, select, [data-studio-ctx]")) return;
                  e.preventDefault();
                  e.stopPropagation();
                  setOdak(pane.id);
                  setPaneMenu({ x: e.clientX, y: e.clientY, id: pane.id });
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes("text/sakai-term-tab") && pane.tur === "terminal") {
                    e.preventDefault();
                    return;
                  }
                  if (e.dataTransfer.types.includes("text/sakai-grup-pane") && surukId && surukId !== pane.id) {
                    e.preventDefault();
                    e.stopPropagation();
                    setSurukHedef((eski) =>
                      eski?.tip === "pane" && eski.id === pane.id ? eski : { tip: "pane", id: pane.id },
                    );
                  }
                }}
                onDrop={(e) => {
                  const termVeri = e.dataTransfer.getData("text/sakai-term-tab");
                  if (termVeri && pane.tur === "terminal") {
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
                  setSurukHedef(null);
                }}
                className={`group/pane relative m-[3px] flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border bg-bg ${
                  odakta ? "border-accent/80" : "border-border-strong"
                } ${say > 1 ? "" : "border-border-strong"} ${surukId === pane.id ? "opacity-50" : ""} ${
                  surukHedef?.tip === "pane" && surukHedef.id === pane.id ? "ring-2 ring-accent/70" : ""
                }`}
              >
                <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                  {pane.tur === "files" && (
                    <FilesTab
                      gateway={props.gateway}
                      t={t}
                      onOpenFile={dosyaAc}
                      onKok={(k) => props.onKok?.(k)}
                      yerelArac
                      baslik={tutac}
                      kapat={kapatDugmesi}
                    />
                  )}
                  {pane.tur === "editor" && (
                    <EditorPane t={t} aktif={props.aktif && odakta} istek={editorIstek} baslik={tutac} kapat={kapatDugmesi} />
                  )}
                  {pane.tur === "terminal" && (
                    <TerminalTab
                      t={t}
                      shell={props.shell}
                      shells={props.shells}
                      onShell={props.onShell}
                      aktif={props.aktif && odakta}
                      gomulu
                      baslik={tutac}
                      kapat={kapatDugmesi}
                      paneKey={pane.id}
                    />
                  )}
                  {pane.tur === "chat" && (
                    <PaneKabuk
                      baslik={tutac}
                      kapat={kapatDugmesi}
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
                          ilkThreadId={pane.threadId}
                          onThreadId={(id) =>
                            setPaneler((l) => l.map((p) => (p.id === pane.id ? { ...p, threadId: id } : p)))
                          }
                        />
                      }
                    />
                  )}
                  {pane.tur === "browser" && (
                    <BrowserGrupPane
                      paneId={pane.id}
                      t={t}
                      aktif={props.aktif}
                      onOdak={() => setOdak(pane.id)}
                      baslik={tutac}
                      kapat={kapatDugmesi}
                      istek={browserIstek?.paneId === pane.id ? browserIstek : undefined}
                    />
                  )}
                  {pane.tur === "studio" && (
                    <PaneKabuk
                      baslik={tutac}
                      kapat={kapatDugmesi}
                      arac={
                        <div
                          id={`gp-studio-${pane.id}`}
                          className="flex min-w-0 flex-1 items-center overflow-x-auto"
                        />
                      }
                      icerik={
                        <StudioView
                          gateway={props.gateway}
                          t={t}
                          aktif={props.aktif}
                          gomulu
                          ustHedefId={`gp-studio-${pane.id}`}
                        />
                      }
                    />
                  )}
                  {pane.tur === "docs" && (
                    <PaneKabuk
                      baslik={tutac}
                      kapat={kapatDugmesi}
                      icerik={<DocsTab dil={props.dil} aktif={props.aktif} />}
                    />
                  )}
                  {DIGER_PANE_TURLERI.includes(pane.tur) && (
                    <PaneKabuk baslik={tutac} kapat={kapatDugmesi} icerik={props.digerPane?.(pane.tur)} />
                  )}
                </div>
                {say > 1 && (
                  <>
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "w")}
                      className="absolute bottom-0 left-0 top-0 z-30 w-2 cursor-ew-resize hover:bg-accent/40"
                    />
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "e")}
                      className="absolute bottom-0 right-0 top-0 z-30 w-2 cursor-ew-resize hover:bg-accent/40"
                    />
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "n")}
                      className="absolute left-0 right-0 top-0 z-30 h-2 cursor-ns-resize hover:bg-accent/40"
                    />
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "s")}
                      className="absolute bottom-0 left-0 right-0 z-30 h-2 cursor-ns-resize hover:bg-accent/40"
                    />
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "nw")}
                      className="absolute left-0 top-0 z-40 size-3.5 cursor-nwse-resize"
                    >
                      <span className="pointer-events-none absolute left-1 top-1 size-1.5 border-l border-t border-faint/70" />
                    </div>
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "ne")}
                      className="absolute right-0 top-0 z-40 size-3.5 cursor-nesw-resize"
                    >
                      <span className="pointer-events-none absolute right-1 top-1 size-1.5 border-r border-t border-faint/70" />
                    </div>
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "sw")}
                      className="absolute bottom-0 left-0 z-40 size-3.5 cursor-nesw-resize"
                    >
                      <span className="pointer-events-none absolute bottom-1 left-1 size-1.5 border-b border-l border-faint/70" />
                    </div>
                    <div
                      title="Boyutlandır"
                      onPointerDown={(e) => yenidenBoyutBasla(e, pane.id, "se")}
                      className="absolute bottom-0 right-0 z-40 size-5 cursor-nwse-resize"
                    >
                      <span className="pointer-events-none absolute bottom-1.5 right-1.5 size-2 rounded-sm border-b border-r border-faint/80" />
                    </div>
                  </>
                )}
              </div>
            );
          })}
          {surukHedef?.tip === "bos" && (
            <div
              style={{
                gridColumn: `${surukHedef.slot.x + 1} / span ${surukHedef.slot.w}`,
                gridRow: `${surukHedef.slot.y + 1} / span ${surukHedef.slot.h}`,
              }}
              className="pointer-events-none relative z-50 m-[3px] rounded-lg border-2 border-accent/70 bg-accent/10"
            />
          )}
        </div>
      )}

      {paneMenu && (() => {
        const hedef = paneler.find((p) => p.id === paneMenu.id);
        if (!hedef) return null;
        const sol = Math.max(8, Math.min(paneMenu.x, window.innerWidth - 200));
        const ust = Math.max(8, Math.min(paneMenu.y, window.innerHeight - 300));
        return (
          <div
            data-pane-menu
            className="fixed z-[80] w-48 rounded-lg border border-border bg-surface p-1 text-text"
            style={{ left: sol, top: ust }}
          >
            {(
              [
                ["left", t("grup.move.left")],
                ["right", t("grup.move.right")],
                ["up", t("grup.move.up")],
                ["down", t("grup.move.down")],
              ] as ["left" | "right" | "up" | "down", string][]
            ).map(([yon, etiket]) => (
              <button
                key={yon}
                type="button"
                onClick={() => {
                  paneYonTasi(hedef.id, yon);
                  setPaneMenu(null);
                }}
                className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                {etiket}
              </button>
            ))}
            <button
              type="button"
              disabled={say <= 1}
              onClick={() => {
                const def = varsayilanYerlesim(paneler.length);
                setPaneler((l) => l.map((p, i) => ({ ...p, slot: def[i]! })));
                setPaneMenu(null);
              }}
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text disabled:pointer-events-none disabled:opacity-40"
            >
              {t("grup.resetLayout")}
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
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-red-3 transition-colors hover:bg-red-1/20"
            >
              {t("browser.closePane")}
            </button>
          </div>
        );
      })()}
    </div>
  );
}
