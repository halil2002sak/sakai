// app.tsx - sakai kabugu: pencere basligi, sekmeler, durum cubugu
import { APP_NAME } from "./brand";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  VARSAYILAN,
  anahtarAyarla,
  appsApi,
  havuz,
  saglik,
  threadApi,
  urlAyarla,
  type Blok,
  type Mesaj,
  type ModelSatir,
  type ThreadSatir,
} from "./api";
import { ceviri, type Dil } from "./i18n";
import {
  CodeIcon,
  GlobeIcon,
  HistoryIcon,
  ListIcon,
  MessageSquareIcon,
  PaletteIcon,
  SettingsIcon,
} from "monocolor/react";
import { Wordmark } from "./icons";
import { DuzenTuvali } from "./duzen-tuval";
import { okuDuzen, yazDuzen, type DuzenParca, type ParcaKind } from "./duzen";
import { NotParca, SaatParca, YerlesimParca } from "./parca-widgets";
import { PencereKontrol } from "./shell/PencereKontrol";
import { ModelsPanel } from "./models";
import { EnginePanel } from "./engine";
import { Palette, type Komut } from "./palette";
import { SettingsView, type AyarBolum } from "./settings";
import { BrowserView } from "./browser";
import { ThemesView } from "./themes";
import { HAZIR_TEMALAR, temalariOku, temaUygula, type Tema } from "./theme";
import { ProfileView } from "./profile";
import { ChatPane } from "./chat";
import { SessionsPanel } from "./sessions";
import { LogsView } from "./logs";
import { ApiView } from "./api-view";
import { IdeView } from "./ide";
import { ideOlayGonder } from "./ide-bus";
import { StudioView } from "./studio";
import { studioUzakUygula } from "./studio-state";
import { Workbench, type EkleOge } from "./workbench";
import { okuPanolar, yazPanolar, yeniPanel, TEKIL_PANELLER, sinirlaPanel, type Panel, type PanelKind } from "./canvas-state";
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

const SURUM = "v1.0";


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

