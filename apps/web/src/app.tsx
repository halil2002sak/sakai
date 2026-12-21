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
  Check,
  ChevronDown,
  ChatIcon,
  Close,
  FileIcon,
  Globe,
  HomeIcon,
  InfoIcon,
  LogIcon,
  Minus,
  More,
  PanelIcon,
  Plug,
  Plus,
  RotateCw,
  Settings as SettingsIcon,
  Square,
  TerminalIcon,
  UserIcon,
  Wordmark,
} from "./icons";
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
import { TerminalView } from "./terminal";
import { FilesView } from "./files";
import { Editor } from "./geometri4/Editor";
import { devYakala } from "./devmode";
import { wasmHazirla } from "./geometri4/core/wasm";
import { BoardShell, ConsoleShell, ChatShell, ExploreShell, CanvasShell } from "./shell/layout";
import { SAKAI_BILGI } from "./knowledge";
import { ConfirmDialog, InfoDialog, type Onay } from "./info";
import { IconBtn } from "./ui";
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

  // uygulama komut kutusu: LLM browser_open cagirinca Sakai Browser sekmesi ac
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
          }
        }
      } catch {
        /* gateway kapali olabilir */
      }
    };
    const z = setInterval(() => void calis(), 2000);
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
      // AI kapali: chat/sessions/logs sekmeleri kapanir; bos chat (ev) kalir
      const son: Sekme[] = [{ id: "home", kind: "chat", threadId: "" }, ...kalan];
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
      const yeni: Sekme = { id: `chat-${kimlik()}`, kind: "chat", threadId: "" };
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

  // SVG Editör sekmesindeki komutlar (window.__geoCommands) — tek Ctrl+K paletinde birleşir
  const [geoKomutlar, setGeoKomutlar] = useState<Komut[]>([]);
  useEffect(() => {
    const al = () => {
      const list = (window as unknown as { __geoCommands?: { id: string; label: string; hint?: string; run: () => void }[] }).__geoCommands ?? [];
      setGeoKomutlar(list.map((c) => ({ id: `geo-${c.id}`, label: c.label, hint: c.hint, run: c.run })));
    };
    al();
    const t1 = setInterval(al, 500);
    return () => clearInterval(t1);
  }, []);
  useEffect(() => {
    (window as unknown as { __geoOpenPalette?: () => void }).__geoOpenPalette = () => setPaletAcik(true);
    return () => { delete (window as unknown as { __geoOpenPalette?: () => void }).__geoOpenPalette; };
  }, []);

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

  function sekmeAd(s: Sekme): string {
    if (s.kind === "chat") {
      if (!s.threadId) return t("tab.chat");
      const th = threads.find((x) => x.id === s.threadId);
      return th?.title || t("session.untitled");
    }
    if (s.kind === "settings") return t("tab.settings");
    if (s.kind === "logs") return t("tab.logs");
    if (s.kind === "terminal") return t("tab.terminal");
    if (s.kind === "files") return t("tab.files");
    if (s.kind === "svg") return t("tab.svg");
    if (s.url) {
      try {
        return new URL(s.url).host.replace(/^www\./, "");
      } catch {
        return s.url.slice(0, 30);
      }
    }
    return t("tab.browser");
  }

  function sekmeIkon(s: Sekme) {
    if (s.kind === "chat") return <ChatIcon size={12} />;
    if (s.kind === "browser") return <Globe size={12} />;
    if (s.kind === "logs") return <LogIcon size={12} />;
    if (s.kind === "terminal") return <TerminalIcon size={12} />;
    if (s.kind === "files") return <FileIcon size={12} />;
    if (s.kind === "svg") return <FileIcon size={12} />;
    return <SettingsIcon size={12} />;
  }

  const etkinModel = model === "auto" || modeller.some((m) => m.ref === model) ? model : "auto";
  const ayar = {
    model: etkinModel,
    instructions: SAKAI_BILGI,
    isim,
  };

  return (
    <div className="uygulama">
      <header className="baslik">
        <button
          type="button"
          className="baslik-marka"
          title={t("home.title")}
          onClick={() => { const son = [...sekmeler].reverse().find((x) => x.kind === "chat"); setAktifSekme(son ? son.id : (sekmeAc("chat"), aktifSekme)); }}
        >
          <Wordmark width={88} />
        </button>
        <div className="baslik-orta">
          <CommandCenter onOpen={() => setPaletAcik(true)} label={t("cmd.search")} hint="Ctrl+K" />
        </div>
        <div className="baslik-sag">
          <PencereKontrol t={t} />
        </div>
      </header>

      <div className="kabuk-govde">
        <Ray aktif={aktifSekmeKind} ai={ai} onOpen={(k) => {
          if (k === "settings") { ayarAc("general"); return; }
          if (k === "chat") { const son = [...sekmeler].reverse().find((x) => x.kind === "chat"); if (son) setAktifSekme(son.id); else sekmeAc("chat"); return; }
          if (k === "browser") { const vr = sekmeler.find((x) => x.kind === "browser"); if (vr) setAktifSekme(vr.id); else sekmeAc("browser"); return; }
          if (k === "terminal") { const vr = sekmeler.find((x) => x.kind === "terminal"); if (vr) setAktifSekme(vr.id); else sekmeAc("terminal"); return; }
          sekmeAc(k);
        }} t={t} />
        <div className="icerik">
        {sekmeler.map((s) => {
          if (s.kind !== "chat") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
              <ChatShell solGen={248} ust={
                <div className="chat-sekmeler">
                  <button
                    type="button"
                    className={`chat-bar-btn ${oturumAcik ? "aktif" : ""}`}
                    title={t("session.list")}
                    aria-label={t("session.list")}
                    aria-pressed={oturumAcik}
                    onClick={() => setOturumAcik((v) => !v)}
                  >
                    <PanelIcon size={14} />
                  </button>
                  <div className="chat-sekmeler-liste">
                    {sekmeler.filter((x) => x.kind === "chat").map((c) => {
                      const th = c.kind === "chat" ? threads.find((x) => x.id === c.threadId) : undefined;
                      const ad = !c.threadId ? t("tab.chat") : th?.title || t("session.untitled");
                      return (
                        <div key={c.id} className={`chat-sekme ${c.id === aktifSekme ? "aktif" : ""}`} onClick={() => setAktifSekme(c.id)} title={ad}>
                          <span className="chat-sekme-ad">{ad}</span>
                          <button
                            type="button"
                            className="chat-sekme-kapat"
                            onClick={(e) => { e.stopPropagation(); sekmeKapat(c.id); }}
                            title={t("action.close")}
                            aria-label={t("action.close")}
                          >
                            <Close size={10} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    className="chat-bar-btn"
                    title={t("session.new")}
                    aria-label={t("session.new")}
                    onClick={() => { sekmeAc("chat"); }}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              } sol={oturumAcik ? (
                <SessionsPanel
                  threads={threads}
                  arsiv={arsiv}
                  aktifId={s.threadId}
                  onArsiv={setArsiv}
                  onOpen={(id) => { sohbetAc(id); }}
                  onNew={() => { sekmeAc("chat"); }}
                  onDelete={(id) => { void oturumSil(id); }}
                  onRestore={(id) => { void oturumGeriAl(id); }}
                  t={t}
                />
              ) : null}>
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
                  onModel={(ref) => { setModel(ref); localStorage.setItem("sakai_model", ref); }}
                />
              </ChatShell>
            </div>
          );
        })}

        {aktif.kind === "settings" && (
          <div className="panel">
            <BoardShell ust={<><span className="uk-baslik">{t("tab.settings")}</span><span style={{ flex: 1 }} /><span className="uk-aciklama">{gateway}</span></>}>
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
                  onModel={(ref) => { setModel(ref); localStorage.setItem("sakai_model", ref); }}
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
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
              <ExploreShell ust={<span className="uk-baslik">{t("tab.browser")}</span>}>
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

        {sekmeler.map((s) => {
          if (s.kind !== "terminal") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
              <ConsoleShell ust={<><span className="uk-baslik">{t("tab.terminal")}</span><span className="uk-aciklama">{shells.find((x) => x.id === (s.shell ?? shell))?.ad ?? shell}</span></>}>
              <TerminalView
                id={s.id}
                shell={s.shell ?? shell}
                nesil={s.nesil ?? 0}
                aktif={s.id === aktifSekme}
                onRestart={() =>
                  setSekmeler((l) =>
                    l.map((x) =>
                      x.id === s.id && x.kind === "terminal" ? { ...x, nesil: (x.nesil ?? 0) + 1 } : x,
                    ),
                  )
                }
                t={t}
              />
              </ConsoleShell>
            </div>
          );
        })}

        {aktif.kind === "logs" && (
          <div className="panel">
            <ConsoleShell
              ust={<>
                <span className="uk-baslik">{t("tab.logs")}</span>
                <span className="uk-aciklama">{logSekme === "etkinlik" ? `${olaylar.length} ${t("logs.events")}` : t("logs.tab.dev")}</span>
                <span style={{ flex: 1 }} />
              </>}
              alt={<span className="uk-aciklama">gateway: {gateway}</span>}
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

        {sekmeler.map((s) => {
          if (s.kind !== "files") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
              <ExploreShell ust={<span className="uk-baslik">{t("tab.files")}</span>} solGen={0} sagGen={0}>
                <FilesView t={t} gateway={gateway} />
              </ExploreShell>
            </div>
          );
        })}

        {sekmeler.map((s) => {
          if (s.kind !== "svg") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
              <CanvasShell>
                <Editor t={t} />
              </CanvasShell>
            </div>
          );
        })}

                </div>
      </div>

      <footer className={`durum ${ai ? "" : "ai-yok"}`}>
        <div className="durum-sol">
          <button
            type="button"
            className="durum-nokta"
            title={`${acik ? t("status.connected") : t("status.offline")} · ${t("tab.api")}`}
            onClick={() => ayarAc("api")}
          >
            <span className={`nokta ${acik ? "iyi" : "kotu"}`} />
          </button>
          {aktif.kind === "terminal" && shells.length > 0 && (
            <span className="durum-term">
              <select
                className="durum-sec"
                value={aktif.shell ?? shell}
                title={t("terminal.shell")}
                onChange={(e) =>
                  setSekmeler((l) =>
                    l.map((x) =>
                      x.id === aktif.id ? { ...x, kind: "terminal", shell: e.target.value } : x,
                    ),
                  )
                }
              >
                {shells.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.ad}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="durum-term-btn"
                title={t("terminal.restart")}
                onClick={() =>
                  setSekmeler((l) =>
                    l.map((x) =>
                      x.id === aktif.id && x.kind === "terminal"
                        ? { ...x, nesil: (x.nesil ?? 0) + 1 }
                        : x,
                    ),
                  )
                }
              >
                <RotateCw size={12} />
              </button>
            </span>
          )}
        </div>
        <div className="durum-orta">
          <span className="durum-model" title={t("cmd.model")}>
            {etkinModel === "auto" ? t("models.auto") : etkinModel}
          </span>
        </div>
        <div className="durum-sag">
          <IconBtn title={t("info.shortcuts")} onClick={() => setInfoAcik(true)}>
            <InfoIcon />
          </IconBtn>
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

      <Palette open={paletAcik} onClose={() => setPaletAcik(false)} commands={aktifSekmeKind === "svg" ? [...komutlar, ...geoKomutlar] : komutlar} t={t} />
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
