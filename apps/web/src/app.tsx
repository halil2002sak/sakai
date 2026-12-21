// app.tsx - sakai kabugu: pencere basligi, sekmeler, durum cubugu
import { APP_NAME } from "./brand";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
  Button,
  CodeIcon,
  CommandIcon,
  GlobeIcon,
  HistoryIcon,
  IconButton,
  Kbd,
  MessageSquareIcon,
  PaletteIcon,
  PlusIcon,
  SettingsIcon,
} from "monocolor/react";
import { Workbench, YanBaslik, InfoSatir, type Uygulama } from "./shell/Workbench";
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
import { studioAl, studioDinle, studioUzakUygula } from "./studio-state";
import type { Panel, PanelKind } from "./canvas-state";
import { devYakala } from "./devmode";
import { wasmHazirla } from "./geometri4/core/wasm";
import { SAKAI_BILGI } from "./knowledge";
import { ConfirmDialog, InfoDialog, type Onay } from "./info";
import { winApi, type ShellDef } from "./win";
import { type Gezinti } from "./shell/types";
import { oku, yaz, saat } from "./shell/storage";
import { buildCommands } from "./shell/komutlar";
import { useHotkeys } from "./shell/useHotkeys";
import { Segmented } from "./ui";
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
  const studioDoc = useSyncExternalStore(studioDinle, studioAl, studioAl);
  const [gateway, setGateway] = useState(() => localStorage.getItem("sakai_url") || VARSAYILAN);
  const [acik, setAcik] = useState(false);
  const [modeller, setModeller] = useState<ModelSatir[]>([]);
  const [aktifApp, setAktifApp] = useState<Uygulama>(() => {
    const k = localStorage.getItem("sakai_app");
    return k === "ide" || k === "studio" || k === "browser" || k === "logs" || k === "settings" || k === "chat"
      ? k
      : "chat";
  });
  const [yanlar, setYanlar] = useState<Record<Uygulama, { sol: boolean; sag: boolean }>>(() => {
    const varsayilan: Record<Uygulama, { sol: boolean; sag: boolean }> = {
      chat: { sol: true, sag: false },
      ide: { sol: true, sag: false },
      studio: { sol: true, sag: true },
      browser: { sol: true, sag: false },
      logs: { sol: true, sag: false },
      settings: { sol: true, sag: false },
    };
    try {
      const ham = JSON.parse(localStorage.getItem("sakai_yanlar") || "null");
      if (ham && typeof ham === "object") {
        for (const u of Object.keys(varsayilan) as Uygulama[]) {
          const v = (ham as Record<string, { sol?: boolean; sag?: boolean }>)[u];
          if (v && typeof v.sol === "boolean" && typeof v.sag === "boolean") varsayilan[u] = { sol: v.sol, sag: v.sag };
        }
      }
    } catch {
      /* varsayilan */
    }
    return varsayilan;
  });
  const [altlar, setAltlar] = useState<Record<Uygulama, boolean>>(() => {
    const varsayilan: Record<Uygulama, boolean> = {
      chat: false,
      ide: true,
      studio: false,
      browser: false,
      logs: false,
      settings: false,
    };
    try {
      const ham = JSON.parse(localStorage.getItem("sakai_altlar") || "null");
      if (ham && typeof ham === "object") {
        for (const u of Object.keys(varsayilan) as Uygulama[]) {
          const v = (ham as Record<string, unknown>)[u];
          if (typeof v === "boolean") varsayilan[u] = v;
        }
      }
    } catch {
      /* varsayilan */
    }
    return varsayilan;
  });
  const [tarayiciUrl, setTarayiciUrl] = useState(() => localStorage.getItem("sakai_browser_url") ?? "");
  const [tarayiciAd, setTarayiciAd] = useState(() => localStorage.getItem("sakai_browser_title") ?? "");
  const [widgetThreadId, setWidgetThreadId] = useState(() => localStorage.getItem("sakai_widget_thread") ?? "");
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

  const t = useMemo(() => ceviri(dil), [dil]);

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

  function uygulamaSec(u: Uygulama) {
    setAktifApp(u);
    localStorage.setItem("sakai_app", u);
  }

  function yanDegistir(u: Uygulama, taraf: "sol" | "sag", deger?: boolean) {
    setYanlar((eski) => {
      const yeni = { ...eski, [u]: { ...eski[u], [taraf]: deger ?? !eski[u][taraf] } };
      try {
        localStorage.setItem("sakai_yanlar", JSON.stringify(yeni));
      } catch {
        /* kota */
      }
      return yeni;
    });
  }

  function altDegistir(u: Uygulama, deger?: boolean) {
    setAltlar((eski) => {
      const yeni = { ...eski, [u]: deger ?? !eski[u] };
      try {
        localStorage.setItem("sakai_altlar", JSON.stringify(yeni));
      } catch {
        /* kota */
      }
      return yeni;
    });
  }

  function panelAc(kind: PanelKind, ek?: Partial<Panel>) {
    if (!ai && (kind === "chat" || kind === "sessions" || kind === "logs")) return;
    if (kind === "chat") {
      uygulamaSec("chat");
      if (ek?.threadId) {
        setWidgetThreadId(ek.threadId);
        localStorage.setItem("sakai_widget_thread", ek.threadId);
      }
      return;
    }
    if (kind === "sessions") {
      uygulamaSec("chat");
      yanDegistir("chat", "sol", true);
      return;
    }
    if (kind === "browser") {
      uygulamaSec("browser");
      if (ek?.url) {
        setTarayiciUrl(ek.url);
        localStorage.setItem("sakai_browser_url", ek.url);
      }
      return;
    }
    if (kind === "settings") {
      uygulamaSec("settings");
      return;
    }
    uygulamaSec(kind);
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
            uygulamaSec("browser");
            setTarayiciUrl(it.url);
            localStorage.setItem("sakai_browser_url", it.url);
            olay(`app: browser ${it.url}`);
          } else if (it.action === "app.open" && it.app) {
            const u = it.app;
            if (u === "chat") {
              uygulamaSec("chat");
            } else if (u === "ide") {
              uygulamaSec("ide");
              if (it.path) ideOlayGonder({ tip: "open", path: it.path, line: it.line });
              else ideOlayGonder({ tip: "refresh" });
              if (it.command) ideOlayGonder({ tip: "command", command: it.command });
            } else if (u === "studio") {
              uygulamaSec("studio");
            } else if (u === "browser") {
              uygulamaSec("browser");
              if (it.url && /^https?:\/\//i.test(it.url)) {
                setTarayiciUrl(it.url);
                localStorage.setItem("sakai_browser_url", it.url);
              }
            } else if (u === "settings") {
              ayarAc("general");
            } else if (u === "home") {
              uygulamaSec("chat");
              yanDegistir("chat", "sol", true);
            }
            olay(`app: open ${u}${it.path ? ` ${it.path}` : ""}`);
          } else if (it.action === "ide.command" && it.command) {
            uygulamaSec("ide");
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
    closeActiveTab: () => yanDegistir(aktifApp, "sag", false),
    openSessions: () => {
      uygulamaSec("chat");
      yanDegistir("chat", "sol", true);
    },
    openLogs: () => uygulamaSec("logs"),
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
    if (!v && (aktifApp === "chat" || aktifApp === "logs")) uygulamaSec("settings");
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
    uygulamaSec("settings");
  }

  function ayarModSec(v: "view" | "edit") {
    setAyarMod(v);
    yaz("sakai_ayar_duzen", v);
  }



  function yeniSohbet() {
    if (!ai) return;
    uygulamaSec("chat");
    setWidgetThreadId("");
    localStorage.removeItem("sakai_widget_thread");
  }

  function sohbetAc(id: string) {
    if (!ai) return;
    uygulamaSec("chat");
    setWidgetThreadId(id);
    if (id) localStorage.setItem("sakai_widget_thread", id);
    else localStorage.removeItem("sakai_widget_thread");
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
    if (widgetThreadId === id) {
      setWidgetThreadId("");
      localStorage.removeItem("sakai_widget_thread");
    }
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

  const gosterilen: Uygulama = !ai && (aktifApp === "chat" || aktifApp === "logs") ? "settings" : aktifApp;
  const solAcik = yanlar[gosterilen].sol;
  const sagAcik = yanlar[gosterilen].sag;
  const altAcik = altlar[gosterilen];
  const kokDizin = localStorage.getItem("sakai_klasor") ?? "";
  const kokAd = kokDizin.split(/[\\/]/).filter(Boolean).pop() ?? "";
  const hostOf = (u: string) => {
    try {
      return new URL(u).host.replace(/^www\./, "");
    } catch {
      return u;
    }
  };
  const tarayiciHost = tarayiciUrl ? hostOf(tarayiciUrl) : "";
  const aktifThread = threads.find((x) => x.id === widgetThreadId) ?? null;
  const shellAd = shells.find((s) => s.id === shell)?.ad ?? shell;

  const kisayolSatiri = (k: string, ad: string) => (
    <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted">
      <span>{ad}</span>
      <Kbd>{k}</Kbd>
    </div>
  );

  function modelSec(ref: string) {
    setModel(ref);
    localStorage.setItem("sakai_model", ref);
  }

  function tarayiciGit(url: string) {
    setTarayiciUrl(url);
    localStorage.setItem("sakai_browser_url", url);
  }

  // --- uygulamaya gore ust bar ---
  let ustBar: React.ReactNode = null;
  if (gosterilen === "chat") {
    ustBar = (
      <>
        <MessageSquareIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[11.5px] font-medium text-text">{t("tab.chat")}</span>
        <span className="h-4 w-px shrink-0 bg-border" />
        <span className="max-w-[240px] truncate text-[11px] text-muted">
          {aktifThread?.title || t("cmd.newChat")}
        </span>
        <IconButton label={t("cmd.newChat")} size="sm" variant="ghost" className="size-6 shrink-0" onClick={yeniSohbet}>
          <PlusIcon size="xs" />
        </IconButton>
      </>
    );
  } else if (gosterilen === "ide") {
    ustBar = (
      <>
        <CodeIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[11.5px] font-medium text-text">{t("tab.ide")}</span>
        {kokAd && (
          <>
            <span className="h-4 w-px shrink-0 bg-border" />
            <span className="truncate font-mono text-[10.5px] text-muted">{kokAd}</span>
          </>
        )}
      </>
    );
  } else if (gosterilen === "studio") {
    ustBar = <div id="sakai-studio-ust" className="flex w-[min(80vw,880px)] min-w-0 items-center" />;
  } else if (gosterilen === "browser") {
    ustBar = <div id="sakai-browser-ust" className="flex w-[min(64vw,760px)] min-w-0 items-center" />;
  } else if (gosterilen === "logs") {
    ustBar = (
      <>
        <HistoryIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[11.5px] font-medium text-text">{t("tab.logs")}</span>
        <span className="h-4 w-px shrink-0 bg-border" />
        <span className="font-mono text-[10.5px] tabular-nums text-muted">{olaylar.length}</span>
      </>
    );
  } else {
    ustBar = (
      <>
        <SettingsIcon size="xs" className="shrink-0 text-faint" />
        <span className="shrink-0 text-[11.5px] font-medium text-text">{t("tab.settings")}</span>
        <span className="h-4 w-px shrink-0 bg-border" />
        <Segmented
          size="sm"
          value={ayarMod}
          options={[
            { value: "view" as const, label: t("settings.view") },
            { value: "edit" as const, label: t("settings.edit") },
          ]}
          onChange={ayarModSec}
        />
      </>
    );
  }

  // --- uygulamaya gore sol panel ---
  let solIcerik: React.ReactNode = null;
  if (gosterilen === "chat") {
    solIcerik = (
      <SessionsPanel
        threads={threads}
        arsiv={arsiv}
        aktifId={widgetThreadId}
        onArsiv={setArsiv}
        onOpen={sohbetAc}
        onNew={yeniSohbet}
        onDelete={(id) => void oturumSil(id)}
        onRestore={(id) => void oturumGeriAl(id)}
        t={t}
      />
    );
  } else if (gosterilen === "ide") {
    solIcerik = <div id="sakai-sol-slot" className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden" />;
  } else if (gosterilen === "studio") {
    solIcerik = <div id="sakai-sol-slot" className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden" />;
  } else if (gosterilen === "browser") {
    solIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("shell.history")}</YanBaslik>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {gezinti.length === 0 ? (
            <p className="px-3 py-4 text-[11.5px] leading-relaxed text-faint">{t("shell.noHistory")}</p>
          ) : (
            gezinti.map((g) => {
              const secili = g.url === tarayiciUrl;
              return (
                <button
                  key={g.url}
                  type="button"
                  onClick={() => tarayiciGit(g.url)}
                  className={`flex w-full flex-col gap-0.5 border-b border-border px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-surface-2 ${
                    secili ? "bg-surface-2" : ""
                  }`}
                >
                  <span className={`truncate text-[12px] ${secili ? "text-text" : "text-muted"}`}>{g.ad}</span>
                  <span className="truncate font-mono text-[10px] text-faint">{hostOf(g.url)}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    );
  } else if (gosterilen === "logs") {
    solIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("shell.view")}</YanBaslik>
        <div className="flex flex-col">
          {(["etkinlik", "gelistirici"] as const).map((s) => {
            const secili = logSekme === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setLogSekme(s)}
                className={`relative border-b border-border px-3 py-2.5 text-left text-[12px] transition-colors last:border-b-0 ${
                  secili ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                {secili && <span className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-accent" />}
                {s === "etkinlik" ? t("logs.tab.activity") : t("logs.tab.dev")}
              </button>
            );
          })}
        </div>
        {logSekme === "etkinlik" && (
          <div className="mt-auto p-2">
            <Button variant="outline" size="sm" className="w-full" onClick={() => setOlaylar([])}>
              {t("action.clear")}
            </Button>
          </div>
        )}
      </div>
    );
  } else {
    const bolumler: [AyarBolum, string][] = [
      ["general", "settings.general"],
      ["account", "profile.title"],
      ["appearance", "theme.title"],
      ["models", "models.title"],
      ["engine", "engine.title"],
      ["api", "tab.api"],
      ["advanced", "settings.advanced"],
    ];
    solIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("settings.title")}</YanBaslik>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {bolumler.map(([bolum, anahtar]) => {
            const secili = ayarHedef?.bolum === bolum;
            return (
              <button
                key={bolum}
                type="button"
                onClick={() => {
                  setAyarHedef({ bolum, n: Date.now() });
                  uygulamaSec("settings");
                }}
                className={`relative border-b border-border px-3 py-2.5 text-left text-[12px] transition-colors last:border-b-0 ${
                  secili ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text"
                }`}
              >
                {secili && <span className="absolute bottom-2 left-0 top-2 w-0.5 rounded-full bg-accent" />}
                {t(anahtar)}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // --- uygulamaya gore sag panel ---
  let sagIcerik: React.ReactNode = null;
  if (gosterilen === "chat") {
    sagIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("shell.thread")}</YanBaslik>
        <div className="flex flex-1 flex-col gap-3 p-3">
          <InfoSatir etiket={t("status.model")} deger={etkinModel === "auto" ? t("models.auto") : etkinModel} />
          <InfoSatir etiket={t("status.messages")} deger={aktifThread?.count ?? 0} />
          <InfoSatir etiket={t("shell.gateway")} deger={acik ? t("status.connected") : t("status.offline")} />
          {aktifThread?.title && <p className="text-[11px] leading-relaxed text-faint">{aktifThread.title}</p>}
          <div className="mt-auto">
            <Button variant="outline" size="sm" className="w-full gap-1.5" onClick={yeniSohbet}>
              <PlusIcon size="xs" />
              <span>{t("cmd.newChat")}</span>
            </Button>
          </div>
        </div>
      </div>
    );
  } else if (gosterilen === "ide") {
    sagIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("shell.shortcuts")}</YanBaslik>
        <div className="flex flex-col gap-2 p-3">
          {kisayolSatiri("Ctrl+P", t("ide.quickOpen"))}
          {kisayolSatiri("Ctrl+`", t("ide.terminal"))}
          {kisayolSatiri("Ctrl+S", t("action.save"))}
        </div>
      </div>
    );
  } else if (gosterilen === "studio") {
    sagIcerik = <div id="sakai-sag-slot" className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden" />;
  } else if (gosterilen === "browser") {
    sagIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("shell.page")}</YanBaslik>
        <div className="flex flex-col gap-3 p-3">
          <InfoSatir etiket={t("browser.address")} deger={tarayiciHost || "—"} />
          {tarayiciAd && <p className="line-clamp-2 text-[11px] leading-relaxed text-muted">{tarayiciAd}</p>}
          <p className="text-[11px] leading-relaxed text-faint">Ctrl+L</p>
        </div>
      </div>
    );
  } else if (gosterilen === "logs") {
    sagIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("shell.info")}</YanBaslik>
        <div className="flex flex-col gap-3 p-3">
          <InfoSatir etiket={t("tab.logs")} deger={olaylar.length} />
          <InfoSatir etiket={t("shell.gateway")} deger={acik ? t("status.connected") : t("status.offline")} />
          {bilgi && <p className="break-words text-[11px] leading-relaxed text-faint">{bilgi}</p>}
        </div>
      </div>
    );
  } else {
    sagIcerik = (
      <div className="flex h-full flex-col">
        <YanBaslik>{t("shell.info")}</YanBaslik>
        <div className="flex flex-col gap-3 p-3">
          <InfoSatir etiket={t("shell.gateway")} deger={hostOf(gateway)} />
          <InfoSatir etiket={t("settings.name")} deger={isim || "—"} />
          <InfoSatir etiket={t("shell.info")} deger={SURUM} />
        </div>
      </div>
    );
  }

  // --- ortadaki uygulama icerigi ---
  let icerik: React.ReactNode = null;
  if (gosterilen === "chat") {
    icerik = (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <ChatPane
          gateway={gateway}
          threadId={widgetThreadId}
          ayar={ayar}
          t={t}
          onThread={(id) => {
            setWidgetThreadId(id);
            localStorage.setItem("sakai_widget_thread", id);
            threadlerYukle();
          }}
          onThreads={threadlerYukle}
          onPick={setSecilenModel}
          onEvent={olay}
          onInfo={setBilgi}
          onWhy={(mesajlar, index) => setWhy({ mesajlar, index })}
          onOpenLog={() => uygulamaSec("logs")}
          modeller={modeller}
          onModel={modelSec}
        />
      </div>
    );
  } else if (gosterilen === "ide") {
    icerik = (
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
        solAcik={solAcik}
        altAcik={altAcik}
        onAlt={(v) => altDegistir("ide", v)}
      />
    );
  } else if (gosterilen === "studio") {
    icerik = <StudioView gateway={gateway} t={t} solAcik={solAcik} sagAcik={sagAcik} />;
  } else if (gosterilen === "browser") {
    icerik = (
      <BrowserView
        url={tarayiciUrl}
        onUrl={(u, ad) => {
          tarayiciGit(u);
          setTarayiciAd(ad ?? "");
          localStorage.setItem("sakai_browser_title", ad ?? "");
          gezintiEkle(u, ad);
        }}
        t={t}
      />
    );
  } else if (gosterilen === "logs") {
    icerik = (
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
  } else {
    icerik = (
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
        models={<ModelsPanel gateway={gateway} onChanged={() => setYenile((n) => n + 1)} models={modeller} model={model} onModel={modelSec} duzenle={ayarMod === "edit"} t={t} />}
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

  // --- uygulamaya gore alt panel ---
  let altBaslik = t("shell.info");
  let altIcerik: React.ReactNode = null;
  let altEylemler: React.ReactNode = null;
  if (gosterilen === "chat") {
    altBaslik = t("logs.tab.activity");
    altIcerik = (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {olaylar.length === 0 ? (
          <p className="p-3 text-[11px] text-faint">{t("events.empty")}</p>
        ) : (
          olaylar.map((o, i) => (
            <div key={i} className="border-b border-border px-3 py-1.5 font-mono text-[11px] text-muted last:border-b-0">
              {o}
            </div>
          ))
        )}
      </div>
    );
  } else if (gosterilen === "ide") {
    altBaslik = t("ide.terminal");
    altEylemler = <div id="sakai-alt-eylem" className="flex items-center gap-1.5" />;
    altIcerik = <div id="sakai-alt-slot" className="flex min-h-0 flex-1 flex-col overflow-hidden" />;
  } else if (gosterilen === "studio") {
    altBaslik = t("shell.document");
    altIcerik = (
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <InfoSatir etiket={t("studio.name")} deger={studioDoc.name} />
        <InfoSatir etiket={t("studio.width")} deger={`${studioDoc.width} px`} />
        <InfoSatir etiket={t("studio.height")} deger={`${studioDoc.height} px`} />
        <InfoSatir etiket={t("studio.layers")} deger={studioDoc.elements.length} />
      </div>
    );
  } else if (gosterilen === "browser") {
    altBaslik = t("shell.page");
    altIcerik = (
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <InfoSatir etiket={t("browser.address")} deger={tarayiciHost || "—"} />
        <InfoSatir etiket={t("shell.page")} deger={tarayiciAd || "—"} />
        {tarayiciUrl && <div className="break-all font-mono text-[10.5px] leading-relaxed text-faint">{tarayiciUrl}</div>}
      </div>
    );
  } else if (gosterilen === "logs") {
    altBaslik = t("shell.info");
    altIcerik = (
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <InfoSatir etiket={t("tab.logs")} deger={olaylar.length} />
        <InfoSatir etiket={t("shell.gateway")} deger={acik ? t("status.connected") : t("status.offline")} />
        {bilgi && <div className="break-words text-[11px] leading-relaxed text-faint">{bilgi}</div>}
      </div>
    );
  } else {
    altBaslik = t("shell.info");
    altIcerik = (
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <InfoSatir etiket={t("shell.gateway")} deger={hostOf(gateway)} />
        <InfoSatir etiket={t("settings.name")} deger={isim || "—"} />
        <InfoSatir etiket={t("shell.info")} deger={SURUM} />
      </div>
    );
  }

  // --- uygulamaya gore alt durum cubugu ---
  let durumSol: React.ReactNode = null;
  let durumSag: React.ReactNode = null;
  if (gosterilen === "chat") {
    durumSol = (
      <span className="flex items-center gap-1.5">
        <span className={`size-1.5 rounded-full ${acik ? "bg-accent" : "bg-red-3"}`} />
        {acik ? t("status.connected") : t("status.offline")}
      </span>
    );
    durumSag = (
      <>
        <span>{etkinModel === "auto" ? t("models.auto") : etkinModel}</span>
        <span>
          {aktifThread?.count ?? 0} {t("status.messages")}
        </span>
      </>
    );
  } else if (gosterilen === "ide") {
    durumSol = <span className="truncate">{kokDizin || t("tab.ide")}</span>;
    durumSag = (
      <>
        <span>{shellAd}</span>
      </>
    );
  } else if (gosterilen === "studio") {
    durumSol = <span>{t("tab.studio")}</span>;
    durumSag = (
      <>
        <span>SVG</span>
        <span>PNG</span>
      </>
    );
  } else if (gosterilen === "browser") {
    durumSol = <span className="truncate">{tarayiciHost || t("browser.emptyTitle")}</span>;
    durumSag = (
      <>
        <span>Chromium</span>
      </>
    );
  } else if (gosterilen === "logs") {
    durumSol = <span>{t("tab.logs")}</span>;
    durumSag = (
      <>
        <span>
          {olaylar.length} {t("events.count")}
        </span>
      </>
    );
  } else {
    durumSol = (
      <span className="flex items-center gap-1.5">
        <span className={`size-1.5 rounded-full ${acik ? "bg-accent" : "bg-red-3"}`} />
        {SURUM}
      </span>
    );
    durumSag = (
      <>
        <span>{hostOf(gateway)}</span>
        <span>{dil === "tr" ? "Türkçe" : "English"}</span>
      </>
    );
  }

  return (
    <>
      <Workbench
        t={t}
        ai={ai}
        aktif={gosterilen}
        cevrimici={acik}
        onAktif={uygulamaSec}
        onPalette={() => setPaletAcik(true)}
        onYeniSohbet={yeniSohbet}
        ustBar={ustBar}
        sol={solIcerik}
        sag={sagIcerik}
        solAcik={solAcik}
        sagAcik={sagAcik}
        onSolAcik={() => yanDegistir(gosterilen, "sol")}
        onSagAcik={() => yanDegistir(gosterilen, "sag")}
        icerik={icerik}
        altAcik={altAcik}
        altBaslik={altBaslik}
        altEylemler={altEylemler}
        altIcerik={altIcerik}
        onAltAcik={() => altDegistir(gosterilen)}
        onAltKapat={() => altDegistir(gosterilen, false)}
        durumSol={durumSol}
        durumSag={durumSag}
        menuOgeleri={[
          { etiket: t("shell.commands"), ikon: <CommandIcon size="xs" />, onSelect: () => setPaletAcik(true) },
          { etiket: t("cmd.newChat"), ikon: <PlusIcon size="xs" />, onSelect: yeniSohbet },
          { etiket: t("tab.settings"), ikon: <SettingsIcon size="xs" />, onSelect: () => ayarAc("general") },
        ]}
      />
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
  // masaustu uygulamasi: tarayicida acilirsa uygulama calismaz, sade ekran gosterilir
  createRoot(kok).render(winApi() ? <App /> : <MasaustuEkrani />);
}
