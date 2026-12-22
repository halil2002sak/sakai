// app.tsx - sakai kabugu: Chrome benzeri sekme modeli (her sekme bir uygulama/arac).
import { APP_NAME } from "./brand";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  VARSAYILAN,
  anahtarAyarla,
  appsApi,
  havuz,
  saglik,
  threadApi,
  urlAyarla,
  type Mesaj,
  type ModelSatir,
} from "./api";
import { ceviri, type Dil } from "./i18n";
import {
  ArrowUpIcon,
  BookOpenIcon,
  Button,
  CpuIcon,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  GlobeIcon,
  Grid2x2Icon,
  HistoryIcon,
  HomeIcon,
  IconButton,
  ImageIcon,
  Input,
  KeyIcon,
  MessageSquareIcon,
  PaletteIcon,
  PanelLeftIcon,
  PlusIcon,
  RotateCwIcon,
  SaveIcon,
  Select,
  SettingsIcon,
  TerminalIcon,
  TrashIcon,
  UserIcon,
  XIcon,
} from "monocolor/react";
import { LogoMark } from "./icons";
import { Palette, type Komut } from "./palette";
import { SettingsView, type AyarBolum } from "./settings";
import { BrowserView } from "./browser";
import { ThemesView } from "./themes";
import { HAZIR_TEMALAR, temalariOku, temaUygula, type Tema } from "./theme";
import { ChatPane } from "./chat";
import { SessionsView } from "./sessions";
import { LogsView } from "./logs";
import { StudioView } from "./studio";
import { studioAl, studioDosyaYaz, studioNormalize, studioUzakUygula, studioYaz, type StudioDoc } from "./studio-state";
import { svgDenDoc } from "./studio-svg";
import { ideOlayGonder } from "./ide-bus";
import { devYakala } from "./devmode";
import { wasmHazirla } from "./geometri4/core/wasm";
import { SAKAI_BILGI } from "./knowledge";
import { ConfirmDialog, InfoDialog, type Onay } from "./info";
import { winApi, type ShellDef } from "./win";
import { type Gezinti } from "./shell/types";
import { oku, yaz, saat } from "./shell/storage";
import { buildCommands } from "./shell/komutlar";
import { useHotkeys } from "./shell/useHotkeys";
import { useThreads } from "./shell/useThreads";
import { useAyarlar } from "./shell/useAyarlar";
import { Segmented } from "./ui";
import { TabWorkbench } from "./shell/TabWorkbench";
import { AppRail } from "./shell/AppRail";
import { IcSekmeCubugu } from "./shell/IcSekmeCubugu";
import { sekmeleriGrupla, yeniSekmeId, TEKIL_TURLER, type Sekme, type SekmeTuru } from "./tabs";
import {
  okuCalismaAlani,
  yazCalismaAlanlari,
  bosWorkbench,
  yeniAlanId,
  yeniGrupId,
  type CalismaAlani,
  type CalismaAlaniGrup,
} from "./workspaces";
import { FilesTab } from "./tabs/FilesTab";
import { EditorTab } from "./tabs/EditorTab";
import { TerminalTab } from "./tabs/TerminalTab";
import { ModelsTab } from "./tabs/ModelsTab";
import { ApiTab } from "./tabs/ApiTab";
import { ProfileTab } from "./tabs/ProfileTab";
import { DocsTab } from "./tabs/DocsTab";
import { GrupTab, grupPaneGecerliMi, paneEtiket, paneIkon, yeniGrupPaneId, type GrupPaneTuru } from "./tabs/GrupTab";
import { aiKapsamAyarla, aiKapsamAl } from "./ai-scope";
import { WelcomeScreen } from "./welcome";
import { PreviewTab } from "./tabs/PreviewTab";
import type { Panel, PanelKind } from "./canvas-state";
import { MAKS_PANE, paneGridStil, paneOzelSinif } from "./pane-grid";

const SURUM = "v1.0";

const GRUP_SABLONLARI: { anahtar: string; panes: string[] }[] = [
  { anahtar: "kod", panes: ["files", "editor", "terminal"] },
  { anahtar: "arastirma", panes: ["chat", "browser"] },
  { anahtar: "sohbet", panes: ["chat", "files"] },
  { anahtar: "bos", panes: ["empty"] },
];

function MasaustuEkrani() {
  const dil = oku<Dil>("sakai_lang", "tr");
  const t = ceviri(dil);
  return (
    <div className="masaustu-ekran">
      <div className="masaustu-kutu">
        <div className="masaustu-ad">{APP_NAME}</div>
        <p>{t("app.desktopOnly")}</p>
        <p className="masaustu-not">{t("app.desktopOnlyHint")}</p>
      </div>
    </div>
  );
}

function dosyaListesiOku(anahtar: string): { path: string; ad: string }[] {
  try {
    const j = JSON.parse(localStorage.getItem(anahtar) || "[]") as unknown;
    if (!Array.isArray(j)) return [];
    return j
      .filter((f): f is { path: string; ad?: string } => Boolean(f) && typeof (f as { path?: unknown }).path === "string")
      .map((f) => ({ path: f.path, ad: typeof f.ad === "string" && f.ad ? f.ad : (f.path.split("/").pop() ?? f.path) }));
  } catch {
    return [];
  }
}

type TarayiciPane = { id: string; url: string; ad: string };
type TarayiciSekme = { id: string; panes: TarayiciPane[]; aktifPaneId: string };

