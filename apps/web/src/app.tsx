// app.tsx - sakai kabugu: pencere basligi, sekmeler, durum cubugu
import { APP_NAME } from "./brand";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  VARSAYILAN,
  anahtarAyarla,
  havuz,
  profilApi,
  saglik,
  threadApi,
  tiers,
  urlAyarla,
  type Blok,
  type Level,
  type Secim,
  type Mesaj,
  type ModelSatir,
  type ThreadSatir,
  type Tier,
  type TiersInfo,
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
import { Palette, type Komut } from "./palette";
import { SettingsView, type AyarBolum } from "./settings";
import { BrowserView } from "./browser";
import { ConnectionsView } from "./connections";
import { PersonaView } from "./persona";
import { PurposesView } from "./purposes";
import { ThemesView } from "./themes";
import { HAZIR_TEMALAR, temalariOku, temaUygula, type Tema } from "./theme";
import { ProfileView } from "./profile";
import { ilkProfiller, profilTalimat, type Profil } from "./persona";
import { ChatPane } from "./chat";
import { SessionsView } from "./sessions";
import { LogsView } from "./logs";
import { ApiView } from "./api-view";
import { TerminalView } from "./terminal";
import { FilesView } from "./files";
import { Editor } from "./geometri4/Editor";
import { DevModeView, devYakala } from "./devmode";
import { HomeView } from "./home";
import { BoardShell, ConsoleShell, ChatShell, ExploreShell, CanvasShell } from "./shell/layout";
import { SAKAI_BILGI } from "./knowledge";
import { ConfirmDialog, InfoDialog, type Onay } from "./info";
import { Btn, Cycle, IconBtn, Switch } from "./ui";
import { winApi, type ShellDef } from "./win";
import { type Sekme, type Oturum, type Gezinti } from "./shell/types";
import { oku, yaz, saat, kimlik, adOf } from "./shell/storage";
import { useSekmeler } from "./shell/useSekmeler";
import { buildCommands } from "./shell/komutlar";
import { useHotkeys } from "./shell/useHotkeys";
import { useThreads } from "./shell/useThreads";
import { useAyarlar } from "./shell/useAyarlar";
import { PencereKontrol } from "./shell/PencereKontrol";
import { PersonaMenu } from "./shell/PersonaMenu";
import { Ray } from "./shell/Ray";
import { CommandCenter } from "./shell/CommandCenter";

const SURUM = "v1.0";


