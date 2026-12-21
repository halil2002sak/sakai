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
  Badge,
  cn,
  IconButton,
  InfoIcon,
  PanelLeftIcon,
  PlusIcon,
  Text,
  XIcon,
} from "monocolor/react";
import { Wordmark } from "./icons";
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
import { HomeView } from "./home";
import { devYakala } from "./devmode";
import { wasmHazirla } from "./geometri4/core/wasm";
import { BoardShell, ConsoleShell, ChatShell, ExploreShell } from "./shell/layout";
import { SAKAI_BILGI } from "./knowledge";
import { ConfirmDialog, InfoDialog, type Onay } from "./info";
import { winApi, type ShellDef } from "./win";
import { type Sekme, type Oturum, type Gezinti } from "./shell/types";
import { oku, yaz, saat, kimlik, adOf } from "./shell/storage";
import { useSekmeler } from "./shell/useSekmeler";
import { buildCommands } from "./shell/komutlar";
import { useHotkeys } from "./shell/useHotkeys";
import { useThreads } from "./shell/useThreads";
import { useAyarlar } from "./shell/useAyarlar";
import { PencereKontrol } from "./shell/PencereKontrol";
import { Ray } from "./shell/Ray";
import { CommandCenter } from "./shell/CommandCenter";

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
  const [oturumAcik, setOturumAcik] = useState(false);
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
  const [menuAcik, setMenuAcik] = useState(false);
  const [ayarHedef, setAyarHedef] = useState<{ bolum: AyarBolum; n: number } | null>(null);
  const [ayarMod, setAyarMod] = useState<"view" | "edit">(() =>
    oku<"view" | "edit">("sakai_ayar_duzen", "edit"),
  );
  const [yenile, setYenile] = useState(0);

  const { sekmeler, setSekmeler, aktifSekme, setAktifSekme, sekmeAc, sekmeKapat, sohbetAc } = useSekmeler(ai);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<string | null>(null);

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
    if (!menuAcik) return;
    const kapat = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuAcik(false);
    };
    window.addEventListener("mousedown", kapat);
    return () => window.removeEventListener("mousedown", kapat);
  }, [menuAcik]);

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
            const varOlan = sekmeler.find((s) => s.kind === "browser" && s.url === it.url);
            if (varOlan) setAktifSekme(varOlan.id);
            else siteAc(it.url);
            olay(`app: browser ${it.url}`);
          } else if (it.action === "app.open" && it.app) {
            const u = it.app;
            if (u === "home") {
              const v = sekmeler.find((s) => s.kind === "home");
              if (v) setAktifSekme(v.id);
              else sekmeAc("home");
            } else if (u === "chat") {
              const son = [...sekmeler].reverse().find((s) => s.kind === "chat");
              if (son) setAktifSekme(son.id);
              else if (ai) sekmeAc("chat");
            } else if (u === "ide") {
              sekmeAc("ide");
              if (it.path) ideOlayGonder({ tip: "open", path: it.path, line: it.line });
              else ideOlayGonder({ tip: "refresh" });
              if (it.command) ideOlayGonder({ tip: "command", command: it.command });
            } else if (u === "studio") {
              sekmeAc("studio");
            } else if (u === "browser") {
              if (it.url && /^https?:\/\//i.test(it.url)) {
                const v = sekmeler.find((s) => s.kind === "browser" && s.url === it.url);
                if (v) setAktifSekme(v.id);
                else siteAc(it.url);
              } else {
                const v = sekmeler.find((s) => s.kind === "browser");
                if (v) setAktifSekme(v.id);
                else sekmeAc("browser");
              }
            } else if (u === "settings") {
              ayarAc("general");
            }
            olay(`app: open ${u}${it.path ? ` ${it.path}` : ""}`);
          } else if (it.action === "ide.command" && it.command) {
            sekmeAc("ide");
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
  }, [gateway, ai, sekmeler]);

  useHotkeys({
    togglePalette: () => setPaletAcik((v) => !v),
    openSettings: () => ayarAc("general"),
    newChat: () => sekmeAc("chat"),
    closeActiveTab: () => sekmeKapat(aktifSekme),
    openSessions: () => setOturumAcik((v) => !v),
    openLogs: () => sekmeAc("logs"),
    openApi: () => ayarAc("api"),
  });

  const aktifSekmeKind = sekmeler.find((x) => x.id === aktifSekme)?.kind;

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
    setSekmeler((l) => {
      const kalan = l.filter((s) => s.kind !== "chat" && s.kind !== "logs");
      const son: Sekme[] = kalan.length ? kalan : [{ id: "home", kind: "home" }];
      setAktifSekme((aktif) => (son.some((s) => s.id === aktif) ? aktif : son[0]!.id));
      return son;
    });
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
    sekmeAc("settings");
  }

  function ayarModSec(v: "view" | "edit") {
    setAyarMod(v);
    yaz("sakai_ayar_duzen", v);
  }



  function yeniSohbet() {
    if (!ai) return;
    const aktif = sekmeler.find((s) => s.id === aktifSekme);
    if (aktif?.kind === "chat" && !aktif.threadId) return;
    const varBos = sekmeler.find((s) => s.kind === "chat" && !s.threadId);
    if (varBos) {
      setAktifSekme(varBos.id);
      return;
    }
    sekmeAc("chat");
  }

  function sekmeThread(tabId: string, threadId: string) {
    setSekmeler((l) => l.map((s) => (s.id === tabId && s.kind === "chat" ? { ...s, threadId } : s)));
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
    const etkilenen = sekmeler.some((s) => s.kind === "chat" && s.threadId === id);
    if (!etkilenen) return;
    const kalan = sekmeler.filter((s) => !(s.kind === "chat" && s.threadId === id));
    if (!kalan.length) {
      const yeni: Sekme = { id: "home", kind: "home" };
      setSekmeler([yeni]);
      setAktifSekme(yeni.id);
    } else {
      setSekmeler(kalan);
      if (!kalan.some((s) => s.id === aktifSekme)) {
        setAktifSekme(kalan[kalan.length - 1]!.id);
      }
    }
  }

  async function oturumGeriAl(id: string) { await T.geriAl(id); }

  function siteAc(url: string) {
    const id = `br-${kimlik()}`;
    setSekmeler((l) => [...l, { id, kind: "browser", url }]);
    setAktifSekme(id);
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
      yeniSohbet, ayarAc, sekmeAc, setInfoAcik, setOlaylar,
      setModel: (ref: string) => { setModel(ref); localStorage.setItem("sakai_model", ref); },
      dilSec,
    });
    if (!ai) {
      const gizli = ["chat", "models", "connections", "log"];
      return liste.filter((c) => !gizli.includes(c.id) && !c.id.startsWith("model-"));
    }
    return liste;
  }, [t, dil, model, modeller.length, sekmeler, aktifSekme, ai]);

  const aktif = sekmeler.find((s) => s.id === aktifSekme) ?? sekmeler[0]!;
  const aktifThreadId = aktif.kind === "chat" ? aktif.threadId : "";

  const chatTabs = sekmeler.filter((x): x is Extract<Sekme, { kind: "chat" }> => x.kind === "chat");

  const etkinModel = model === "auto" || modeller.some((m) => m.ref === model) ? model : "auto";
  const ayar = {
    model: etkinModel,
    instructions: SAKAI_BILGI,
    isim,
  };

  return (
    <div className="relative grid h-screen grid-cols-1 grid-rows-[48px_1fr_32px] bg-bg text-text">
      <header className="baslik flex min-w-0 items-stretch border-b border-border bg-surface">
        <button
          type="button"
          className="flex items-center border-r border-border px-4 text-text transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
          title={t("home.title")}
          onClick={() => {
            const v = sekmeler.find((x) => x.kind === "home");
            if (v) setAktifSekme(v.id);
            else sekmeAc("home");
          }}
        >
          <Wordmark width={96} />
        </button>
        <div className="flex min-w-0 flex-1 items-center justify-center px-5">
          <CommandCenter onOpen={() => setPaletAcik(true)} label={t("cmd.search")} hint="Ctrl+K" />
        </div>
        <div className="ml-auto flex items-center gap-1.5 pr-2">
          <PencereKontrol t={t} />
        </div>
      </header>

      <div className="grid min-h-0 min-w-0 grid-cols-[52px_1fr]">
        <Ray
          aktif={aktifSekmeKind}
          ai={ai}
          onOpen={(k) => {
            if (k === "settings") {
              ayarAc("general");
              return;
            }
            if (k === "home") {
              const v = sekmeler.find((x) => x.kind === "home");
              if (v) setAktifSekme(v.id);
              else sekmeAc("home");
              return;
            }
            if (k === "chat") {
              const son = [...sekmeler].reverse().find((x) => x.kind === "chat");
              if (son) setAktifSekme(son.id);
              else sekmeAc("chat");
              return;
            }
            if (k === "browser") {
              const vr = sekmeler.find((x) => x.kind === "browser");
              if (vr) setAktifSekme(vr.id);
              else sekmeAc("browser");
              return;
            }
            sekmeAc(k);
          }}
          t={t}
        />
        <div className="flex min-h-0 min-w-0">
          {sekmeler.map((s) => {
            if (s.kind !== "home") return null;
            return (
              <div key={s.id} className={cn("panel", s.id === aktifSekme ? "" : "gizli")}>
                <HomeView
                  t={t}
                  isim={isim}
                  gateway={gateway}
                  model={etkinModel === "auto" ? t("models.auto") : etkinModel}
                  ai={ai}
                  acik={acik}
                  threads={threads}
                  onOpenApp={(k) => {
                    if (k === "settings") ayarAc("general");
                    else if (k === "chat") yeniSohbet();
                    else sekmeAc(k);
                  }}
                  onNewChat={(taslak) => {
                    if (!ai) return;
                    sekmeAc("chat", taslak ?? "");
                  }}
                  onOpenSessions={() => {
                    setOturumAcik(true);
                    const son = [...sekmeler].reverse().find((x) => x.kind === "chat");
                    if (son) setAktifSekme(son.id);
                    else if (ai) sekmeAc("chat");
                  }}
                  onOpenThread={(id) => sohbetAc(id)}
                />
              </div>
            );
          })}

          {sekmeler.map((s) => {
            if (s.kind !== "chat") return null;
            return (
              <div key={s.id} className={cn("panel", s.id === aktifSekme ? "" : "gizli")}>
                <ChatShell
                  solGen={248}
                  ust={
                    <div className="flex h-9 w-full min-w-0 items-center gap-1">
                      <IconButton
                        label={t("session.list")}
                        size="sm"
                        variant={oturumAcik ? "secondary" : "ghost"}
                        aria-pressed={oturumAcik}
                        onClick={() => setOturumAcik((v) => !v)}
                      >
                        <PanelLeftIcon size="sm" />
                      </IconButton>
                      <div className="flex min-w-0 flex-1 items-stretch gap-0.5 overflow-x-auto overflow-y-hidden px-1">
                        {chatTabs.map((c) => {
                          const th = threads.find((x) => x.id === c.threadId);
                          const ad = !c.threadId ? t("tab.chat") : th?.title || t("session.untitled");
                          const sec = c.id === aktifSekme;
                          return (
                            <div
                              key={c.id}
                              className={cn(
                                "group relative flex h-9 max-w-[210px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-2.5 text-xs transition-colors",
                                sec ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text",
                              )}
                              onClick={() => setAktifSekme(c.id)}
                              title={ad}
                            >
                              {sec && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t bg-accent" />}
                              <span className="min-w-0 truncate">{ad}</span>
                              <IconButton
                                label={t("action.close")}
                                size="sm"
                                variant="ghost"
                                className={cn("size-5 opacity-60 group-hover:opacity-100", sec && "opacity-100")}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  sekmeKapat(c.id);
                                }}
                              >
                                <XIcon size="xs" />
                              </IconButton>
                            </div>
                          );
                        })}
                      </div>
                      <IconButton label={t("session.new")} size="sm" variant="ghost" onClick={() => sekmeAc("chat")}>
                        <PlusIcon size="sm" />
                      </IconButton>
                    </div>
                  }
                  sol={
                    oturumAcik ? (
                      <SessionsPanel
                        threads={threads}
                        arsiv={arsiv}
                        aktifId={s.threadId}
                        onArsiv={setArsiv}
                        onOpen={(id) => {
                          sohbetAc(id);
                        }}
                        onNew={() => {
                          sekmeAc("chat");
                        }}
                        onDelete={(id) => {
                          void oturumSil(id);
                        }}
                        onRestore={(id) => {
                          void oturumGeriAl(id);
                        }}
                        t={t}
                      />
                    ) : null
                  }
                >
                  <ChatPane
                    gateway={gateway}
                    threadId={s.threadId}
                    taslak={s.taslak}
                    ayar={ayar}
                    t={t}
                    gezinti={gezinti}
                    onOpenSite={siteAc}
                    threads={threads}
                    onOpenThread={(id) => sohbetAc(id)}
                    onQuick={(k) => sekmeAc(k)}
                    onThread={(id) => {
                      sekmeThread(s.id, id);
                      threadlerYukle();
                    }}
                    onThreads={threadlerYukle}
                    onPick={setSecilenModel}
                    onEvent={olay}
                    onInfo={setBilgi}
                    onWhy={(mesajlar, index) => setWhy({ mesajlar, index })}
                    onOpenLog={() => sekmeAc("logs")}
                    modeller={modeller}
                    onModel={(ref) => {
                      setModel(ref);
                      localStorage.setItem("sakai_model", ref);
                    }}
                  />
                </ChatShell>
              </div>
            );
          })}

          {sekmeler.map((s) => {
            if (s.kind !== "ide") return null;
            return (
              <div key={s.id} className={cn("panel", s.id === aktifSekme ? "" : "gizli")}>
                <IdeView
                  gateway={gateway}
                  t={t}
                  shell={shell}
                  shells={shells}
                  onShell={(id) => {
                    setShell(id);
                    localStorage.setItem("sakai_shell", id);
                  }}
                  aktif={s.id === aktifSekme}
                />
              </div>
            );
          })}

          {sekmeler.map((s) => {
            if (s.kind !== "studio") return null;
            return (
              <div key={s.id} className={cn("panel", s.id === aktifSekme ? "" : "gizli")}>
                <StudioView gateway={gateway} t={t} />
              </div>
            );
          })}

          {aktif.kind === "settings" && (
            <div className="panel">
              <BoardShell
                ust={
                  <>
                    <Text as="span" size="sm" weight="semibold">{t("tab.settings")}</Text>
                    <span className="flex-1" />
                    <Text as="span" size="2xs" font="mono" tone="faint">{gateway}</Text>
                  </>
                }
              >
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
              </BoardShell>
            </div>
          )}

          {sekmeler.map((s) => {
            if (s.kind !== "browser") return null;
            return (
              <div key={s.id} className={cn("panel", s.id === aktifSekme ? "" : "gizli")}>
                <ExploreShell ust={<Text as="span" size="sm" weight="semibold">{t("tab.browser")}</Text>}>
                  <BrowserView
                    url={s.url}
                    onUrl={(u, ad) => {
                      setSekmeler((l) => l.map((x) => (x.id === s.id ? { ...x, url: u } : x)));
                      gezintiEkle(u, ad);
                    }}
                    t={t}
                  />
                </ExploreShell>
              </div>
            );
          })}

          {aktif.kind === "logs" && (
            <div className="panel">
              <ConsoleShell
                ust={
                  <>
                    <Text as="span" size="sm" weight="semibold">{t("tab.logs")}</Text>
                    <Text as="span" size="2xs" font="mono" tone="faint">
                      {logSekme === "etkinlik" ? `${olaylar.length} ${t("logs.events")}` : t("logs.tab.dev")}
                    </Text>
                    <span className="flex-1" />
                  </>
                }
                alt={<Text as="span" size="2xs" font="mono" tone="faint">gateway: {gateway}</Text>}
              >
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
              </ConsoleShell>
            </div>
          )}
        </div>
      </div>

      <footer className="grid min-h-8 grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-border bg-surface px-2.5 text-[10.5px] text-faint">
        <div className="flex items-center gap-1.5">
          <IconButton
            label={`${acik ? t("status.connected") : t("status.offline")} · ${t("tab.api")}`}
            size="sm"
            variant="ghost"
            className="size-6"
            onClick={() => ayarAc("api")}
          >
            <span className={cn("size-2 rounded-full", acik ? "bg-green-3" : "bg-red-3")} />
          </IconButton>
        </div>
        <div className="flex items-center justify-center gap-1.5">
          {ai && (
            <Badge tone="neutral" className="max-w-[420px] font-mono text-[10px]" title={t("cmd.model")}>
              <span className="truncate">{etkinModel === "auto" ? t("models.auto") : etkinModel}</span>
            </Badge>
          )}
        </div>
        <div className="flex items-center justify-end gap-1.5">
          <IconButton label={t("info.shortcuts")} size="sm" variant="ghost" className="size-6" onClick={() => setInfoAcik(true)}>
            <InfoIcon size="xs" />
          </IconButton>
        </div>
      </footer>

      <InfoDialog
        open={infoAcik}
        onClose={() => setInfoAcik(false)}
        gateway={gateway}
        version={SURUM}
        t={t}
      />
      <ConfirmDialog onay={onay} onClose={() => setOnay(null)} t={t} />

      <Palette open={paletAcik} onClose={() => setPaletAcik(false)} commands={komutlar} t={t} />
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