function yeniTarayiciPaneId(): string {
  return `br-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function yeniTarayiciSekmeId(): string {
  return `bt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function yeniTarayiciSekme(): TarayiciSekme {
  const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: "", ad: "" };
  return { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
}

function tarayiciVerisiOku(): { tabs: TarayiciSekme[]; aktifId: string } {
  try {
    const ham = localStorage.getItem("sakai_tarayici_sekmeler");
    if (!ham) return { tabs: [], aktifId: "" };
    const j = JSON.parse(ham) as unknown;
    if (!Array.isArray(j)) return { tabs: [], aktifId: "" };
    const tabs: TarayiciSekme[] = [];
    const paneEsleme = new Map<string, string>();
    const kullanilanPane = new Set<string>();
    const tekilPane = (id: string) => {
      let p = id || yeniTarayiciPaneId();
      while (kullanilanPane.has(p)) p = yeniTarayiciPaneId();
      kullanilanPane.add(p);
      return p;
    };
    for (let i = 0; i < j.length; i++) {
      const x = j[i] as Record<string, unknown> | null;
      if (!x || typeof x !== "object") continue;
      if (Array.isArray(x.panes)) {
        const panes: TarayiciPane[] = [];
        for (const hamPane of x.panes) {
          const p = hamPane as Record<string, unknown> | null;
          if (!p || typeof p !== "object") continue;
          panes.push({
            id: tekilPane(typeof p.id === "string" ? p.id : ""),
            url: typeof p.url === "string" ? p.url : "",
            ad: typeof p.ad === "string" ? p.ad : "",
          });
        }
        if (!panes.length) continue;
        let tid = typeof x.id === "string" && x.id ? x.id : yeniTarayiciSekmeId();
        while (tabs.some((t) => t.id === tid)) tid = yeniTarayiciSekmeId();
        const aktifPaneId =
          typeof x.aktifPaneId === "string" && panes.some((p) => p.id === x.aktifPaneId)
            ? x.aktifPaneId
            : panes[0]!.id;
        tabs.push({ id: tid, panes, aktifPaneId });
      } else if (typeof x.url === "string" || typeof x.id === "string") {
        // Eski duz sayfa kaydi -> tek panelli sekme
        const paneId = tekilPane(typeof x.id === "string" ? x.id : "");
        const pane: TarayiciPane = {
          id: paneId,
          url: typeof x.url === "string" ? x.url : "",
          ad: typeof x.ad === "string" ? x.ad : "",
        };
        let tabId = `bt-${paneId}`;
        while (tabs.some((t) => t.id === tabId)) tabId = yeniTarayiciSekmeId();
        tabs.push({ id: tabId, panes: [pane], aktifPaneId: paneId });
        paneEsleme.set(paneId, tabId);
      }
    }
    const hamAktif = localStorage.getItem("sakai_tarayici_aktif") ?? "";
    const eslenen = paneEsleme.get(hamAktif);
    const hedef = eslenen ?? hamAktif;
    const aktifId = tabs.some((t) => t.id === hedef) ? hedef : (tabs[tabs.length - 1]?.id ?? "");
    return { tabs, aktifId };
  } catch {
    return { tabs: [], aktifId: "" };
  }
}

export function App() {
  const A = useAyarlar();
  const { dil, setDil, ai, setAi, ozelTemalar, setOzelTemalar, temaId, setTemaId, temalar, aktifTema, model, setModel } = A;
  const [gateway, setGateway] = useState(() => localStorage.getItem("sakai_url") || VARSAYILAN);
  const [acik, setAcik] = useState(false);
  const [modeller, setModeller] = useState<ModelSatir[]>([]);
  const [calismaIlk] = useState(() => okuCalismaAlani());
  const [calismaAlanlari, setCalismaAlanlari] = useState<CalismaAlani[]>(calismaIlk.alanlar);
  const [calismaGruplari, setCalismaGruplari] = useState<CalismaAlaniGrup[]>(calismaIlk.gruplar);
  const [aktifCalismaId, setAktifCalismaId] = useState(calismaIlk.aktifId);
  const alanlarRef = useRef(calismaAlanlari);
  alanlarRef.current = calismaAlanlari;
  const gruplarRef = useRef(calismaGruplari);
  gruplarRef.current = calismaGruplari;
  const aktifAlanRef = useRef(aktifCalismaId);
  aktifAlanRef.current = aktifCalismaId;
  const [tabState, setTabState] = useState(() => {
    const a = calismaIlk.alanlar.find((x) => x.id === calismaIlk.aktifId) ?? calismaIlk.alanlar[0]!;
    return { sekmeler: a.sekmeler, aktifId: a.aktifId };
  });
  const tabsRef = useRef(tabState);
  tabsRef.current = tabState;
  const sekmeler = tabState.sekmeler;
  const aktifId = tabState.aktifId;
  const aktifSekme = sekmeler.find((s) => s.id === aktifId) ?? sekmeler[0]!;
  const aktifCalismaAlani = calismaAlanlari.find((a) => a.id === aktifCalismaId);

  useEffect(() => {
    const alan = calismaAlanlari.find((a) => a.id === aktifCalismaId);
    const ad = alan?.ad ?? "";
    if (aktifSekme.tur === "group") {
      aiKapsamAyarla({
        workspaceId: aktifCalismaId,
        workspaceAd: ad,
        workbenchId: aktifSekme.id,
        panes: (aktifSekme.panes ?? []).map((p) => ({ id: p.id, tur: p.tur })),
      });
    } else if (grupPaneGecerliMi(aktifSekme.tur)) {
      aiKapsamAyarla({
        workspaceId: aktifCalismaId,
        workspaceAd: ad,
        workbenchId: aktifSekme.id,
        panes: [{ id: aktifSekme.id, tur: aktifSekme.tur }],
      });
    } else {
      aiKapsamAyarla({ workspaceId: aktifCalismaId, workspaceAd: ad, workbenchId: aktifSekme.id, panes: [] });
    }
  }, [aktifCalismaId, calismaAlanlari, aktifSekme.id, aktifSekme.tur, aktifSekme.panes]);
  const [kirliDosyalar, setKirliDosyalar] = useState<Record<string, boolean>>({});
  const [kokDizin, setKokDizin] = useState(() => localStorage.getItem("sakai_klasor") ?? "");
  const [logSekme, setLogSekme] = useState<"etkinlik" | "gelistirici">("etkinlik");

  useEffect(() => {
    if (!modeller.length) return;
    if (model !== "auto" && !modeller.some((m) => m.ref === model)) {
      setModel("auto");
      localStorage.setItem("sakai_model", "auto");
    }
  }, [modeller, model, setModel]);

  useEffect(() => {
    document.title = APP_NAME;
    devYakala();
    void wasmHazirla();
    void winApi()
      ?.api?.key?.()
      .then((k) => {
        if (k) anahtarAyarla(k);
      })
      .catch(() => {});
  }, []);

  const [isim, setIsim] = useState(() => localStorage.getItem("sakai_isim") ?? "");
  function isimAyarla(v: string) {
    setIsim(v);
    localStorage.setItem("sakai_isim", v);
  }
  function avatarAyarla(v: string) {
    setAvatar(v);
    if (v) localStorage.setItem("sakai_avatar", v);
    else localStorage.removeItem("sakai_avatar");
  }
  const [olaylar, setOlaylar] = useState<string[]>(() => {
    const kayit = oku<unknown>("sakai_olaylar", []);
    return Array.isArray(kayit)
      ? kayit.filter((x): x is string => typeof x === "string").slice(0, 200)
      : [];
  });
  const [bilgi, setBilgi] = useState("");
  const [secilenModel, setSecilenModel] = useState("");
  const [why, setWhy] = useState<{ mesajlar: Mesaj[]; index: number } | null>(null);
  const [shell, setShell] = useState(() => localStorage.getItem("sakai_shell") ?? "pwsh");
  const [shells, setShells] = useState<ShellDef[]>([]);
  const [arsiv, setArsiv] = useState(false);
  const [infoAcik, setInfoAcik] = useState(false);
  const [onay, setOnay] = useState<Onay | null>(null);
  const [gezinti, setGezinti] = useState<Gezinti[]>(() => oku<Gezinti[]>("sakai_gezinti", []));
  const [paletAcik, setPaletAcik] = useState(false);
  const [ayarHedef, setAyarHedef] = useState<{ bolum: AyarBolum; n: number } | null>(null);
  const [yenile, setYenile] = useState(0);
  const [avatar, setAvatar] = useState(() => localStorage.getItem("sakai_avatar") ?? "");
  const [welcome, setWelcome] = useState(() => !localStorage.getItem("sakai_welcome_done"));
  const [anaSoru, setAnaSoru] = useState("");
  const [chatTaslak, setChatTaslak] = useState("");
  const [editorDosyalar, setEditorDosyalar] = useState(() => dosyaListesiOku("sakai_editor_dosyalar"));
  const [aktifEditorPath, setAktifEditorPath] = useState(() => localStorage.getItem("sakai_editor_aktif") ?? "");
  const [onizlemeDosyalar, setOnizlemeDosyalar] = useState(() => dosyaListesiOku("sakai_onizleme_dosyalar"));
  const [aktifOnizlemePath, setAktifOnizlemePath] = useState(() => localStorage.getItem("sakai_onizleme_aktif") ?? "");
  const [tarayiciIlk] = useState(() => tarayiciVerisiOku());
  const [tarayiciSekmeler, setTarayiciSekmeler] = useState<TarayiciSekme[]>(tarayiciIlk.tabs);
  const [aktifTarayiciId, setAktifTarayiciId] = useState(tarayiciIlk.aktifId);
  const [tarayiciMenu, setTarayiciMenu] = useState<{
    tip: "tab" | "pane";
    x: number;
    y: number;
    tabId: string;
    paneId?: string;
  } | null>(null);
  const tarayiciRef = useRef(tarayiciSekmeler);
  tarayiciRef.current = tarayiciSekmeler;
  const aktifTarayiciRef = useRef(aktifTarayiciId);
  aktifTarayiciRef.current = aktifTarayiciId;

  const t = useMemo(() => ceviri(dil), [dil]);

  useEffect(() => {
    yaz("sakai_editor_dosyalar", editorDosyalar);
    localStorage.setItem("sakai_editor_aktif", aktifEditorPath);
  }, [editorDosyalar, aktifEditorPath]);

  useEffect(() => {
    if (!editorDosyalar.length) {
      if (aktifEditorPath) setAktifEditorPath("");
      return;
    }
    if (!editorDosyalar.some((f) => f.path === aktifEditorPath)) {
      setAktifEditorPath(editorDosyalar[editorDosyalar.length - 1]!.path);
    }
  }, [editorDosyalar, aktifEditorPath]);

  useEffect(() => {
    yaz("sakai_onizleme_dosyalar", onizlemeDosyalar);
    localStorage.setItem("sakai_onizleme_aktif", aktifOnizlemePath);
  }, [onizlemeDosyalar, aktifOnizlemePath]);

  useEffect(() => {
    if (!onizlemeDosyalar.length) {
      if (aktifOnizlemePath) setAktifOnizlemePath("");
      return;
    }
    if (!onizlemeDosyalar.some((f) => f.path === aktifOnizlemePath)) {
      setAktifOnizlemePath(onizlemeDosyalar[onizlemeDosyalar.length - 1]!.path);
    }
  }, [onizlemeDosyalar, aktifOnizlemePath]);

  useEffect(() => {
    yaz("sakai_tarayici_sekmeler", tarayiciSekmeler);
    localStorage.setItem("sakai_tarayici_aktif", aktifTarayiciId);
  }, [tarayiciSekmeler, aktifTarayiciId]);

  useEffect(() => {
    if (!tarayiciSekmeler.length) {
      if (aktifTarayiciId) setAktifTarayiciId("");
      return;
    }
    if (!tarayiciSekmeler.some((f) => f.id === aktifTarayiciId)) {
      setAktifTarayiciId(tarayiciSekmeler[tarayiciSekmeler.length - 1]!.id);
    }
  }, [tarayiciSekmeler, aktifTarayiciId]);

  useEffect(() => {
    if (!tarayiciMenu) return;
    const kapat = (e: PointerEvent) => {
      const el = document.querySelector("[data-tarayici-menu]");
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setTarayiciMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTarayiciMenu(null);
    };
    const blur = () => setTarayiciMenu(null);
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", blur);
    };
  }, [tarayiciMenu]);

  useEffect(() => {
    let iptal = false;
    winApi()
      ?.term.shells()
      .then((l) => {
        if (!iptal) setShells(l);
      })
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, []);

  useEffect(() => {
    if (!shells.length) return;
    if (!shells.some((s) => s.id === shell)) {
      const ilk = shells[0]!.id;
      setShell(ilk);
      localStorage.setItem("sakai_shell", ilk);
    }
  }, [shells, shell]);

  useEffect(() => {
    yaz("sakai_olaylar", olaylar);
  }, [olaylar]);

  function olay(yazi: string) {
    setOlaylar((o) => [`${saat()} ${yazi}`, ...o].slice(0, 200));
  }

  // --- calisma alanlari (workspace) ---
  function alanlariKaydet(
    liste: CalismaAlani[],
    gruplar: CalismaAlaniGrup[] = gruplarRef.current,
    aktifAlanId: string = aktifAlanRef.current,
  ) {
    const gecerliIdler = new Set(liste.map((a) => a.id));
    const temizGruplar = gruplar
      .map((g) => ({ ...g, uyeler: g.uyeler.filter((id) => gecerliIdler.has(id)) }))
      .filter((g) => g.uyeler.length >= 2);
    alanlarRef.current = liste;
    gruplarRef.current = temizGruplar;
    aktifAlanRef.current = aktifAlanId;
    setCalismaAlanlari(liste);
    setCalismaGruplari(temizGruplar);
    setAktifCalismaId(aktifAlanId);
    yazCalismaAlanlari({ alanlar: liste, gruplar: temizGruplar, aktifId: aktifAlanId });
  }

  function calismaAlaniSec(id: string) {
    if (id === aktifAlanRef.current) return;
    const hedef = alanlarRef.current.find((a) => a.id === id);
    if (!hedef) return;
    const next = { sekmeler: hedef.sekmeler, aktifId: hedef.aktifId };
    tabsRef.current = next;
    setTabState(next);
    alanlariKaydet(alanlarRef.current, gruplarRef.current, id);
  }

  function calismaAlaniEkle() {
    const sayi = alanlarRef.current.length + 1;
    const bos = bosWorkbench();
    const ws: CalismaAlani = {
      id: yeniAlanId(),
      ad: `${t("workspace.defaultName")} ${sayi}`,
      sekmeler: [bos],
      aktifId: bos.id,
    };
    const yeniListe = [...alanlarRef.current, ws];
    const next = { sekmeler: ws.sekmeler, aktifId: ws.aktifId };
    tabsRef.current = next;
    setTabState(next);
    alanlariKaydet(yeniListe, gruplarRef.current, ws.id);
  }

  function calismaAlaniSil(id: string) {
    if (alanlarRef.current.length <= 1) return;
    const kalan = alanlarRef.current.filter((a) => a.id !== id);
    if (!kalan.length) return;
    const aktifSilindi = aktifAlanRef.current === id;
    const yeniAktifId = aktifSilindi ? kalan[kalan.length - 1]!.id : aktifAlanRef.current;
    const hedef = kalan.find((a) => a.id === yeniAktifId);
    if (!hedef) return;
    if (aktifSilindi) {
      const next = { sekmeler: hedef.sekmeler, aktifId: hedef.aktifId };
      tabsRef.current = next;
      setTabState(next);
    }
    alanlariKaydet(kalan, gruplarRef.current, yeniAktifId);
  }

  function calismaAlaniGrupla(kaynakId: string, hedefId: string) {
    if (kaynakId === hedefId) return;
    const alanlar = alanlarRef.current;
    if (!alanlar.some((a) => a.id === kaynakId) || !alanlar.some((a) => a.id === hedefId)) return;
    let gruplar = [...gruplarRef.current];
    const kaynakGrup = gruplar.find((g) => g.uyeler.includes(kaynakId));
    const hedefGrup = gruplar.find((g) => g.uyeler.includes(hedefId));
    if (kaynakGrup && hedefGrup && kaynakGrup.id === hedefGrup.id) return;
    if (hedefGrup) {
      const yeniUyeler = [...hedefGrup.uyeler];
      const ekle = [...(kaynakGrup?.uyeler ?? []), kaynakId];
      for (const id of ekle) if (!yeniUyeler.includes(id)) yeniUyeler.push(id);
      gruplar = gruplar
        .filter((g) => !kaynakGrup || g.id !== kaynakGrup.id)
        .map((g) => (g.id === hedefGrup.id ? { ...g, uyeler: yeniUyeler } : g));
    } else if (kaynakGrup) {
      const yeniUyeler = kaynakGrup.uyeler.includes(hedefId) ? [...kaynakGrup.uyeler] : [...kaynakGrup.uyeler, hedefId];
      gruplar = gruplar.map((g) => (g.id === kaynakGrup.id ? { ...g, uyeler: yeniUyeler } : g));
    } else {
      gruplar.push({ id: yeniGrupId(), ad: t("workspace.folder"), uyeler: [hedefId, kaynakId] });
    }
    alanlariKaydet(alanlarRef.current, gruplar, aktifAlanRef.current);
  }

  function calismaAlaniGruptanCikar(id: string) {
    const gruplar = gruplarRef.current.map((g) => ({ ...g, uyeler: g.uyeler.filter((x) => x !== id) }));
    alanlariKaydet(alanlarRef.current, gruplar, aktifAlanRef.current);
  }

  function calismaGrubuDagit(grupId: string) {
    const gruplar = gruplarRef.current.filter((g) => g.id !== grupId);
    alanlariKaydet(alanlarRef.current, gruplar, aktifAlanRef.current);
  }

  // --- sekme (workbench) yonetimi ---
  function yazTab(next: { sekmeler: Sekme[]; aktifId: string }) {
    const sirali = { ...next, sekmeler: sekmeleriGrupla(next.sekmeler) };
    tabsRef.current = sirali;
    setTabState(sirali);
    const aktifAlan = aktifAlanRef.current;
    const yeniAlanlar = alanlarRef.current.map((a) =>
      a.id === aktifAlan ? { ...a, sekmeler: sirali.sekmeler, aktifId: sirali.aktifId } : a,
    );
    alanlariKaydet(yeniAlanlar, gruplarRef.current, aktifAlan);
  }

  function sekmeAc(tur: SekmeTuru, ek: Partial<Sekme> = {}): string {
    const cur = tabsRef.current;
    if (tur === "chat" && ek.threadId) {
      const varOlan = cur.sekmeler.find((s) => s.tur === "chat" && s.threadId === ek.threadId);
      if (varOlan) {
        yazTab({ sekmeler: cur.sekmeler, aktifId: varOlan.id });
        return varOlan.id;
      }
    }
    const tekil = TEKIL_TURLER.includes(tur);
    if (tekil) {
      const varOlan = cur.sekmeler.find((s) => s.tur === tur);
      if (varOlan) {
        yazTab({ sekmeler: cur.sekmeler, aktifId: varOlan.id });
        return varOlan.id;
      }
    }
    const id = tekil ? tur : yeniSekmeId(tur);
    const yeni: Sekme = { ...ek, id, tur };
    yazTab({ sekmeler: [...cur.sekmeler, yeni], aktifId: id });
    return id;
  }

  function yeniWorkbenchAc() {
    const yeni = bosWorkbench();
    const cur = tabsRef.current;
    yazTab({ sekmeler: [...cur.sekmeler, yeni], aktifId: yeni.id });
  }

  function sekmeKapat(id: string) {
    const kapanan = tabsRef.current.sekmeler.find((s) => s.id === id);
    if (!kapanan) return;
    const kapat = () => {
      const cur = tabsRef.current;
      const kalan = cur.sekmeler.filter((s) => s.id !== id);
      if (!kalan.length) {
        const yeni = bosWorkbench();
        yazTab({ sekmeler: [yeni], aktifId: yeni.id });
        return;
      }
      let aktif = cur.aktifId;
      if (aktif === id) {
        const eskiIndex = cur.sekmeler.findIndex((s) => s.id === id);
        aktif = kalan[Math.min(eskiIndex, kalan.length - 1)]?.id ?? kalan[0]!.id;
      }
      yazTab({ sekmeler: kalan, aktifId: aktif });
    };
    const editorKirli = kapanan.tur === "editor" && editorDosyalar.some((f) => kirliDosyalar[f.path]);
    if (editorKirli) {
      setOnay({
        baslik: t("ide.unsaved"),
        onay: t("action.close"),
        tehlike: true,
        onYes: () => {
          setKirliDosyalar((eski) => {
            const yeni = { ...eski };
            for (const f of editorDosyalar) delete yeni[f.path];
            return yeni;
          });
          kapat();
        },
      });
    } else {
      if (kapanan.tur === "editor") {
        setKirliDosyalar((eski) => {
          const yeni = { ...eski };
          for (const f of editorDosyalar) delete yeni[f.path];
          return yeni;
        });
      }
      kapat();
    }
  }

  function sekmeKapatCok(ids: string[], hedefAktif?: string) {
    if (!ids.length) return;
    const kapananlar = tabsRef.current.sekmeler.filter((s) => ids.includes(s.id));
    if (!kapananlar.length) return;
    const uygula = () => {
      const cur = tabsRef.current;
      const kalan = cur.sekmeler.filter((s) => !ids.includes(s.id));
      if (!kalan.length) {
        const yeni = bosWorkbench();
        yazTab({ sekmeler: [yeni], aktifId: yeni.id });
        return;
      }
      let aktif = cur.aktifId;
      if (ids.includes(aktif)) {
        aktif =
          hedefAktif && kalan.some((s) => s.id === hedefAktif)
            ? hedefAktif
            : kalan[Math.max(0, cur.sekmeler.findIndex((s) => s.id === aktif) - 1)]?.id ?? kalan[0]!.id;
      }
      yazTab({ sekmeler: kalan, aktifId: aktif });
    };
    if (kapananlar.some((s) => s.tur === "editor") && editorDosyalar.some((f) => kirliDosyalar[f.path])) {
      setOnay({ baslik: t("ide.unsaved"), onay: t("action.close"), tehlike: true, onYes: uygula });
    } else {
      uygula();
    }
  }

  function sekmeKapatDigerleri(id: string) {
    const ids = tabsRef.current.sekmeler.filter((s) => s.id !== id).map((s) => s.id);
    sekmeKapatCok(ids, id);
  }

  function sekmeKapatSag(id: string) {
    const cur = tabsRef.current;
    const idx = cur.sekmeler.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const ids = cur.sekmeler.slice(idx + 1).map((s) => s.id);
    sekmeKapatCok(ids, id);
  }

  function sekmeTasi(fromId: string, toId: string) {
    const cur = tabsRef.current;
    const fromIdx = cur.sekmeler.findIndex((s) => s.id === fromId);
    const toIdx = cur.sekmeler.findIndex((s) => s.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const liste = [...cur.sekmeler];
    const [oge] = liste.splice(fromIdx, 1);
    if (!oge) return;
    liste.splice(toIdx, 0, oge);
    yazTab({ sekmeler: liste, aktifId: cur.aktifId });
  }

  function sekmeGuncelle(id: string, yama: Partial<Sekme>) {
    const cur = tabsRef.current;
    const s = cur.sekmeler.find((x) => x.id === id);
    if (!s) return;
    const yeni: Sekme = { ...s };
    let degisti = false;
    if (yama.url !== undefined && yeni.url !== yama.url) {
      yeni.url = yama.url;
      degisti = true;
    }
    if (yama.ad !== undefined && yeni.ad !== yama.ad) {
      yeni.ad = yama.ad;
      degisti = true;
    }
    if (yama.path !== undefined && yeni.path !== yama.path) {
      yeni.path = yama.path;
      degisti = true;
    }
    if (!degisti) return;
    yazTab({ sekmeler: cur.sekmeler.map((x) => (x.id === id ? yeni : x)), aktifId: cur.aktifId });
  }

  function sekmeyeGit(id: string) {
    const cur = tabsRef.current;
    if (cur.aktifId === id) return;
    yazTab({ sekmeler: cur.sekmeler, aktifId: id });
  }

  function openChat(threadId?: string) {
    const cur = tabsRef.current;
    if (threadId) {
      const varOlan = cur.sekmeler.find(
        (s) =>
          (s.tur === "chat" && s.threadId === threadId) ||
          (s.tur === "group" && s.panes?.some((p) => p.tur === "chat" && p.threadId === threadId)),
      );
      if (varOlan) {
        sekmeyeGit(varOlan.id);
        return;
      }
      const pane = { id: yeniGrupPaneId(), tur: "chat" as const, threadId };
      sekmeAc("group", { panes: [pane] });
      return;
    }
    const bosPane = cur.sekmeler.find(
      (s) => s.tur === "group" && s.panes?.some((p) => p.tur === "chat" && !p.threadId),
    );
    if (bosPane) {
      sekmeyeGit(bosPane.id);
      return;
    }
    const bos = cur.sekmeler.find((s) => s.tur === "chat" && !s.threadId);
    if (bos) {
      sekmeyeGit(bos.id);
      return;
    }
    const aktif = cur.sekmeler.find((s) => s.id === cur.aktifId);
    if (aktif && aktif.tur === "group" && (!aktif.panes || aktif.panes.length === 0)) {
      const pane = { id: yeniGrupPaneId(), tur: "chat" as const };
      yazTab({
        sekmeler: cur.sekmeler.map((s) => (s.id === aktif.id ? { ...s, panes: [pane] } : s)),
        aktifId: aktif.id,
      });
      return;
    }
    const pane = { id: yeniGrupPaneId(), tur: "chat" as const };
    sekmeAc("group", { panes: [pane] });
  }

  function openFiles() {
    uygulamaAc("files");
  }

  function gitHome() {
    const mevcut = tabsRef.current.sekmeler.find((s) => s.tur === "home");
    if (mevcut) sekmeyeGit(mevcut.id);
    else sekmeAc("home");
  }

  function openGroup(anahtar: string) {
    const sablon = GRUP_SABLONLARI.find((x) => x.anahtar === anahtar) ?? GRUP_SABLONLARI[0]!;
    const panes = sablon.panes.map((tur) => ({ id: yeniGrupPaneId(), tur }));
    sekmeAc("group", { panes });
  }

  function uygulamaAc(tur: GrupPaneTuru) {
    const cur = tabsRef.current;
    const aktif = cur.sekmeler.find((s) => s.id === cur.aktifId);
    if (aktif && aktif.tur === "group" && (!aktif.panes || aktif.panes.length === 0)) {
      const pane = { id: yeniGrupPaneId(), tur };
      yazTab({
        sekmeler: cur.sekmeler.map((s) => (s.id === aktif.id ? { ...s, panes: [pane] } : s)),
        aktifId: aktif.id,
      });
      return;
    }
    const mevcut = cur.sekmeler.find(
      (s) => s.tur === "group" && s.panes?.length === 1 && s.panes[0]!.tur === tur && !s.panes[0]!.threadId,
    );
    if (mevcut) {
      sekmeyeGit(mevcut.id);
      return;
    }
    const pane = { id: yeniGrupPaneId(), tur };
    sekmeAc("group", { panes: [pane] });
  }

  function openPreview(path: string) {
    if (!path) return;
    setKokDizin(localStorage.getItem("sakai_klasor") ?? kokDizin);
    const ad = path.split("/").pop() ?? path;
    setOnizlemeDosyalar((l) => (l.some((f) => f.path === path) ? l : [...l, { path, ad }]));
    setAktifOnizlemePath(path);
    sekmeAc("preview");
  }

  function onizlemeDosyaKapat(path: string) {
    setOnizlemeDosyalar((l) => l.filter((f) => f.path !== path));
  }

  function editorDosyaKapat(path: string) {
    const kapat = () => {
      setEditorDosyalar((l) => l.filter((f) => f.path !== path));
      setKirliDosyalar((eski) => {
        if (!eski[path]) return eski;
        const yeni = { ...eski };
        delete yeni[path];
        return yeni;
      });
    };
    if (kirliDosyalar[path]) {
      setOnay({ baslik: t("ide.unsaved"), onay: t("action.close"), tehlike: true, onYes: kapat });
    } else {
      kapat();
    }
  }

  function openEditor(path: string) {
    if (!path) return;
    setKokDizin(localStorage.getItem("sakai_klasor") ?? kokDizin);
    const ad = path.split("/").pop() ?? path;
    setEditorDosyalar((l) => (l.some((f) => f.path === path) ? l : [...l, { path, ad }]));
    setAktifEditorPath(path);
    sekmeAc("editor");
  }

  function openTerminal(command?: string) {
    uygulamaAc("terminal");
    if (command) ideOlayGonder({ tip: "command", command });
  }

  function openStudio() {
    uygulamaAc("studio");
  }

  async function openStudioFile(path: string) {
    const a = winApi();
    if (!a || !path) return;
    try {
      const icerik = await a.files.read(path);
      const ad = path.split("/").pop() ?? path;
      const kucuk = ad.toLowerCase();
      let d: StudioDoc | null = null;
      if (kucuk.endsWith(".svg")) d = await svgDenDoc(icerik, ad.replace(/\.svg$/i, ""));
      else if (kucuk.endsWith(".json")) {
        try {
          d = studioNormalize(JSON.parse(icerik) as unknown);
        } catch {
          d = null;
        }
      }
      if (!d) return;
      studioYaz({ ...d, name: ad.replace(/\.(svg|json)$/i, "") });
      studioDosyaYaz({ path, ad });
      uygulamaAc("studio");
    } catch {
      /* dosya okunamadi */
    }
  }

  function tarayiciYaz(liste: TarayiciSekme[]) {
    tarayiciRef.current = liste;
    setTarayiciSekmeler(liste);
  }

  function openBrowser(url?: string) {
    const temiz = (url ?? "").trim();
    const prev = tarayiciRef.current;
    let liste = prev;
    let hedefSekme: TarayiciSekme | null = null;
    let hedefPaneId = "";

    if (temiz) {
      const aktifSekme = prev.find((t) => t.id === aktifTarayiciRef.current);
      const bosPane = aktifSekme?.panes.find((p) => p.id === aktifSekme.aktifPaneId && !p.url);
      if (aktifSekme && bosPane) {
        hedefSekme = {
          ...aktifSekme,
          panes: aktifSekme.panes.map((p) => (p.id === bosPane.id ? { ...p, url: temiz, ad: "" } : p)),
        };
        liste = prev.map((t) => (t.id === aktifSekme.id ? hedefSekme! : t));
        hedefPaneId = bosPane.id;
      } else {
        const varOlan = prev.flatMap((t) => t.panes.map((p) => ({ t, p }))).find(({ p }) => p.url === temiz);
        if (varOlan) {
          hedefPaneId = varOlan.p.id;
          if (varOlan.t.aktifPaneId !== varOlan.p.id) {
            hedefSekme = { ...varOlan.t, aktifPaneId: varOlan.p.id };
            liste = prev.map((t) => (t.id === varOlan.t.id ? hedefSekme! : t));
          } else {
            hedefSekme = varOlan.t;
          }
        }
      }
    } else if (tabsRef.current.sekmeler.some((s) => s.tur === "browser") && prev.length > 0) {
      sekmeAc("browser");
      return;
    }

    if (!hedefSekme) {
      const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: temiz, ad: "" };
      hedefSekme = { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
      hedefPaneId = pane.id;
      liste = [...prev, hedefSekme];
    }

    tarayiciYaz(liste);
    tarayiciRef.current = liste;
    aktifTarayiciRef.current = hedefSekme.id;
    setAktifTarayiciId(hedefSekme.id);
    sekmeAc("browser");
    if (hedefPaneId) {
      const t = tarayiciRef.current.find((x) => x.id === hedefSekme!.id);
      if (t && t.aktifPaneId !== hedefPaneId) {
        tarayiciYaz(tarayiciRef.current.map((x) => (x.id === t.id ? { ...x, aktifPaneId: hedefPaneId } : x)));
      }
    }
  }

  function tarayiciYeni() {
    const yeni = yeniTarayiciSekme();
    tarayiciYaz([...tarayiciRef.current, yeni]);
    setAktifTarayiciId(yeni.id);
    aktifTarayiciRef.current = yeni.id;
  }

  function tarayiciYeniUrl(url: string) {
    const temiz = url.trim();
    if (!/^https?:\/\//i.test(temiz)) return;
    const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: temiz, ad: "" };
    const yeni: TarayiciSekme = { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
    tarayiciYaz([...tarayiciRef.current, yeni]);
    aktifTarayiciRef.current = yeni.id;
    setAktifTarayiciId(yeni.id);
    sekmeAc("browser");
  }

  function tarayiciKapat(id: string) {
    const prev = tarayiciRef.current;
    const idx = prev.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const kalan = prev.filter((t) => t.id !== id);
    tarayiciYaz(kalan);
    if (aktifTarayiciRef.current === id) {
      const yeniAktif = kalan[Math.min(idx, kalan.length - 1)]?.id ?? "";
      aktifTarayiciRef.current = yeniAktif;
      setAktifTarayiciId(yeniAktif);
    }
  }

  function tarayiciGuncelle(paneId: string, url: string, ad: string) {
    let degisti = false;
    const guncel = tarayiciRef.current;
    const yeni = guncel.map((t) => {
      const idx = t.panes.findIndex((p) => p.id === paneId);
      if (idx < 0) return t;
      const p = t.panes[idx]!;
      if (p.url === url && p.ad === ad) return t;
      degisti = true;
      return { ...t, panes: t.panes.map((x) => (x.id === paneId ? { ...x, url, ad } : x)) };
    });
    if (!degisti) return;
    tarayiciRef.current = yeni;
    setTarayiciSekmeler(yeni);
  }

  function tarayiciPaneOdakla(tabId: string, paneId: string) {
    const guncel = tarayiciRef.current;
    let yeni = guncel;
    const t = guncel.find((x) => x.id === tabId);
    if (t && t.aktifPaneId !== paneId) {
      yeni = guncel.map((x) => (x.id === tabId ? { ...x, aktifPaneId: paneId } : x));
      tarayiciRef.current = yeni;
      setTarayiciSekmeler(yeni);
    }
    if (aktifTarayiciRef.current !== tabId) {
      aktifTarayiciRef.current = tabId;
      setAktifTarayiciId(tabId);
    }
  }

  function tarayiciBol(tabId: string) {
    const guncel = tarayiciRef.current;
    const t = guncel.find((x) => x.id === tabId);
    if (!t || t.panes.length >= MAKS_PANE) return;
    const pane: TarayiciPane = { id: yeniTarayiciPaneId(), url: "", ad: "" };
    tarayiciYaz(guncel.map((x) => (x.id === tabId ? { ...x, panes: [...x.panes, pane], aktifPaneId: pane.id } : x)));
  }

  function tarayiciPaneKapat(tabId: string, paneId: string) {
    const guncel = tarayiciRef.current;
    const t = guncel.find((x) => x.id === tabId);
    if (!t) return;
    if (t.panes.length <= 1) {
      tarayiciKapat(tabId);
      return;
    }
    const idx = t.panes.findIndex((p) => p.id === paneId);
    if (idx < 0) return;
    const kalan = t.panes.filter((p) => p.id !== paneId);
    const aktifPaneId =
      t.aktifPaneId === paneId ? (kalan[Math.min(idx, kalan.length - 1)]?.id ?? kalan[0]!.id) : t.aktifPaneId;
    tarayiciYaz(guncel.map((x) => (x.id === tabId ? { ...x, panes: kalan, aktifPaneId } : x)));
  }

  function tarayiciSekmeBirlestir(kaynakId: string, hedefId: string) {
    if (kaynakId === hedefId) return;
    const liste = tarayiciRef.current;
    const kaynak = liste.find((t) => t.id === kaynakId);
    const hedef = liste.find((t) => t.id === hedefId);
    if (!kaynak || !hedef) return;
    const bos = MAKS_PANE - hedef.panes.length;
    if (bos <= 0) return;
    const tasinacak = kaynak.panes.slice(0, bos);
    const kalan = kaynak.panes.slice(bos);
    const yeniHedef: TarayiciSekme = {
      ...hedef,
      panes: [...hedef.panes, ...tasinacak],
      aktifPaneId: tasinacak[tasinacak.length - 1]?.id ?? hedef.aktifPaneId,
    };
    const yeniListe = liste
      .map((t) => {
        if (t.id === hedefId) return yeniHedef;
        if (t.id === kaynakId && kalan.length) {
          return {
            ...kaynak,
            panes: kalan,
            aktifPaneId: kalan.some((p) => p.id === kaynak.aktifPaneId) ? kaynak.aktifPaneId : kalan[0]!.id,
          };
        }
        return t;
      })
      .filter((t) => !(t.id === kaynakId && !kalan.length));
    tarayiciYaz(yeniListe);
    aktifTarayiciRef.current = hedefId;
    setAktifTarayiciId(hedefId);
  }

  function tarayiciPaneTasi(kaynakTabId: string, paneId: string, hedefTabId: string) {
    if (kaynakTabId === hedefTabId) return;
    const liste = tarayiciRef.current;
    const kaynak = liste.find((t) => t.id === kaynakTabId);
    const hedef = liste.find((t) => t.id === hedefTabId);
    if (!kaynak || !hedef || hedef.panes.length >= MAKS_PANE) return;
    const idx = kaynak.panes.findIndex((p) => p.id === paneId);
    if (idx < 0) return;
    const pane = kaynak.panes[idx]!;
    const yeniHedef: TarayiciSekme = { ...hedef, panes: [...hedef.panes, pane], aktifPaneId: pane.id };
    if (kaynak.panes.length <= 1) {
      const yeniListe = liste.filter((t) => t.id !== kaynakTabId).map((t) => (t.id === hedefTabId ? yeniHedef : t));
      tarayiciYaz(yeniListe);
    } else {
      const kalan = kaynak.panes.filter((p) => p.id !== paneId);
      const yeniKaynak: TarayiciSekme = {
        ...kaynak,
        panes: kalan,
        aktifPaneId:
          kaynak.aktifPaneId === paneId
            ? (kalan[Math.min(idx, kalan.length - 1)]?.id ?? kalan[0]!.id)
            : kaynak.aktifPaneId,
      };
      tarayiciYaz(
        liste.map((t) => (t.id === kaynakTabId ? yeniKaynak : t.id === hedefTabId ? yeniHedef : t)),
      );
    }
    aktifTarayiciRef.current = hedefTabId;
    setAktifTarayiciId(hedefTabId);
  }

  function tarayiciPaneAyir(tabId: string, paneId: string) {
    const liste = tarayiciRef.current;
    const t = liste.find((x) => x.id === tabId);
    if (!t || t.panes.length <= 1) return;
    const idx = t.panes.findIndex((p) => p.id === paneId);
    if (idx < 0) return;
    const pane = t.panes[idx]!;
    const kalan = t.panes.filter((p) => p.id !== paneId);
    const yeniTab: TarayiciSekme = { id: yeniTarayiciSekmeId(), panes: [pane], aktifPaneId: pane.id };
    const yeniKaynak: TarayiciSekme = {
      ...t,
      panes: kalan,
      aktifPaneId:
        t.aktifPaneId === paneId ? (kalan[Math.min(idx, kalan.length - 1)]?.id ?? kalan[0]!.id) : t.aktifPaneId,
    };
    const yeniListe = liste.map((x) => (x.id === tabId ? yeniKaynak : x));
    const sira = yeniListe.findIndex((x) => x.id === tabId);
    yeniListe.splice(sira + 1, 0, yeniTab);
    tarayiciYaz(yeniListe);
    aktifTarayiciRef.current = yeniTab.id;
    setAktifTarayiciId(yeniTab.id);
  }

  function tarayiciDigerPaneleriKapat(tabId: string, paneId: string) {
    const liste = tarayiciRef.current;
    const t = liste.find((x) => x.id === tabId);
    if (!t || t.panes.length <= 1) return;
    const pane = t.panes.find((p) => p.id === paneId);
    if (!pane) return;
    tarayiciYaz(liste.map((x) => (x.id === tabId ? { ...x, panes: [pane], aktifPaneId: pane.id } : x)));
  }

  function tarayiciDigerSekmeleriKapat(id: string) {
    const hedef = tarayiciRef.current.find((t) => t.id === id);
    if (!hedef) return;
    tarayiciYaz([hedef]);
    aktifTarayiciRef.current = id;
    setAktifTarayiciId(id);
  }

  function openLogs() {
    uygulamaAc("logs");
  }

  function openSettings(bolum?: AyarBolum) {
    if (bolum) setAyarHedef({ bolum, n: Date.now() });
    uygulamaAc("settings");
  }

  function openModels() {
    uygulamaAc("models");
  }

  function openApi() {
    uygulamaAc("api");
  }

  function openProfile() {
    uygulamaAc("profile");
  }

  function openDocs() {
    uygulamaAc("docs");
  }

  function welcomeBitir(modelsAc = false) {
    localStorage.setItem("sakai_welcome_done", "1");
    setWelcome(false);
    const cur = tabsRef.current;
    const mevcutHome = cur.sekmeler.find((x) => x.tur === "home");
    const home: Sekme = mevcutHome ?? { id: yeniSekmeId("home"), tur: "home" };
    let liste = [home, ...cur.sekmeler.filter((x) => x.id !== home.id)];
    let aktifId = home.id;
    if (modelsAc) {
      const mevcutModels = liste.find((x) => x.tur === "models");
      const m: Sekme = mevcutModels ?? { id: "models", tur: "models" };
      if (!mevcutModels) liste = [...liste, m];
      aktifId = m.id;
    }
    yazTab({ sekmeler: liste, aktifId });
  }

  function kurulumTekrar() {
    localStorage.removeItem("sakai_welcome_done");
    setWelcome(true);
  }

  function chatTaslakla(metin: string) {
    const m = metin.trim();
    if (!m || !ai) return;
    openChat();
    setChatTaslak(m);
    window.setTimeout(() => setChatTaslak(""), 700);
  }

  function uygulamaSec(u: "chat" | "ide" | "studio" | "browser" | "logs" | "settings") {
    if (u === "chat") openChat();
    else if (u === "ide") openFiles();
    else if (u === "studio") openStudio();
    else if (u === "browser") openBrowser();
    else if (u === "logs") openLogs();
    else openSettings();
  }

  function panelAc(kind: PanelKind, ek?: Partial<Panel>) {
    if (!ai && (kind === "chat" || kind === "sessions" || kind === "logs")) return;
    if (kind === "chat") {
      openChat(ek?.threadId);
      return;
    }
    if (kind === "sessions") {
      uygulamaAc("sessions");
      return;
    }
    if (kind === "browser") {
      if (ek?.url) openBrowser(ek.url);
      else uygulamaAc("browser");
      return;
    }
    if (kind === "settings") {
      openSettings();
      return;
    }
    if (kind === "ide") {
      openFiles();
      return;
    }
    if (kind === "studio") {
      openStudio();
      return;
    }
    openLogs();
  }

  function yeniSohbet() {
    if (!ai) return;
    openChat();
  }

  function sohbetAc(id: string) {
    if (!ai) return;
    openChat(id);
  }

  async function oturumSil(id: string) {
    setOnay({
      baslik: arsiv ? t("session.deleteForever") : t("session.delete"),
      metin: arsiv ? undefined : t("session.archiveConfirm"),
      onay: arsiv ? t("session.deleteForever") : t("session.archive"),
      tehlike: arsiv,
      onYes: () => {
        void silOnay(id);
      },
    });
  }

  async function silOnay(id: string) {
    const ok = await T.sil(id);
    if (!ok) return;
    const cur = tabsRef.current;
    if (cur.sekmeler.some((s) => s.tur === "chat" && s.threadId === id)) {
      yazTab({
        sekmeler: cur.sekmeler.map((s) => (s.tur === "chat" && s.threadId === id ? { ...s, threadId: undefined } : s)),
        aktifId: cur.aktifId,
      });
    }
  }

  async function oturumGeriAl(id: string) {
    await T.geriAl(id);
  }

  function ayarAc(b: AyarBolum) {
    openSettings(b);
  }

  function siteAc(url: string) {
    openBrowser(url);
  }

  function gezintiEkle(url: string, ad?: string) {
    if (!url) return;
    let host = url;
    try {
      host = new URL(url).host.replace(/^www\./, "");
    } catch {
      /* adres degil */
    }
    const etiket = (ad ?? "").trim().slice(0, 48) || host;
    const hostOf = (u: string) => {
      try {
        return new URL(u).host.replace(/^www\./, "");
      } catch {
        return u;
      }
    };
    setGezinti((l) => {
      const y = [{ url, ad: etiket }, ...l.filter((x) => hostOf(x.url) !== host)].slice(0, 8);
      yaz("sakai_gezinti", y);
      return y;
    });
  }

  const T = useThreads(gateway, arsiv, olay);
  const threads = T.threads;
  const threadlerYukle = T.yukle;

  useEffect(() => {
    let iptal = false;
    async function dene() {
      const ok = await saglik(gateway);
      if (!iptal) setAcik(ok);
    }
    dene();
    const z = setInterval(dene, 5000);
    return () => {
      iptal = true;
      clearInterval(z);
    };
  }, [gateway]);

  useEffect(() => {
    let iptal = false;
    async function yukle() {
      try {
        const m = await havuz.modeller(gateway);
        if (iptal) return;
        setModeller(m.items ?? []);
        olay(`pools: ${m.count ?? 0} models, ${threads.length} threads`);
      } catch (e) {
        if (!iptal) olay(`pool error: ${(e as Error).message}`);
      }
    }
    yukle();
    return () => {
      iptal = true;
    };
  }, [gateway, yenile]);

  useEffect(() => {
    const a = winApi();
    const root = localStorage.getItem("sakai_klasor");
    if (!root || !a) return;
    a.files
      .setRoot(root)
      .then(() => appsApi.workspace(gateway, root).catch(() => {}))
      .catch(() => {
        localStorage.removeItem("sakai_klasor");
        setKokDizin("");
      });
  }, [gateway]);

  useEffect(() => {
    const eslesir = (p: string | undefined, path: string) =>
      Boolean(p) && (p === path || p!.startsWith(path + "/"));
    const silindi = (e: Event) => {
      const path = (e as CustomEvent<{ path: string }>).detail?.path;
      if (!path) return;
      setEditorDosyalar((l) => l.filter((f) => !eslesir(f.path, path)));
      setOnizlemeDosyalar((l) => l.filter((f) => !eslesir(f.path, path)));
      setKirliDosyalar((eski) => {
        let degisti = false;
        const yeni = { ...eski };
        for (const k of Object.keys(yeni)) {
          if (eslesir(k, path)) {
            delete yeni[k];
            degisti = true;
          }
        }
        return degisti ? yeni : eski;
      });
      const cur = tabsRef.current;
      const kalan = cur.sekmeler.filter((s) => !((s.tur === "editor" || s.tur === "preview") && eslesir(s.path, path)));
      if (kalan.length === cur.sekmeler.length) return;
      if (!kalan.length) {
        const yeni = bosWorkbench();
        yazTab({ sekmeler: [yeni], aktifId: yeni.id });
        return;
      }
      const aktif = kalan.some((s) => s.id === cur.aktifId) ? cur.aktifId : kalan[0]!.id;
      yazTab({ sekmeler: kalan, aktifId: aktif });
    };
    const yenidenAd = (e: Event) => {
      const d = (e as CustomEvent<{ from: string; to: string }>).detail;
      if (!d) return;
      const cevir = (p: string) => (p === d.from ? d.to : p.startsWith(d.from + "/") ? d.to + p.slice(d.from.length) : p);
      setEditorDosyalar((l) =>
        l.map((f) => {
          const yeniPath = cevir(f.path);
          return yeniPath === f.path ? f : { ...f, path: yeniPath, ad: yeniPath.split("/").pop() ?? f.ad };
        }),
      );
      setOnizlemeDosyalar((l) =>
        l.map((f) => {
          const yeniPath = cevir(f.path);
          return yeniPath === f.path ? f : { ...f, path: yeniPath, ad: yeniPath.split("/").pop() ?? f.ad };
        }),
      );
      setAktifEditorPath((p) => (p ? cevir(p) : p));
      setAktifOnizlemePath((p) => (p ? cevir(p) : p));
      const cur = tabsRef.current;
      let degisti = false;
      const sekmeler = cur.sekmeler.map((s) => {
        if (
          (s.tur === "editor" || s.tur === "preview") &&
          s.path &&
          (s.path === d.from || s.path.startsWith(d.from + "/"))
        ) {
          degisti = true;
          const yeniPath = s.path === d.from ? d.to : d.to + s.path.slice(d.from.length);
          return { ...s, path: yeniPath, ad: yeniPath.split("/").pop() ?? yeniPath };
        }
        return s;
      });
      if (degisti) yazTab({ sekmeler, aktifId: cur.aktifId });
    };
    window.addEventListener("sakai:file-deleted", silindi);
    window.addEventListener("sakai:file-renamed", yenidenAd);
    return () => {
      window.removeEventListener("sakai:file-deleted", silindi);
      window.removeEventListener("sakai:file-renamed", yenidenAd);
    };
  }, []);

  // AI Chat'in uygulama mudahaleleri: yalniz odakli workbench paneleri kapsaminda
  useEffect(() => {
    if (!ai) return;
    let iptal = false;
    const calis = async () => {
      try {
        const r = await appsApi.inbox(gateway);
        if (iptal) return;
        for (const it of r.items) {
          const aktif = tabsRef.current.sekmeler.find((s) => s.id === tabsRef.current.aktifId);
          const paneler = aktif?.tur === "group" ? (aktif.panes ?? []) : [];
          const kapsam = aiKapsamAl();
          const terminalHedef =
            paneler.find((p) => p.tur === "terminal" && p.id === kapsam.focusedPaneId) ??
            paneler.find((p) => p.tur === "terminal");
          if (it.action === "browser.open" && it.url) {
            if (aktif?.tur === "group") {
              if (paneler.some((p) => p.tur === "browser")) {
                window.dispatchEvent(new CustomEvent("sakai:grup-browser-git", { detail: { url: it.url } }));
                olay(`app: browser ${it.url}`);
              }
            } else if (aktif?.tur === "browser") {
              openBrowser(it.url);
              olay(`app: browser ${it.url}`);
            }
          } else if (it.action === "app.open" && it.app === "ide") {
            if (it.path) {
              if (aktif?.tur === "group" && paneler.some((p) => p.tur === "editor")) {
                window.dispatchEvent(new CustomEvent("sakai:grup-dosya-ac", { detail: { path: it.path } }));
                olay(`app: editor ${it.path}`);
              } else if (aktif?.tur === "editor" || aktif?.tur === "files") {
                openEditor(it.path);
                olay(`app: editor ${it.path}`);
              }
            }
            if (it.command && terminalHedef) {
              window.dispatchEvent(
                new CustomEvent("sakai:term-komut", { detail: { paneKey: terminalHedef.id, command: it.command } }),
              );
              olay(`app: terminal ${it.command}`);
            }
          } else if (it.action === "ide.command" && it.command) {
            if (aktif?.tur === "group" && terminalHedef) {
              window.dispatchEvent(
                new CustomEvent("sakai:term-komut", { detail: { paneKey: terminalHedef.id, command: it.command } }),
              );
              olay(`app: terminal ${it.command}`);
            } else if (aktif?.tur === "terminal") {
              window.dispatchEvent(
                new CustomEvent("sakai:term-komut", { detail: { paneKey: "legacy-terminal", command: it.command } }),
              );
              olay(`app: terminal ${it.command}`);
            }
          } else if (it.action === "studio.apply" && it.data) {
            studioUzakUygula(it.data);
            olay("app: studio guncellendi");
          }
        }
      } catch {
        /* gateway kapali olabilir */
      }
    };
    const z = setInterval(() => void calis(), 1500);
    void calis();
    return () => {
      iptal = true;
      clearInterval(z);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gateway, ai]);

  useHotkeys({
    togglePalette: () => setPaletAcik((v) => !v),
    openSettings: () => ayarAc("general"),
    newChat: () => yeniSohbet(),
    closeActiveTab: () => sekmeKapat(tabsRef.current.aktifId),
    openSessions: () => {
      sekmeAc("sessions");
    },
    openLogs: () => openLogs(),
    openApi: () => openApi(),
  });

  function dilSec(d: Dil) {
    setDil(d);
    yaz("sakai_lang", d);
  }

  function aiAyarla(v: boolean) {
    setAi(v);
    yaz("sakai_ai", v);
  }

  function temaSec(id: string) {
    setTemaId(id);
    localStorage.setItem("sakai_tema", id);
  }

  function temaKaydet(tema: Tema) {
    setOzelTemalar((l) => {
      const y = l.some((x) => x.id === tema.id) ? l.map((x) => (x.id === tema.id ? tema : x)) : [...l, tema];
      yaz("sakai_temalar", y);
      return y;
    });
    temaSec(tema.id);
  }

  function temaSil(id: string) {
    setOzelTemalar((l) => {
      const y = l.filter((x) => x.id !== id);
      yaz("sakai_temalar", y);
      return y;
    });
    if (temaId === id) temaSec("graphite");
  }

  function kaydetAdres(v: string) {
    const temiz = urlAyarla(v);
    localStorage.setItem("sakai_url", temiz);
    setGateway(temiz);
    olay(`gateway: ${temiz}`);
  }

  const etkinModel = model === "auto" || modeller.some((m) => m.ref === model) ? model : "auto";
  const ayar = { model: etkinModel, instructions: SAKAI_BILGI, isim };

  const komutlar: Komut[] = useMemo(() => {
    const liste = buildCommands({
      t,
      dil,
      model,
      models: modeller,
      yeniSohbet,
      ayarAc,
      openModels,
      openApi,
      openProfile,
      openDocs,
      openGroup,
      panelAc,
      setInfoAcik,
      setOlaylar,
      setModel: (ref: string) => {
        setModel(ref);
        localStorage.setItem("sakai_model", ref);
      },
      dilSec,
    });
    if (!ai) {
      const gizli = ["chat", "models", "connections", "log"];
      return liste.filter((c) => !gizli.includes(c.id) && !c.id.startsWith("model-"));
    }
    return liste;
  }, [t, dil, model, modeller.length, ai]);

  function modelSec(ref: string) {
    setModel(ref);
    localStorage.setItem("sakai_model", ref);
  }

  function tarayiciGit(url: string) {
    if (!aktifSekme || aktifSekme.tur !== "browser") return;
    sekmeGuncelle(aktifSekme.id, { url, ad: "" });
  }

  const hostOf = (u: string) => {
    try {
      return new URL(u).host.replace(/^www\./, "");
    } catch {
      return u;
    }
  };

  function sekmeBaslik(s: Sekme): string {
    if (s.tur === "home") return t("shell.newTab");
    if (s.tur === "chat") return threads.find((x) => x.id === s.threadId)?.title || t("tab.chat");
    if (s.tur === "sessions") return t("tab.sessions");
    if (s.tur === "group") {
      const ps = s.panes ?? [];
      if (!ps.length) return t("tab.blank");
      if (ps.length === 1 && grupPaneGecerliMi(ps[0]!.tur) && ps[0]!.tur !== "empty") {
        return paneEtiket(ps[0]!.tur, t);
      }
      return t("tab.group");
    }
    if (s.tur === "files") return t("tab.files");
    if (s.tur === "editor") {
      const f = editorDosyalar.find((x) => x.path === aktifEditorPath);
      return f?.ad || t("tab.editor");
    }
    if (s.tur === "preview") {
      const f = onizlemeDosyalar.find((x) => x.path === aktifOnizlemePath);
      return f?.ad || t("tab.preview");
    }
    if (s.tur === "terminal") return t("tab.terminal");
    if (s.tur === "studio") return t("tab.studio");
    if (s.tur === "browser") {
      const tb = tarayiciSekmeler.find((x) => x.id === aktifTarayiciId);
      const p = tb?.panes.find((x) => x.id === tb.aktifPaneId) ?? tb?.panes[0];
      return p?.ad || (p?.url ? hostOf(p.url) : "") || t("tab.browser");
    }
    if (s.tur === "models") return t("tab.models");
    if (s.tur === "api") return t("tab.api");
    if (s.tur === "profile") return t("tab.profile");
    if (s.tur === "docs") return t("tab.docs");
    if (s.tur === "logs") return t("tab.logs");
    return t("tab.settings");
  }

  function sekmeIkon(s: Sekme): ReactNode {
    if (s.tur === "home") return <HomeIcon size="xs" />;
    if (s.tur === "chat") return <MessageSquareIcon size="xs" />;
    if (s.tur === "sessions") return <MessageSquareIcon size="xs" />;
    if (s.tur === "group") {
      const ps = s.panes ?? [];
      if (ps.length === 1 && grupPaneGecerliMi(ps[0]!.tur) && ps[0]!.tur !== "empty") return paneIkon(ps[0]!.tur);
      return <Grid2x2Icon size="xs" />;
    }
    if (s.tur === "files") return <FolderIcon size="xs" />;
    if (s.tur === "editor") return <FileIcon size="xs" />;
    if (s.tur === "preview") return <ImageIcon size="xs" />;
    if (s.tur === "terminal") return <TerminalIcon size="xs" />;
    if (s.tur === "studio") return <PaletteIcon size="xs" />;
    if (s.tur === "browser") return <GlobeIcon size="xs" />;
    if (s.tur === "models") return <CpuIcon size="xs" />;
    if (s.tur === "api") return <KeyIcon size="xs" />;
    if (s.tur === "profile") return <UserIcon size="xs" />;
    if (s.tur === "docs") return <BookOpenIcon size="xs" />;
    if (s.tur === "logs") return <HistoryIcon size="xs" />;
    return <SettingsIcon size="xs" />;
  }

  const ekleOgeleri: { tur: SekmeTuru; ad: string; aciklama: string; ikon: ReactNode }[] = [
    { tur: "chat", ad: t("tab.chat"), aciklama: t("home.hint.chat"), ikon: <MessageSquareIcon size="sm" /> },
    { tur: "files", ad: t("tab.files"), aciklama: t("home.hint.files"), ikon: <FolderIcon size="sm" /> },
    { tur: "terminal", ad: t("tab.terminal"), aciklama: t("home.hint.terminal"), ikon: <TerminalIcon size="sm" /> },
    { tur: "studio", ad: t("tab.studio"), aciklama: t("home.hint.studio"), ikon: <PaletteIcon size="sm" /> },
    { tur: "browser", ad: t("tab.browser"), aciklama: t("home.hint.browser"), ikon: <GlobeIcon size="sm" /> },
    { tur: "models", ad: t("tab.models"), aciklama: t("home.hint.models"), ikon: <CpuIcon size="sm" /> },
    { tur: "docs", ad: t("tab.docs"), aciklama: t("home.hint.docs"), ikon: <BookOpenIcon size="sm" /> },
    { tur: "logs", ad: t("tab.logs"), aciklama: t("home.hint.logs"), ikon: <HistoryIcon size="sm" /> },
    { tur: "settings", ad: t("tab.settings"), aciklama: t("home.hint.settings"), ikon: <SettingsIcon size="sm" /> },
  ];

  // --- aktif sekmeye ozel arac cubugu ---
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
        <Segmented
          size="sm"
          value={logSekme}
          options={[
            { value: "etkinlik" as const, label: t("logs.tab.activity") },
            { value: "gelistirici" as const, label: t("logs.tab.dev") },
          ]}
          onChange={setLogSekme}
        />
        {logSekme === "etkinlik" && (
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

  // --- sekme icerikleri (hepsi mount kalir, yalniz aktif gorunur) ---
  const bolumler: [AyarBolum, string][] = [
    ["general", "settings.general"],
    ["appearance", "theme.title"],
    ["advanced", "settings.advanced"],
  ];

  function ayarlarGorunumu(): ReactNode {
    return (
                <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
                  <aside className="flex w-[200px] shrink-0 flex-col overflow-y-auto border-r border-border bg-surface">
                    {bolumler.map(([bolum, anahtar]) => {
                      const secili = ayarHedef?.bolum === bolum;
                      return (
                        <button
                          key={bolum}
                          type="button"
                          onClick={() => setAyarHedef({ bolum, n: Date.now() })}
                          className={`relative border-b border-border px-3 py-2.5 text-left text-[12px] transition-colors last:border-b-0 ${
                            secili ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"
                          }`}
                        >
                          {secili && <span className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-accent" />}
                          {t(anahtar)}
                        </button>
                      );
                    })}
                  </aside>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                    <SettingsView
                      gateway={gateway}
                      onGateway={kaydetAdres}
                      lang={dil}
                      onLang={dilSec}
                      ai={ai}
                      onAi={aiAyarla}
                      shell={shell}
                      shells={shells}
                      onShell={(v) => {
                        setShell(v);
                        localStorage.setItem("sakai_shell", v);
                      }}
                      version={SURUM}
                      hedef={ayarHedef?.bolum ?? null}
                      hedefAnahtar={ayarHedef?.n ?? 0}
                      onReplayWelcome={kurulumTekrar}
                      themes={
                        <ThemesView
                          temalar={temalar}
                          aktifId={aktifTema.id}
                          duzenle
                          onSec={temaSec}
                          onKaydet={temaKaydet}
                          onSil={(id) =>
                            setOnay({
                              baslik: t("theme.deleteAsk"),
                              onay: t("theme.delete"),
                              tehlike: true,
                              onYes: () => temaSil(id),
                            })
                          }
                          t={t}
                        />
                      }
                      t={t}
                    />
                  </div>
                </div>
    );
  }

  function digerPaneIcerik(tur: GrupPaneTuru): ReactNode {
    if (tur === "preview") {
      return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {onizlemeDosyalar.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
              <ImageIcon size="lg" className="text-faint" />
              <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("preview.noFiles")}</p>
              <Button variant="primary" size="sm" className="gap-1.5" onClick={openFiles}>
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
                <PreviewTab t={t} path={f.path} onEdit={openEditor} onStudio={(p) => void openStudioFile(p)} />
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
            onArsiv={setArsiv}
            onOpen={sohbetAc}
            onNew={yeniSohbet}
            onDelete={(id) => void oturumSil(id)}
            onRestore={(id) => void oturumGeriAl(id)}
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
            onModel={modelSec}
            onChanged={() => setYenile((n) => n + 1)}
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
            onName={isimAyarla}
            avatar={avatar}
            onAvatar={avatarAyarla}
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
            onCloseWhy={() => setWhy(null)}
            onClear={() => setOlaylar([])}
            sekme={logSekme}
            onSekme={setLogSekme}
            t={t}
          />
        </div>
      );
    }
    if (tur === "settings") {
      return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{ayarlarGorunumu()}</div>
      );
    }
    return null;
  }

  const icerik = (
    <>
      {sekmeler.map((s) => {
        const gorunur = s.id === aktifId;
        const sinif = `min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${gorunur ? "flex" : "hidden"}`;
        if (s.tur === "home") {
          const saat = new Date().getHours();
          const anahtar =
            saat < 5 ? "night" : saat < 12 ? "morning" : saat < 18 ? "afternoon" : saat < 23 ? "evening" : "night";
          const selam = `${t(`home.${anahtar}`)}${isim ? `, ${isim}` : ""}`;
          const hizli = ekleOgeleri.filter((o) => o.tur !== "logs");
          const gonder = () => {
            const m = anaSoru.trim();
            if (!m) return;
            setAnaSoru("");
            chatTaslakla(m);
          };
          return (
            <div key={s.id} className={sinif}>
              <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
                <div className="mx-auto flex min-h-full w-full max-w-[1240px] items-stretch gap-10 px-8 py-9">
                  <aside className="hidden w-[214px] shrink-0 flex-col gap-7 lg:flex">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-border bg-surface text-text">
                        <LogoMark size={26} />
                      </span>
                      <div className="flex min-w-0 flex-col">
                        <span className="text-[12px] font-semibold tracking-tight text-text">{APP_NAME}</span>
                        <span className="truncate text-[10px] text-faint">{t("home.sub")}</span>
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                        {t("home.status")}
                      </span>
                      <span className="font-mono text-[11px] text-muted">
                        {acik ? t("status.connected") : t("status.offline")}
                      </span>
                      <span className="truncate font-mono text-[10.5px] text-faint" title={model}>
                        {model}
                      </span>
                    </div>
                    <nav className="flex flex-col gap-0.5">
                      <span className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                        {t("home.apps")}
                      </span>
                      {hizli.map((o) => (
                        <button
                          key={o.tur}
                          type="button"
                          onClick={() => uygulamaAc(o.tur as GrupPaneTuru)}
                          title={o.aciklama}
                          className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[12px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
                        >
                          <span className="shrink-0 text-faint">{o.ikon}</span>
                          <span className="truncate">{o.ad}</span>
                        </button>
                      ))}
                    </nav>
                  </aside>

                  <main className="flex min-h-[420px] min-w-0 flex-1 flex-col items-center justify-center gap-6">
                    <div className="flex flex-col items-center gap-2.5 text-center">
                      <span className="text-text">
                        <LogoMark size={52} />
                      </span>
                      <h1 className="text-[20px] font-semibold tracking-tight text-text">{selam}</h1>
                    </div>
                    <form
                      className="flex w-full max-w-[480px] flex-col gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        gonder();
                      }}
                    >
                      <div className="flex h-11 items-center gap-2 rounded-xl border border-border bg-surface pl-3.5 pr-2 transition-colors focus-within:border-border-strong">
                        <Input
                          value={anaSoru}
                          onChange={(e) => setAnaSoru(e.target.value)}
                          placeholder={t("home.prompt")}
                          aria-label={t("home.prompt")}
                          className="h-9 border-0 bg-transparent px-0 text-sm focus:border-transparent"
                        />
                        <IconButton
                          type="submit"
                          variant="primary"
                          size="sm"
                          label={t("home.start")}
                          disabled={!ai || !anaSoru.trim()}
                          className="size-7 shrink-0 rounded-lg"
                        >
                          <ArrowUpIcon size="xs" />
                        </IconButton>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {[1, 2, 3].map((i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => chatTaslakla(t(`scenario.${i}.prompt`))}
                            className="rounded-md px-2 py-1 text-[10.5px] text-faint transition-colors hover:bg-surface-2 hover:text-muted"
                          >
                            {t(`scenario.${i}.ad`)}
                          </button>
                        ))}
                      </div>
                    </form>
                    <section className="flex w-full max-w-[520px] flex-col gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                        {t("grup.templates")}
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {GRUP_SABLONLARI.map((sablon) => (
                          <button
                            key={sablon.anahtar}
                            type="button"
                            onClick={() => openGroup(sablon.anahtar)}
                            className="flex flex-col gap-0.5 rounded-xl border border-border bg-surface px-3 py-2 text-left transition-colors hover:border-border-strong hover:bg-surface-2"
                          >
                            <span className="text-[11.5px] font-medium text-text">{t(`grup.tpl.${sablon.anahtar}`)}</span>
                            <span className="text-[10.5px] leading-snug text-faint">
                              {t(`grup.tpl.${sablon.anahtar}Desc`)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  </main>

                  <aside className="hidden w-[248px] shrink-0 flex-col gap-6 lg:flex">
                    {ai && (
                      <section className="flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                            {t("home.recent")}
                          </span>
                          <button
                            type="button"
                            onClick={() => sekmeAc("sessions")}
                            className="text-[10.5px] text-faint transition-colors hover:text-text"
                          >
                            {t("tab.sessions")}
                          </button>
                        </div>
                        <div className="overflow-hidden rounded-xl border border-border bg-surface">
                          {threads.length === 0 && (
                            <p className="px-3 py-3 text-[11px] text-faint">{t("session.empty")}</p>
                          )}
                          {threads.slice(0, 6).map((th) => (
                            <button
                              key={th.id}
                              type="button"
                              onClick={() => sohbetAc(th.id)}
                              className="flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-surface-2"
                            >
                              <MessageSquareIcon size="xs" className="shrink-0 text-faint" />
                              <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">
                                {th.title || t("session.untitled")}
                              </span>
                              <span className="shrink-0 font-mono text-[9.5px] text-faint">{th.count}</span>
                            </button>
                          ))}
                        </div>
                      </section>
                    )}
                    <section className="flex flex-col gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                        {t("home.workspace")}
                      </span>
                      <span
                        className="truncate rounded-lg border border-border bg-surface px-2.5 py-2 font-mono text-[10.5px] text-muted"
                        title={kokDizin}
                      >
                        {kokDizin || t("files.none")}
                      </span>
                      <button
                        type="button"
                        onClick={() => openFiles()}
                        className="text-left text-[11px] text-muted transition-colors hover:text-text"
                      >
                        {t("home.openIde")} →
                      </button>
                    </section>
                  </aside>
                </div>
              </div>
            </div>
          );
        }
        if (s.tur === "group") {
          return (
            <div key={s.id} className={sinif}>
              <GrupTab
                tabId={s.id}
                ilkPaneler={s.panes}
                aktif={gorunur}
                paneleriKaydet={(panes) => {
                  const cur = tabsRef.current;
                  const mevcut = cur.sekmeler.find((x) => x.id === s.id);
                  if (!mevcut) return;
                  if (JSON.stringify(mevcut.panes ?? []) === JSON.stringify(panes)) return;
                  yazTab({
                    sekmeler: cur.sekmeler.map((x) => (x.id === s.id ? { ...x, panes } : x)),
                    aktifId: cur.aktifId,
                  });
                }}
                t={t}
                dil={dil}
                gateway={gateway}
                shells={shells}
                shell={shell}
                onShell={(v) => {
                  setShell(v);
                  localStorage.setItem("sakai_shell", v);
                }}
                ayar={ayar}
                modeller={modeller}
                model={model}
                onModel={modelSec}
                olay={olay}
                bilgiAyarla={setBilgi}
                secilenModelAyarla={setSecilenModel}
                threadlerYukle={threadlerYukle}
                openLogs={openLogs}
                whyAyarla={setWhy}
                kokDizin={kokDizin}
                onKok={(k) => setKokDizin(k)}
                digerPane={digerPaneIcerik}
                ilkDuzen={s.layout}
                duzeniKaydet={(layout) => {
                  const cur = tabsRef.current;
                  const mevcut = cur.sekmeler.find((x) => x.id === s.id);
                  if (!mevcut) return;
                  if (JSON.stringify(mevcut.layout) === JSON.stringify(layout)) return;
                  yazTab({
                    sekmeler: cur.sekmeler.map((x) => (x.id === s.id ? { ...x, layout } : x)),
                    aktifId: cur.aktifId,
                  });
                }}
              />
            </div>
          );
        }
        if (s.tur === "sessions") {
          return (
            <div key={s.id} className={sinif}>
              <SessionsView
                threads={threads}
                arsiv={arsiv}
                onArsiv={setArsiv}
                onOpen={sohbetAc}
                onNew={yeniSohbet}
                onDelete={(id) => void oturumSil(id)}
                onRestore={(id) => void oturumGeriAl(id)}
                t={t}
              />
            </div>
          );
        }
        if (s.tur === "chat") {
          return (
            <div key={s.id} className={sinif}>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <ChatPane
                  gateway={gateway}
                  threadId={s.threadId ?? ""}
                  taslak={s.id === aktifId ? chatTaslak : undefined}
                  ayar={ayar}
                  t={t}
                  onThread={(id) => {
                    const cur = tabsRef.current;
                    yazTab({
                      sekmeler: cur.sekmeler.map((x) => (x.id === s.id ? { ...x, threadId: id } : x)),
                      aktifId: cur.aktifId,
                    });
                    threadlerYukle();
                  }}
                  onThreads={threadlerYukle}
                  onPick={setSecilenModel}
                  onEvent={olay}
                  onInfo={setBilgi}
                  onWhy={(mesajlar, index) => {
                    setWhy({ mesajlar, index });
                    openLogs();
                  }}
                  onOpenLog={openLogs}
                  modeller={modeller}
                  onModel={modelSec}
                />
              </div>
            </div>
          );
        }
        if (s.tur === "files") {
          return (
            <div key={s.id} className={sinif}>
              <FilesTab
                gateway={gateway}
                t={t}
                onOpenFile={openPreview}
                onKok={(k) => {
                  setKokDizin(k);
                }}
              />
            </div>
          );
        }
        if (s.tur === "preview") {
          return (
            <div key={s.id} className={sinif}>
              {onizlemeDosyalar.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <ImageIcon size="lg" className="text-faint" />
                  <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("preview.noFiles")}</p>
                  <Button variant="primary" size="sm" className="gap-1.5" onClick={openFiles}>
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
                    <PreviewTab
                      t={t}
                      path={f.path}
                      onEdit={openEditor}
                      onStudio={(p) => void openStudioFile(p)}
                    />
                  </div>
                ))
              )}
            </div>
          );
        }
        if (s.tur === "editor") {
          return (
            <div key={s.id} className={sinif}>
              {editorDosyalar.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <FileIcon size="lg" className="text-faint" />
                  <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("editor.empty")}</p>
                  <Button variant="primary" size="sm" className="gap-1.5" onClick={openFiles}>
                    <FolderOpenIcon size="sm" />
                    <span>{t("editor.openFiles")}</span>
                  </Button>
                </div>
              ) : (
                editorDosyalar.map((f) => (
                  <div
                    key={f.path}
                    className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${f.path === aktifEditorPath ? "flex" : "hidden"}`}
                  >
                    <EditorTab
                      t={t}
                      path={f.path}
                      aktif={gorunur && f.path === aktifEditorPath}
                      onDirty={(p, d) =>
                        setKirliDosyalar((eski) => {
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
            </div>
          );
        }
        if (s.tur === "terminal") {
          return (
            <div key={s.id} className={sinif}>
              <TerminalTab
                t={t}
                shell={shell}
                shells={shells}
                onShell={(v) => {
                  setShell(v);
                  localStorage.setItem("sakai_shell", v);
                }}
                aktif={gorunur}
              />
            </div>
          );
        }
        if (s.tur === "studio") {
          return (
            <div key={s.id} className={sinif}>
              <StudioView gateway={gateway} t={t} aktif={gorunur} gomulu />
            </div>
          );
        }
        if (s.tur === "browser") {
          return (
            <div key={s.id} className={sinif}>
              {tarayiciSekmeler.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <GlobeIcon size="lg" className="text-faint" />
                  <p className="max-w-[340px] text-[12px] leading-relaxed text-muted">{t("browser.hint")}</p>
                  <Button variant="primary" size="sm" className="gap-1.5" onClick={() => openBrowser()}>
                    <PlusIcon size="sm" />
                    <span>{t("tab.newBrowser")}</span>
                  </Button>
                </div>
              ) : (
                tarayiciSekmeler.map((tb) => {
                  const tabGorunur = gorunur && tb.id === aktifTarayiciId;
                  const say = tb.panes.length;
                  return (
                    <div
                      key={tb.id}
                      className={`min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${tb.id === aktifTarayiciId ? "flex" : "hidden"}`}
                    >
                      <div className="grid min-h-0 min-w-0 flex-1 gap-px bg-border" style={paneGridStil(say)}>
                        {tb.panes.map((pane, idx) => {
                          const odak = tb.id === aktifTarayiciId && pane.id === (tb.aktifPaneId ?? tb.panes[0]?.id);
                          const paneAd = pane.ad || (pane.url ? hostOf(pane.url) : t("tab.newBrowser"));
                          return (
                            <div
                              key={pane.id}
                              className={`flex min-h-0 min-w-0 flex-col overflow-hidden bg-bg ${paneOzelSinif(idx, say)}`}
                            >
                              {say > 1 && (
                                <div
                                  draggable
                                  onDragStart={(e) => {
                                    e.dataTransfer.setData(
                                      "text/sakai-pane",
                                      JSON.stringify({ tabId: tb.id, paneId: pane.id }),
                                    );
                                    e.dataTransfer.effectAllowed = "move";
                                  }}
                                  onDragOver={(e) => {
                                    if (e.dataTransfer.types.includes("text/sakai-pane")) e.preventDefault();
                                  }}
                                  onDrop={(e) => {
                                    const veri = e.dataTransfer.getData("text/sakai-pane");
                                    if (!veri) return;
                                    e.preventDefault();
                                    try {
                                      const d = JSON.parse(veri) as { tabId?: string; paneId?: string };
                                      if (d.tabId && d.paneId && d.tabId !== tb.id) tarayiciPaneTasi(d.tabId, d.paneId, tb.id);
                                    } catch {
                                      /* */
                                    }
                                  }}
                                  onContextMenu={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setTarayiciMenu({ tip: "pane", x: e.clientX, y: e.clientY, tabId: tb.id, paneId: pane.id });
                                  }}
                                  className={`flex h-7 shrink-0 cursor-grab items-center gap-1.5 border-b border-border px-2 active:cursor-grabbing ${
                                    odak ? "bg-surface-2 text-text" : "bg-surface text-muted"
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => tarayiciPaneOdakla(tb.id, pane.id)}
                                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-[11px]"
                                    title={pane.url || paneAd}
                                  >
                                    <GlobeIcon size="xs" className="shrink-0 text-faint" />
                                    <span className="min-w-0 truncate">{paneAd}</span>
                                    {odak && <span className="size-1.5 shrink-0 rounded-full bg-accent" />}
                                  </button>
                                  <button
                                    type="button"
                                    title={t("browser.closePane")}
                                    aria-label={t("browser.closePane")}
                                    onClick={() => tarayiciPaneKapat(tb.id, pane.id)}
                                    className="grid size-5 shrink-0 place-items-center rounded text-faint transition-colors hover:bg-bg-2 hover:text-text"
                                  >
                                    <XIcon size={11} />
                                  </button>
                                </div>
                              )}
                              <BrowserView
                                id={pane.id}
                                url={pane.url}
                                aktif={tabGorunur}
                                odak={odak}
                                onOdak={() => tarayiciPaneOdakla(tb.id, pane.id)}
                                onYeniSekme={(u) => tarayiciYeniUrl(u)}
                                onUrl={(u, ad) => {
                                  tarayiciGuncelle(pane.id, u, ad ?? "");
                                  if (u) gezintiEkle(u, ad);
                                }}
                                t={t}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          );
        }
        if (s.tur === "logs") {
          return (
            <div key={s.id} className={sinif}>
              <LogsView
                olaylar={olaylar}
                bilgi={bilgi}
                why={why}
                onCloseWhy={() => setWhy(null)}
                onClear={() => setOlaylar([])}
                sekme={logSekme}
                onSekme={setLogSekme}
                t={t}
              />
            </div>
          );
        }
        if (s.tur === "models") {
          return (
            <div key={s.id} className={sinif}>
              <ModelsTab
                gateway={gateway}
                modeller={modeller}
                model={model}
                onModel={modelSec}
                onChanged={() => setYenile((n) => n + 1)}
                t={t}
              />
            </div>
          );
        }
        if (s.tur === "api") {
          return (
            <div key={s.id} className={sinif}>
              <ApiTab gateway={gateway} acik={acik} t={t} />
            </div>
          );
        }
        if (s.tur === "profile") {
          return (
            <div key={s.id} className={sinif}>
              <ProfileTab
                name={isim}
                onName={isimAyarla}
                avatar={avatar}
                onAvatar={avatarAyarla}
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
        if (s.tur === "docs") {
          return (
            <div key={s.id} className={sinif}>
              <DocsTab dil={dil} aktif={gorunur} />
            </div>
          );
        }
        return (
          <div key={s.id} className={sinif}>
{ayarlarGorunumu()}          </div>
        );
      })}
    </>
  );

  if (welcome) {
    return (
      <WelcomeScreen
        dil={dil}
        onDil={dilSec}
        isim={isim}
        onIsim={isimAyarla}
        temalar={temalar}
        aktifTemaId={aktifTema.id}
        onTema={temaSec}
        onOpenModels={() => welcomeBitir(true)}
        onDone={() => welcomeBitir(false)}
        t={t}
      />
    );
  }

  const durumKontrol = false;
  const durumCubugu = (
    <>
      <span className="inline-flex min-w-0 shrink-0 items-center gap-1.5">
        <span className={`size-1.5 shrink-0 rounded-full ${acik ? "bg-accent" : "bg-faint"}`} />
        <span className="max-w-[160px] truncate font-medium text-muted">
          {aktifCalismaAlani?.ad ?? t("workspace.defaultName")}
        </span>
      </span>
      <span className="h-3 w-px shrink-0 bg-border" />
      <span className="min-w-0 flex-1 truncate">{sekmeBaslik(aktifSekme)}</span>
      {aktifSekme.tur === "group" && (
        <>
          <span className="shrink-0 font-mono tabular-nums text-faint">
            {(aktifSekme.panes ?? []).length} {t("grup.panes")}
          </span>
          <span className="h-3 w-px shrink-0 bg-border" />
        </>
      )}
      <span className="inline-flex shrink-0 items-center gap-1.5">
        <span className="max-w-[220px] truncate font-mono" title={model}>
          {model}
        </span>
      </span>
    </>
  );

  return (
    <>
      <TabWorkbench
        t={t}
        sekmeler={sekmeler}
        aktifId={aktifId}
        onAktif={sekmeyeGit}
        onKapat={sekmeKapat}
        onKapatDigerleri={sekmeKapatDigerleri}
        onKapatSag={sekmeKapatSag}
        onTasi={sekmeTasi}
        onYeniSekme={yeniWorkbenchAc}
        onPalette={() => setPaletAcik(true)}
        sekmeIkon={sekmeIkon}
        sekmeBaslik={sekmeBaslik}
        ustBar={ustBar}
        ustBarGizle={!ustBar || aktifSekme.tur === "group"}
        ray={
          <AppRail
            t={t}
            logo={
              <button
                type="button"
                onClick={gitHome}
                title={t("tab.home")}
                aria-label={t("tab.home")}
                className="grid size-9 place-items-center rounded-xl border border-transparent text-text transition-colors hover:border-border hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <LogoMark size={26} />
              </button>
            }
            alanlar={calismaAlanlari.map((a) => ({ id: a.id, ad: a.ad }))}
            gruplar={calismaGruplari}
            aktifId={aktifCalismaId}
            avatar={avatar}
            isim={isim}
            profilAktif={aktifSekme.tur === "profile"}
            onSec={calismaAlaniSec}
            onEkle={calismaAlaniEkle}
            onSil={calismaAlaniSil}
            onGrupla={calismaAlaniGrupla}
            onGruptanCikar={calismaAlaniGruptanCikar}
            onGrubuDagit={calismaGrubuDagit}
            onProfil={() => uygulamaAc("profile")}
          />
        }
        icerik={icerik}
        durum={durumCubugu}
        durumKontrol={durumKontrol}
      />
      {tarayiciMenu && (() => {
        const m = tarayiciMenu;
        const tb = tarayiciSekmeler.find((x) => x.id === m.tabId);
        if (!tb) return null;
        const sol = Math.max(8, Math.min(m.x, window.innerWidth - 230));
        const ust = Math.max(8, Math.min(m.y, window.innerHeight - 190));
        const kap = () => setTarayiciMenu(null);
        const oge = (etiket: string, fn: () => void, devreDisi = false, tehlike = false) => (
          <button
            type="button"
            disabled={devreDisi}
            onClick={() => {
              kap();
              fn();
            }}
            className={`flex w-full items-center rounded-md px-2 py-2 text-left text-[12px] transition-colors disabled:pointer-events-none disabled:opacity-40 ${
              tehlike
                ? "text-red-3 hover:bg-red-1/20"
                : "text-muted hover:bg-surface-2 hover:text-text"
            }`}
          >
            {etiket}
          </button>
        );
        return (
          <div
            data-tarayici-menu
            className="fixed z-[80] w-56 rounded-lg border border-border bg-surface p-1 text-text"
            style={{ left: sol, top: ust }}
          >
            {m.tip === "tab"
              ? (
                  <>
                    {oge(t("browser.split"), () => tarayiciBol(tb.id), tb.panes.length >= MAKS_PANE)}
                    {oge(t("browser.tabMenu.closeTab"), () => tarayiciKapat(tb.id))}
                    {oge(t("browser.tabMenu.closeOthers"), () => tarayiciDigerSekmeleriKapat(tb.id), tarayiciSekmeler.length <= 1)}
                  </>
                )
              : m.paneId
                ? (
                    <>
                      {oge(t("browser.paneMenu.detach"), () => tarayiciPaneAyir(tb.id, m.paneId!), tb.panes.length <= 1)}
                      {oge(t("browser.paneMenu.closeOthers"), () => tarayiciDigerPaneleriKapat(tb.id, m.paneId!), tb.panes.length <= 1)}
                      {oge(t("browser.closePane"), () => tarayiciPaneKapat(tb.id, m.paneId!), false, true)}
                    </>
                  )
                : null}
          </div>
        );
      })()}
      <InfoDialog open={infoAcik} onClose={() => setInfoAcik(false)} gateway={gateway} version={SURUM} t={t} />
      <ConfirmDialog onay={onay} onClose={() => setOnay(null)} t={t} />
      <Palette open={paletAcik} onClose={() => setPaletAcik(false)} commands={komutlar} t={t} />
    </>
  );
}

const kok = document.getElementById("kok");
if (kok) {
  const baslangic = [...HAZIR_TEMALAR, ...temalariOku(oku<unknown>("sakai_temalar", []))];
  const secili = localStorage.getItem("sakai_tema") ?? "graphite";
  temaUygula(baslangic.find((x) => x.id === secili) ?? HAZIR_TEMALAR[0]!);
  createRoot(kok).render(winApi() ? <App /> : <MasaustuEkrani />);
}