export function App() {
  const A = useAyarlar();
  const { dil, setDil, ai, setAi, ozelTemalar, setOzelTemalar, temaId, setTemaId, temalar, aktifTema, tier, setTier, effort, setEffort, rounds, setRounds, medya, setMedya, boltSec, setBoltSec, kapali, setKapali, perModel, setPerModel } = A;
  const [gateway, setGateway] = useState(() => localStorage.getItem("sakai_url") || VARSAYILAN);
  const [acik, setAcik] = useState(false);
  const [modeller, setModeller] = useState<ModelSatir[]>([]);
  const [tipler, setTipler] = useState<TiersInfo | null>(null);
  const [sayilar, setSayilar] = useState<Record<string, number>>({});

  useEffect(() => {
    document.title = APP_NAME;
    devYakala();
    // anahtar: once localStorage (hazir), sonra Electron preload'undan gercek anahtar
    void winApi()
      ?.api?.key?.()
      .then((k) => { if (k) anahtarAyarla(k); })
      .catch(() => {});
  }, []);

  const [isim, setIsim] = useState(() => localStorage.getItem("sakai_isim") ?? "");
  const [profiller, setProfiller] = useState<Profil[]>(() =>
    oku<Profil[]>("sakai_profiller", ilkProfiller()),
  );
  const [profilId, setProfilId] = useState(
    () => localStorage.getItem("sakai_profil") ?? "default",
  );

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
        const [m, ti] = await Promise.all([havuz.modeller(gateway), tiers(gateway)]);
        if (iptal) return;

        setModeller(m.items ?? []);
        setTipler(ti);
        const liste = T.threads;

        // profiller: sunucudan; eski tarayici kaydi varsa bir kez tasi
        let plist = (await profilApi.liste(gateway).catch(() => ({ items: [] }))).items ?? [];
        if (!plist.length) {
          const eski = oku<Profil[]>("sakai_profiller", []).filter(
            (p) => p.id !== "default" && p.not.trim(),
          );
          for (const p of eski) {
            await profilApi
              .kaydet(gateway, { id: p.id, ad: p.ad, not: p.not })
              .catch(() => {});
          }
          if (eski.length) {
            plist = (await profilApi.liste(gateway).catch(() => ({ items: [] }))).items ?? [];
            localStorage.removeItem("sakai_profiller");
          }
        }
        if (!iptal) {
          setProfiller([
            ilkProfiller()[0]!,
            ...plist.filter((p) => p.id !== "default").map((p) => ({ id: p.id, ad: p.ad, not: p.not })),
          ]);
        }

        const s: Record<string, number> = {};
        for (const tur of ["tools", "tasks", "workflows", "agents", "swarms"]) {
          s[tur] = (await havuz.sayi(gateway, tur)).count ?? 0;
        }
        if (!iptal) setSayilar(s);
        olay(`pools: ${m.count ?? 0} models, ${liste.length} threads`);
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

  useHotkeys({
    togglePalette: () => setPaletAcik((v) => !v),
    openSettings: () => ayarAc("general"),
    newChat: () => sekmeAc("chat"),
    closeActiveTab: () => sekmeKapat(aktifSekme),
    openSessions: () => sekmeAc("sessions"),
    openLogs: () => sekmeAc("logs"),
    openApi: () => sekmeAc("api"),
  });

  const acikModeller = useMemo(() => modeller.filter((m) => !kapali[m.ref]), [modeller, kapali]);
  const aktifProfil = profiller.find((p) => p.id === profilId) ?? profiller[0];
  const aktifSekmeKind = sekmeler.find((x) => x.id === aktifSekme)?.kind;

  function ayarYaz(anahtar: string, deger: unknown) {
    yaz(anahtar, deger);
  }

  function secildi(v: Secim, set: (x: Secim) => void, anahtar: string) {
    set(v);
    ayarYaz(anahtar, v);
  }

  function tierSec(v: Tier) {
    setTier(v);
    ayarYaz("sakai_tier", v);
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
      const kalan = l.filter((s) => s.kind !== "chat" && s.kind !== "sessions" && s.kind !== "logs");
      const ev = kalan.some((s) => s.kind === "home");
      const son: Sekme[] = ev ? kalan : [{ id: "home", kind: "home" }, ...kalan];
      setAktifSekme((aktif) => (son.some((s) => s.id === aktif) ? aktif : "home"));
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

  function kapat(ref: string, kapansin: boolean) {
    setKapali((k) => {
      const y = { ...k, [ref]: kapansin };
      yaz("sakai_kapali", y);
      return y;
    });
  }

  function modelButce(ref: string, v: Level | "default") {
    setPerModel((m) => {
      const y = { ...m };
      if (v === "default") delete y[ref];
      else y[ref] = v;
      yaz("sakai_perModel", y);
      return y;
    });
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
    if (ok) {
      if (!arsiv) {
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

  function profilSec(id: string) {
    setProfilId(id);
    localStorage.setItem("sakai_profil", id);
  }

  function profilKaydet(p: Profil) {
    if (p.id === "default") return;
    setProfiller((l) => l.map((x) => (x.id === p.id ? p : x)));
    profilApi
      .kaydet(gateway, { id: p.id, ad: p.ad, not: p.not })
      .catch((e: Error) => olay(`profile: ${e.message}`));
  }

  function profilSilServer(id: string) {
    if (id === "default") return;
    profilApi.sil(gateway, id).catch((e: Error) => olay(`profile: ${e.message}`));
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
      t, dil, tier, effort, rounds, medya, kapali, models: modeller,
      yeniSohbet, ayarAc, sekmeAc, setInfoAcik, setOlaylar, secildi,
      setTier, setEffort, setRounds, dilSec,
      medyaToggle: () => { const y = !medya; setMedya(y); yaz("sakai_medya", y); },
    });
    if (!ai) {
      const gizli = ["chat", "models", "connections", "persona", "sessions", "log", "mod"];
      return liste.filter((c) => !gizli.includes(c.id) && !c.id.startsWith("int-") && !c.id.startsWith("eff-") && !c.id.startsWith("turn-"));
    }
    return liste;
  }, [t, tier, effort, rounds, dil, medya, modeller.length, sekmeler, aktifSekme, ai]);

  const aktif = sekmeler.find((s) => s.id === aktifSekme) ?? sekmeler[0]!;
  const aktifThreadId = aktif.kind === "chat" ? aktif.threadId : "";

  function sekmeAd(s: Sekme): string {
    if (s.kind === "home") return t("home.title");
    if (s.kind === "chat") {
      if (!s.threadId) return t("tab.chat");
      const th = threads.find((x) => x.id === s.threadId);
      return th?.title || t("session.untitled");
    }
    if (s.kind === "settings") return t("tab.settings");
    if (s.kind === "profile") return t("profile.title");
    if (s.kind === "sessions") return t("tab.sessions");
    if (s.kind === "logs") return t("tab.logs");
    if (s.kind === "api") return t("tab.api");
    if (s.kind === "terminal") return t("tab.terminal");
    if (s.kind === "files") return t("tab.files");
    if (s.kind === "svg") return t("tab.svg");
    if (s.kind === "dev") return t("tab.dev");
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
    if (s.kind === "home") return <HomeIcon size={12} />;
    if (s.kind === "chat") return <ChatIcon size={12} />;
    if (s.kind === "browser") return <Globe size={12} />;
    if (s.kind === "profile") return <UserIcon size={12} />;
    if (s.kind === "sessions") return <ChatIcon size={12} />;
    if (s.kind === "logs") return <LogIcon size={12} />;
    if (s.kind === "api") return <Plug size={12} />;
    if (s.kind === "terminal") return <TerminalIcon size={12} />;
    if (s.kind === "files") return <FileIcon size={12} />;
    if (s.kind === "svg") return <FileIcon size={12} />;
    if (s.kind === "dev") return <SettingsIcon size={12} />;
    return <SettingsIcon size={12} />;
  }

  const ayar = {
    tier,
    effort,
    rounds,
    medya,
    bolt: boltSec,
    perModel,
    ...(acikModeller.length && acikModeller.length < modeller.length
      ? { enabled: acikModeller.map((m) => m.ref) }
      : {}),
    instructions: `${profilTalimat(aktifProfil)}\n\n${SAKAI_BILGI}`, 
    isim,
  };

  return (
    <div className="uygulama">
      <header className="baslik">
        <button
          type="button"
          className="baslik-marka"
          title={t("tab.home")}
          onClick={() => sekmeAc("home")}
        >
          <Wordmark width={78} />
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
              <ChatShell ust={
                <div className="chat-sekmeler">
                  <div className="chat-sekmeler-liste">
                    {sekmeler.filter((x) => x.kind === "chat").map((c) => {
                      const th = c.kind === "chat" ? threads.find((x) => x.id === c.threadId) : undefined;
                      const ad = !c.threadId ? t("tab.chat") : th?.title || t("session.untitled");
                      return (
                        <div key={c.id} className={`chat-sekme ${c.id === aktifSekme ? "aktif" : ""}`} onClick={() => setAktifSekme(c.id)} title={ad}>
                          <span className="chat-sekme-ad">{ad}</span>
                          <button type="button" className="chat-sekme-kapat" onClick={(e) => { e.stopPropagation(); sekmeKapat(c.id); }} aria-label="Kapat"><Close size={10} /></button>
                        </div>
                      );
                    })}
                  </div>
                  <button type="button" className="chat-sekme-ekle" title="Yeni sohbet" onClick={() => { sekmeAc("chat"); }}><Plus size={13} /></button>
                </div>
              }>
                <ChatPane
                  gateway={gateway}
                  threadId={s.threadId}
                  taslak={s.taslak}
                  ayar={ayar}
                  t={t}
                  gezinti={gezinti}
                  onOpenSite={siteAc}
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
              modality={medya}
              onModality={(v) => {
                setMedya(v);
                yaz("sakai_medya", v);
              }}
              judge={boltSec}
              onJudge={(v) => {
                setBoltSec(v);
                yaz("sakai_bolts", v);
              }}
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
                  models={modeller}
                  off={kapali}
                  onOff={kapat}
                  perModel={perModel}
                  onEffort={modelButce}
                  tiers={tipler}
                  duzenle={ayarMod === "edit"}
                  t={t}
                />
              }
              account={
                <ProfileView
                  name={isim}
                  persona={aktifProfil?.ad ?? "Default"}
                  lang={dil}
                  gateway={gateway}
                  version={SURUM}
                  sessions={threads.length}
                  messages={threads.reduce((a, x) => a + x.count, 0)}
                  models={modeller.length}
                  tools={sayilar.tools ?? 0}
                  agents={sayilar.agents ?? 0}
                  flows={sayilar.workflows ?? 0}
                  swarms={sayilar.swarms ?? 0}
                  t={t}
                />
              }
              api={<ApiView gateway={gateway} acik={acik} t={t} />}
              purposes={
                <PurposesView
                  gateway={gateway}
                  models={modeller}
                  duzenle={ayarMod === "edit"}
                  t={t}
                />
              }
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
              connections={
                <ConnectionsView
                  gateway={gateway}
                  onChanged={() => setYenile((n) => n + 1)}
                  duzenle={ayarMod === "edit"}
                  t={t}
                />
              }
              persona={
                <PersonaView
                  profiller={profiller}
                  aktifId={profilId}
                  onSec={(id) => {
                    setProfilId(id);
                    localStorage.setItem("sakai_profil", id);
                  }}
                  onChange={(l) => setProfiller(l)}
                  onKaydet={profilKaydet}
                  onSil={profilSilServer}
                  duzenle={ayarMod === "edit"}
                  t={t}
                />
              }
              t={t}
            />
            </BoardShell>
          </div>
        )}

        {aktif.kind === "profile" && (
          <div className="panel panel-kaydir">
            <BoardShell ust={<span className="uk-baslik">{t("profile.title")}</span>}>
            <div className="sayfa-icerik">
              <ProfileView
                name={isim}
                persona={aktifProfil?.ad ?? "Default"}
                lang={dil}
                gateway={gateway}
                version={SURUM}
                sessions={threads.length}
                messages={threads.reduce((a, x) => a + x.count, 0)}
                models={modeller.length}
                tools={sayilar.tools ?? 0}
                agents={sayilar.agents ?? 0}
                flows={sayilar.workflows ?? 0}
                swarms={sayilar.swarms ?? 0}
                t={t}
              />
            </div>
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

        {aktif.kind === "sessions" && (
          <div className="panel">
            <BoardShell ust={<><span className="uk-baslik">{t("tab.sessions")}</span><span className="uk-aciklama">{threads.length} {t("logs.events")}</span><span style={{ flex: 1 }} /><Btn variant="ghost" size="sm" onClick={() => setArsiv((v) => !v)}>{t("session.archive")}</Btn></>}>
            <SessionsView
              threads={threads}
              arsiv={arsiv}
              onArsiv={setArsiv}
              onOpen={sohbetAc}
              onNew={yeniSohbet}
              onDelete={oturumSil}
              onRestore={oturumGeriAl}
              t={t}
            />
            </BoardShell>
          </div>
        )}

        {aktif.kind === "logs" && (
          <div className="panel">
            <ConsoleShell
              ust={<>
                <span className="uk-baslik">{t("tab.logs")}</span>
                <span className="uk-aciklama">{olaylar.length} {t("logs.events")}</span>
                <span style={{ flex: 1 }} />
                <Btn variant="ghost" size="sm" onClick={() => setOlaylar([])}>{t("cmd.clearLog")}</Btn>
              </>}
              alt={<span className="uk-aciklama">gateway: {gateway}</span>}
            >
              <LogsView
                olaylar={olaylar}
                bilgi={bilgi}
                why={why}
                onCloseWhy={() => setWhy(null)}
                onClear={() => setOlaylar([])}
                t={t}
              />
            </ConsoleShell>
          </div>
        )}

        {aktif.kind === "api" && (
          <div className="panel panel-kaydir">
            <ConsoleShell
              ust={<><span className="uk-baslik">{t("tab.api")}</span><span className="uk-aciklama">{acik ? t("status.connected") : t("status.offline")}</span><span style={{ flex: 1 }} /><span className="uk-aciklama">{gateway}</span></>}
            >
              <div className="sayfa-icerik">
                <ApiView gateway={gateway} acik={acik} t={t} />
              </div>
            </ConsoleShell>
          </div>
        )}

        {aktif.kind === "files" && (
          <div className="panel">
            <ExploreShell ust={<span className="uk-baslik">{t("tab.files")}</span>} solGen={0} sagGen={0}>
              <FilesView t={t} />
            </ExploreShell>
          </div>
        )}

        {aktif.kind === "svg" && (
          <div className="panel">
            <CanvasShell>
              <Editor t={t} />
            </CanvasShell>
          </div>
        )}

        {aktif.kind === "dev" && (
          <div className="panel">
            <ConsoleShell ust={<><span className="uk-baslik">{t("tab.dev")}</span><span className="uk-aciklama">Hata ve uyarı kaydı</span></>}>
              <DevModeView />
            </ConsoleShell>
          </div>
        )}

        {aktif.kind === "home" && (
          <div className="panel">
            <BoardShell ust={<>
              <span className="uk-baslik">{t("home.title")}</span>
              <span className="uk-aciklama">{t("home.sub")}</span>
              <span style={{ flex: 1 }} />
              <Btn variant="ghost" size="sm" onClick={() => sekmeAc("chat")} disabled={!ai}>{t("tab.chat")}</Btn>
              <Btn variant="ghost" size="sm" onClick={() => sekmeAc("svg")}>{t("tab.svg")}</Btn>
            </>}>
              <HomeView
                ai={ai}
                threads={threads}
                gezinti={gezinti}
                onOpen={(k) => sekmeAc(k)}
                onOpenSite={siteAc}
                onOpenThread={sohbetAc}
                t={t}
              />
            </BoardShell>
          </div>
        )}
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
          <Cycle
            label={t("intelligence")}
            value={tier}
            options={[
              { value: "auto" as Tier, label: t("level.auto"), title: t("level.autoHint") },
              { value: "low" as Tier, label: t("level.low") },
              { value: "medium" as Tier, label: t("level.medium") },
              { value: "high" as Tier, label: t("level.high") },
            ]}
            onChange={tierSec}
          />
          <Cycle
            label={t("effort")}
            value={effort}
            options={(["auto", "low", "medium", "high"] as Secim[]).map((lv) => ({
              value: lv,
              label: lv === "auto" ? t("level.auto") : t(`effort.${lv}`),
            }))}
            onChange={(v) => secildi(v, setEffort, "sakai_effort")}
          />
          <Cycle
            label={t("turns")}
            value={rounds}
            options={(["auto", "low", "medium", "high"] as Secim[]).map((lv) => ({
              value: lv,
              label: lv === "auto" ? t("level.auto") : t(`turns.${lv}`),
            }))}
            onChange={(v) => secildi(v, setRounds, "sakai_rounds")}
          />
          <span className="durum-mod" title={t("modality")}>
            <Switch
              checked={medya}
              onChange={(v) => {
                setMedya(v);
                yaz("sakai_medya", v);
              }}
            />
          </span>
        </div>
        <div className="durum-sag">
          <PersonaMenu
            profiller={profiller}
            aktifId={profilId}
            onSec={profilSec}
            onEdit={() => ayarAc("persona")}
            t={t}
          />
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
  createRoot(kok).render(<App />);
}