export function App() {
  const A = useAyarlar();
  const { dil, setDil, ai, setAi, ozelTemalar, setOzelTemalar, temaId, setTemaId, temalar, aktifTema, model, setModel } = A;
  const [gateway, setGateway] = useState(() => localStorage.getItem("sakai_url") || VARSAYILAN);
  const [acik, setAcik] = useState(false);
  const [modeller, setModeller] = useState<ModelSatir[]>([]);
  const [panolar, setPanolar] = useState<Panel[]>(() => okuPanolar());
  const [duzenleme, setDuzenleme] = useState(false);
  const [duzenParcalar, setDuzenParcalar] = useState<DuzenParca[]>(() => okuDuzen());
  const [widgetThreadId, setWidgetThreadId] = useState(() => localStorage.getItem("sakai_widget_thread") ?? "");
  const [seciliPanel, setSeciliPanel] = useState<string | null>(null);
  const [logSekme, setLogSekme] = useState<"etkinlik" | "gelistirici">("etkinlik");

  // eski/geçersiz model seçimi (örn. lmstudio/...) kaldıysa Auto'ya dön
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
    // anahtar: once localStorage (hazir), sonra Electron preload'undan gercek anahtar
    void winApi()
      ?.api?.key?.()
      .then((k) => { if (k) anahtarAyarla(k); })
      .catch(() => {});
  }, []);

  const [isim, setIsim] = useState(() => localStorage.getItem("sakai_isim") ?? "");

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
  const [ayarMod, setAyarMod] = useState<"view" | "edit">(() =>
    oku<"view" | "edit">("sakai_ayar_duzen", "edit"),
  );
  const [yenile, setYenile] = useState(0);

  const panolarRef = useRef(panolar);
  panolarRef.current = panolar;

  const t = useMemo(() => ceviri(dil), [dil]);

  useEffect(() => {
    yazPanolar(panolar);
  }, [panolar]);

  useEffect(() => {
    yazDuzen(duzenParcalar);
  }, [duzenParcalar]);

  useEffect(() => {
    const yeniden = () => setPanolar((l) => l.map(sinirlaPanel));
    window.addEventListener("resize", yeniden);
    return () => window.removeEventListener("resize", yeniden);
  }, []);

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

  function panelOne(id: string) {
    const enUst = Math.max(0, ...panolarRef.current.map((p) => p.z));
    const p = panolarRef.current.find((x) => x.id === id);
    if (!p || p.z >= enUst) return;
    setPanolar((l) => l.map((x) => (x.id === id ? { ...x, z: enUst + 1 } : x)));
  }

  function panelAc(kind: PanelKind, ek?: Partial<Panel>) {
    if (!ai && (kind === "chat" || kind === "sessions" || kind === "logs")) return;
    if (TEKIL_PANELLER.includes(kind)) {
      const varOlan = panolarRef.current.find((p) => p.kind === kind);
      if (varOlan) {
        panelOne(varOlan.id);
        setSeciliPanel(varOlan.id);
        return;
      }
    }
    if (kind === "chat" && ek?.threadId) {
      const varOlan = panolarRef.current.find((p) => p.kind === "chat" && p.threadId === ek.threadId);
      if (varOlan) {
        panelOne(varOlan.id);
        setSeciliPanel(varOlan.id);
        return;
      }
    }
    const p = yeniPanel(kind, panolarRef.current, ek);
    setPanolar((l) => [...l, p]);
    setSeciliPanel(p.id);
  }

  function panelGuncelle(id: string, yama: Partial<Panel>) {
    setPanolar((l) => l.map((p) => (p.id === id ? { ...p, ...yama, id: p.id, kind: p.kind } : p)));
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

  // calisma alani kokunu gateway'e bildir (uygulama araclari ayni klasorde calisir)
  useEffect(() => {
    const root = localStorage.getItem("sakai_klasor");
    if (root) void appsApi.workspace(gateway, root).catch(() => {});
  }, [gateway]);

  // uygulama komut kutusu: AI Chat'in uygulama mudahalelerini (browser, IDE, Studio, terminal) uygula
  useEffect(() => {
    if (!ai) return;
    let iptal = false;
    const calis = async () => {
      try {
        const r = await appsApi.inbox(gateway);
        if (iptal) return;
        for (const it of r.items) {
          if (it.action === "browser.open" && it.url) {
            const varOlan = panolarRef.current.find((p) => p.kind === "browser" && p.url === it.url);
            if (varOlan) panelOne(varOlan.id);
            else siteAc(it.url);
            olay(`app: browser ${it.url}`);
          } else if (it.action === "app.open" && it.app) {
            const u = it.app;
            if (u === "chat") {
              panelAc("chat");
            } else if (u === "ide") {
              panelAc("ide");
              if (it.path) ideOlayGonder({ tip: "open", path: it.path, line: it.line });
              else ideOlayGonder({ tip: "refresh" });
              if (it.command) ideOlayGonder({ tip: "command", command: it.command });
            } else if (u === "studio") {
              panelAc("studio");
            } else if (u === "browser") {
              if (it.url && /^https?:\/\//i.test(it.url)) {
                const v = panolarRef.current.find((p) => p.kind === "browser" && p.url === it.url);
                if (v) panelOne(v.id);
                else siteAc(it.url);
              } else {
                panelAc("browser");
              }
            } else if (u === "settings") {
              ayarAc("general");
            } else if (u === "home") {
              panelAc("sessions");
            }
            olay(`app: open ${u}${it.path ? ` ${it.path}` : ""}`);
          } else if (it.action === "ide.command" && it.command) {
            panelAc("ide");
            ideOlayGonder({ tip: "command", command: it.command });
            olay(`app: ide terminal ${it.command}`);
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
    closeActiveTab: () => {
      const id = seciliPanel;
      if (!id) return;
      setPanolar((l) => l.filter((p) => p.id !== id));
      setSeciliPanel(null);
    },
    openSessions: () => panelAc("sessions"),
    openLogs: () => panelAc("logs"),
    openApi: () => ayarAc("api"),
  });

  function ayarYaz(anahtar: string, deger: unknown) {
    yaz(anahtar, deger);
  }



  function dilSec(d: Dil) {
    setDil(d);
    yaz("sakai_lang", d);
  }

  function aiAyarla(v: boolean) {
    setAi(v);
    yaz("sakai_ai", v);
    if (v) return;
    setPanolar((l) => l.filter((p) => p.kind !== "chat" && p.kind !== "sessions" && p.kind !== "logs"));
    setSeciliPanel(null);
  }

  function temaSec(id: string) {
    setTemaId(id);
    localStorage.setItem("sakai_tema", id);
  }

  function temaKaydet(tema: Tema) {
    setOzelTemalar((l) => {
      const y = l.some((x) => x.id === tema.id)
        ? l.map((x) => (x.id === tema.id ? tema : x))
        : [...l, tema];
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



  function ayarAc(b: AyarBolum) {
    setAyarHedef({ bolum: b, n: Date.now() });
    panelAc("settings");
  }

  function ayarModSec(v: "view" | "edit") {
    setAyarMod(v);
    yaz("sakai_ayar_duzen", v);
  }



  function yeniSohbet() {
    if (!ai) return;
    panelAc("chat");
  }

  function sohbetAc(id: string) {
    if (!ai) return;
    panelAc("chat", id ? { threadId: id } : undefined);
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
    const kalan = panolarRef.current.filter((p) => !(p.kind === "chat" && p.threadId === id));
    setPanolar(kalan);
    if (seciliPanel && !kalan.some((p) => p.id === seciliPanel)) setSeciliPanel(null);
  }

  async function oturumGeriAl(id: string) { await T.geriAl(id); }

  function siteAc(url: string) {
    panelAc("browser", { url });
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


  function kaydetAdres(v: string) {
    const temiz = urlAyarla(v);
    localStorage.setItem("sakai_url", temiz);
    setGateway(temiz);
    olay(`gateway: ${temiz}`);
  }

  const komutlar: Komut[] = useMemo(() => {
    const liste = buildCommands({
      t, dil, model, models: modeller,
      yeniSohbet, ayarAc, panelAc, setInfoAcik, setOlaylar,
      setModel: (ref: string) => { setModel(ref); localStorage.setItem("sakai_model", ref); },
      dilSec,
    });
    if (!ai) {
      const gizli = ["chat", "models", "connections", "log"];
      return liste.filter((c) => !gizli.includes(c.id) && !c.id.startsWith("model-"));
    }
    return liste;
  }, [t, dil, model, modeller.length, ai]);

  const etkinModel = model === "auto" || modeller.some((m) => m.ref === model) ? model : "auto";
  const ayar = { model: etkinModel, instructions: SAKAI_BILGI, isim };

  const ekleOgeleri: EkleOge[] = [
    { kind: "chat", ad: t("tab.chat"), ikon: <MessageSquareIcon size="xs" /> },
    { kind: "sessions", ad: t("tab.sessions"), ikon: <ListIcon size="xs" /> },
    { kind: "ide", ad: t("tab.ide"), ikon: <CodeIcon size="xs" /> },
    { kind: "studio", ad: t("tab.studio"), ikon: <PaletteIcon size="xs" /> },
    { kind: "browser", ad: t("tab.browser"), ikon: <GlobeIcon size="xs" /> },
    { kind: "settings", ad: t("tab.settings"), ikon: <SettingsIcon size="xs" /> },
    { kind: "logs", ad: t("tab.logs"), ikon: <HistoryIcon size="xs" /> },
  ];
  const panelIkon = (p: Panel) => ekleOgeleri.find((o) => o.kind === p.kind)?.ikon ?? null;

  function panelBaslik(p: Panel): string {
    if (p.kind === "chat") {
      if (!p.threadId) return t("tab.chat");
      const th = threads.find((x) => x.id === p.threadId);
      return th?.title || t("tab.chat");
    }
    if (p.kind === "sessions") return t("tab.sessions");
    if (p.kind === "ide") return t("tab.ide");
    if (p.kind === "studio") return t("tab.studio");
    if (p.kind === "settings") return t("tab.settings");
    if (p.kind === "logs") return t("tab.logs");
    if (p.url) {
      try {
        return new URL(p.url).host.replace(/^www\./, "");
      } catch {
        return p.url.slice(0, 30);
      }
    }
    return t("tab.browser");
  }

  function panelIcerik(p: Panel) {
    if (p.kind === "chat") {
      return (
        <ChatPane
          gateway={gateway}
          threadId={p.threadId ?? ""}
          ayar={ayar}
          t={t}
          onThread={(id) => {
            panelGuncelle(p.id, { threadId: id });
            threadlerYukle();
          }}
          onThreads={threadlerYukle}
          onPick={setSecilenModel}
          onEvent={olay}
          onInfo={setBilgi}
          onWhy={(mesajlar, index) => setWhy({ mesajlar, index })}
          onOpenLog={() => panelAc("logs")}
          modeller={modeller}
          onModel={(ref) => {
            setModel(ref);
            localStorage.setItem("sakai_model", ref);
          }}
        />
      );
    }
    if (p.kind === "sessions") {
      return (
        <SessionsPanel
          threads={threads}
          arsiv={arsiv}
          aktifId={panolar.find((x) => x.kind === "chat" && x.threadId)?.threadId}
          onArsiv={setArsiv}
          onOpen={sohbetAc}
          onNew={yeniSohbet}
          onDelete={(id) => {
            void oturumSil(id);
          }}
          onRestore={(id) => {
            void oturumGeriAl(id);
          }}
          t={t}
        />
      );
    }
    if (p.kind === "ide") {
      return (
        <IdeView
          gateway={gateway}
          t={t}
          shell={shell}
          shells={shells}
          onShell={(id) => {
            setShell(id);
            localStorage.setItem("sakai_shell", id);
          }}
          aktif
        />
      );
    }
    if (p.kind === "studio") return <StudioView gateway={gateway} t={t} />;
    if (p.kind === "browser") {
      return (
        <BrowserView
          url={p.url ?? ""}
          onUrl={(u, ad) => {
            panelGuncelle(p.id, { url: u });
            gezintiEkle(u, ad);
          }}
          t={t}
        />
      );
    }
    if (p.kind === "logs") {
      return (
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
      );
    }
    return (
      <SettingsView
        gateway={gateway}
        onGateway={kaydetAdres}
        name={isim}
        onName={(v) => {
          setIsim(v);
          localStorage.setItem("sakai_isim", v);
        }}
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
        mod={ayarMod}
        onMod={ayarModSec}
        models={
          <ModelsPanel
            gateway={gateway}
            onChanged={() => setYenile((n) => n + 1)}
            models={modeller}
            model={model}
            onModel={(ref) => {
              setModel(ref);
              localStorage.setItem("sakai_model", ref);
            }}
            duzenle={ayarMod === "edit"}
            t={t}
          />
        }
        account={
          <ProfileView
            name={isim}
            lang={dil}
            gateway={gateway}
            version={SURUM}
            sessions={threads.length}
            messages={threads.reduce((a, x) => a + x.count, 0)}
            models={modeller.length}
            t={t}
          />
        }
        api={<ApiView gateway={gateway} acik={acik} t={t} />}
        themes={
          <ThemesView
            temalar={temalar}
            aktifId={aktifTema.id}
            duzenle={ayarMod === "edit"}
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
        engine={<EnginePanel gateway={gateway} onChanged={() => setYenile((n) => n + 1)} t={t} />}
        t={t}
      />
    );
  }

  const logoDugme = (
    <button
      type="button"
      aria-pressed={duzenleme}
      title={duzenleme ? t("canvas.done") : t("canvas.edit")}
      onClick={() => setDuzenleme((v) => !v)}
      className={
        duzenleme
          ? "flex items-center px-1.5 py-1 text-accent transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
          : "flex items-center rounded-md px-1 py-1 text-white-3 transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
      }
    >
      <Wordmark width={78} />
    </button>
  );

  return (
    <div className="relative flex h-screen w-screen cursor-default flex-col overflow-hidden bg-black-1 text-white-3">
      <div
        aria-hidden
        className={`canvas-dots pointer-events-none absolute inset-0 transition-opacity duration-300 ${
          duzenleme ? "opacity-100" : "opacity-0"
        }`}
      />
      <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
        {duzenleme ? (
          <DuzenTuvali
            t={t}
            parcalar={duzenParcalar}
            icerik={{
              alan: <YerlesimParca t={t} kind="alan" />,
              satir: <YerlesimParca t={t} kind="satir" />,
              sutun: <YerlesimParca t={t} kind="sutun" />,
              bosluk: <YerlesimParca t={t} kind="bosluk" />,
              logo: logoDugme,
              kontrol: <PencereKontrol t={t} />,
              saat: <SaatParca dil={dil} />,
              not: <NotParca t={t} />,
              sohbet: (
                <ChatPane
                  gateway={gateway}
                  threadId={widgetThreadId}
                  ayar={ayar}
                  t={t}
                  onThread={(id) => {
                    setWidgetThreadId(id);
                    localStorage.setItem("sakai_widget_thread", id);
                  }}
                  onThreads={threadlerYukle}
                  onPick={setSecilenModel}
                  onEvent={olay}
                  onInfo={setBilgi}
                  onWhy={(mesajlar, index) => setWhy({ mesajlar, index })}
                  onOpenLog={() => panelAc("logs")}
                  modeller={modeller}
                  onModel={(ref) => {
                    setModel(ref);
                    localStorage.setItem("sakai_model", ref);
                  }}
                />
              ),
            }}
            onParcalar={setDuzenParcalar}
            onBitir={() => setDuzenleme(false)}
          />
        ) : (
          <div className="flex h-full w-full flex-col">
            <header className="flex h-9 shrink-0 items-center justify-between px-3 [-webkit-app-region:drag]">
              {logoDugme}
              <PencereKontrol t={t} />
            </header>
            <div className="min-h-0 flex-1 bg-black-1" />
          </div>
        )}
      </div>
    </div>
  );
}

const kok = document.getElementById("kok");
if (kok) {
  const baslangic = [...HAZIR_TEMALAR, ...temalariOku(oku<unknown>("sakai_temalar", []))];
  const secili = localStorage.getItem("sakai_tema") ?? "graphite";
  temaUygula(baslangic.find((x) => x.id === secili) ?? HAZIR_TEMALAR[0]!);
  // masaustu uygulamasi: tarayicida acilirsa uygulama calismaz, sade ekran gosterilir
  createRoot(kok).render(winApi() ? <App /> : <MasaustuEkrani />);
}
