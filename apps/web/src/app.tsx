// app.tsx - sakai kabugu: pencere basligi, sekmeler, durum cubugu
import { APP_NAME } from "./brand";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  VARSAYILAN,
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
import { SAKAI_BILGI } from "./knowledge";
import { ConfirmDialog, InfoDialog, type Onay } from "./info";
import { Cycle, IconBtn, Switch } from "./ui";
import { winApi, type ShellDef } from "./win";

const SURUM = "v1.0";

function oku<T>(anahtar: string, ilk: T): T {
  try {
    const v = localStorage.getItem(anahtar);
    return v ? (JSON.parse(v) as T) : ilk;
  } catch {
    return ilk;
  }
}

function yaz(anahtar: string, v: unknown): void {
  try {
    localStorage.setItem(anahtar, JSON.stringify(v));
  } catch {
    /* dolu olabilir */
  }
}

function saat(): string {
  return new Date().toLocaleTimeString();
}

function adOf(mesajlar: Mesaj[]): string {
  for (const m of mesajlar) {
    if (m.role !== "user") continue;
    const t = m.content
      .filter((b) => b.type === "text")
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    if (t) return t.length > 34 ? `${t.slice(0, 34)}…` : t;
  }
  return "";
}

type Oturum = { id: string; ad: string; mesajlar: Mesaj[]; guncelleme: number };

type Sekme =
  | { id: string; kind: "chat"; threadId: string; taslak?: string }
  | { id: string; kind: "settings" }
  | { id: string; kind: "profile" }
  | { id: string; kind: "browser"; url: string }
  | { id: string; kind: "sessions" }
  | { id: string; kind: "logs" }
  | { id: string; kind: "api" }
  | { id: string; kind: "terminal"; shell?: string; nesil?: number }
  | { id: string; kind: "files" }
  | { id: string; kind: "svg" }
  | { id: string; kind: "dev" }
  | { id: string; kind: "home" };

type Gezinti = { url: string; ad: string };

const SEKME_TURLERI = ["chat", "settings", "profile", "browser", "sessions", "logs", "api", "terminal", "files", "svg", "dev", "home"];

function sekmeGecerli(x: unknown): x is Sekme {
  if (typeof x !== "object" || x === null) return false;
  const v = x as Record<string, unknown>;
  if (typeof v.id !== "string" || !v.id) return false;
  if (typeof v.kind !== "string" || !SEKME_TURLERI.includes(v.kind)) return false;
  if (v.kind === "chat" && typeof v.threadId !== "string") return false;
  if (v.kind === "browser" && typeof v.url !== "string") return false;
  if (v.taslak !== undefined && typeof v.taslak !== "string") return false;
  return true;
}

function kimlik(): string {
  return crypto.randomUUID().slice(0, 8);
}

function PencereKontrol({ t }: { t: (k: string) => string }) {
  const api = winApi();
  const [acik, setAcik] = useState(false);
  const [max, setMax] = useState(false);
  const [dev, setDev] = useState(false);
  const [yapiyor, setYapiyor] = useState(false);

  useEffect(() => {
    let iptal = false;
    void fetch("/__dev").then((r) => (r.ok ? r.json() : { dev: false })).then((j) => { if (!iptal) setDev(Boolean(j?.dev)); }).catch(() => {});
    return () => { iptal = true; };
  }, []);

  async function buildReload() {
    if (yapiyor) return;
    setYapiyor(true);
    try { await fetch("/__build", { method: "POST" }); } catch { /* dev yoksa */ }
    location.reload();
  }

  useEffect(() => {
    if (!api) return;
    api.isMax().then(setMax).catch(() => {});
    return api.onState(setMax);
  }, [api]);

  useEffect(() => {
    if (!acik) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcik(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [acik]);

  if (!api) return null;

  return (
    <div className={`pencere ${acik ? "acik" : ""}`}>
      {dev && (
        <>
          <button
            type="button"
            title="Değişiklikleri derle ve sayfayı yenile (dev)"
            onClick={buildReload}
            disabled={yapiyor}
            style={{ height: 24, padding: "0 8px", borderRadius: 6, border: "1px solid var(--line-2)", background: yapiyor ? "var(--panel-3)" : "var(--panel-2)", color: "var(--text)", fontSize: 10.5, fontFamily: "var(--mono)", whiteSpace: "nowrap", cursor: yapiyor ? "default" : "pointer" }}
          >
            {yapiyor ? "Derleniyor…" : "Build & Reload"}
          </button>
          <span style={{ width: 1, height: 16, background: "var(--line-2)", margin: "0 4px" }} />
        </>
      )}
      <div className="pencere-grup">
        <button
          type="button"
          title={t("window.minimize")}
          onClick={() => {
            api.minimize();
            setAcik(false);
          }}
        >
          <Minus />
        </button>
        <button
          type="button"
          title={max ? t("window.restore") : t("window.maximize")}
          onClick={() => api.toggleMax()}
        >
          <Square size={max ? 9 : 11} />
        </button>
        <button type="button" className="kapat" title={t("window.close")} onClick={() => api.close()}>
          <Close size={13} />
        </button>
      </div>
      <button
        type="button"
        className="pencere-tek"
        title={t("window.controls")}
        onClick={() => setAcik((v) => !v)}
      >
        <More />
      </button>
    </div>
  );
}

function PersonaMenu(props: {
  profiller: Profil[];
  aktifId: string;
  onSec: (id: string) => void;
  onEdit: () => void;
  t: (k: string) => string;
}) {
  const [acik, setAcik] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!acik) return;
    const kapat = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAcik(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcik(false);
    };
    window.addEventListener("mousedown", kapat);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("mousedown", kapat);
      window.removeEventListener("keydown", esc);
    };
  }, [acik]);

  const aktif = props.profiller.find((p) => p.id === props.aktifId) ?? props.profiller[0];

  return (
    <div className="durum-menu-kap" ref={ref}>
      <button
        type="button"
        className="durum-kisi"
        title={props.t("persona.pick")}
        aria-expanded={acik}
        onClick={() => setAcik((v) => !v)}
      >
        <span className="durum-kisi-ad">{aktif?.ad ?? "Default"}</span>
        <ChevronDown size={12} />
      </button>
      {acik && (
        <div className="durum-menu">
          <span className="durum-menu-bas">{props.t("persona.pick")}</span>
          {props.profiller.map((p) => (
            <button
              key={p.id}
              type="button"
              className={p.id === props.aktifId ? "secili" : ""}
              onClick={() => {
                props.onSec(p.id);
                setAcik(false);
              }}
            >
              <span>{p.ad}</span>
              {p.id === props.aktifId && <Check size={12} />}
            </button>
          ))}
          <div className="durum-menu-ayrac" />
          <button
            type="button"
            onClick={() => {
              setAcik(false);
              props.onEdit();
            }}
          >
            <span>{props.t("persona.manage")}</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function App() {
  const [gateway, setGateway] = useState(() => localStorage.getItem("sakai_url") || VARSAYILAN);
  const [acik, setAcik] = useState(false);
  const [modeller, setModeller] = useState<ModelSatir[]>([]);
  const [tipler, setTipler] = useState<TiersInfo | null>(null);
  const [sayilar, setSayilar] = useState<Record<string, number>>({});

  const [threads, setThreads] = useState<ThreadSatir[]>([]);
  useEffect(() => {
    document.title = APP_NAME;
    devYakala();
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

  const [dil, setDil] = useState<Dil>(() => oku<Dil>("sakai_lang", "en"));
  const [shell, setShell] = useState(() => localStorage.getItem("sakai_shell") ?? "pwsh");
  const [ai, setAi] = useState(() => oku<boolean>("sakai_ai", true));
  const [shells, setShells] = useState<ShellDef[]>([]);
  const [ozelTemalar, setOzelTemalar] = useState<Tema[]>(() =>
    temalariOku(oku<unknown>("sakai_temalar", [])),
  );
  const [temaId, setTemaId] = useState(() => localStorage.getItem("sakai_tema") ?? "graphite");
  const [tier, setTier] = useState<Tier>(() => oku<Tier>("sakai_tier", "auto"));
  const [effort, setEffort] = useState<Secim>(() => oku<Secim>("sakai_effort", "low"));
  const [rounds, setRounds] = useState<Secim>(() => oku<Secim>("sakai_rounds", "low"));
  const [medya, setMedya] = useState<boolean>(() => oku<boolean>("sakai_medya", true));
  const [boltSec, setBoltSec] = useState<boolean>(() => oku<boolean>("sakai_bolts", true));
  const [kapali, setKapali] = useState<Record<string, boolean>>(() =>
    oku<Record<string, boolean>>("sakai_kapali", {}),
  );
  const [perModel, setPerModel] = useState<Record<string, Level>>(() =>
    oku<Record<string, Level>>("sakai_perModel", {}),
  );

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

  const [sekmeler, setSekmeler] = useState<Sekme[]>(() => {
    const kayit = oku<unknown>("sakai_sekmeler", []);
    const liste = Array.isArray(kayit) ? kayit.filter(sekmeGecerli) : [];
    const aiAcik = oku<boolean>("sakai_ai", true);
    const temiz = aiAcik
      ? liste
      : liste.filter((s) => s.kind !== "chat" && s.kind !== "sessions" && s.kind !== "logs");
    if (temiz.length) return temiz;
    return [{ id: "home", kind: "home" }];
  });
  const [aktifSekme, setAktifSekme] = useState(
    () => localStorage.getItem("sakai_aktif") ?? "chat-0",
  );

  const menuRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<string | null>(null);

  const t = useMemo(() => ceviri(dil), [dil]);
  const temalar = useMemo(() => [...HAZIR_TEMALAR, ...ozelTemalar], [ozelTemalar]);
  const aktifTema = temalar.find((x) => x.id === temaId) ?? temalar[0]!;

  useEffect(() => {
    temaUygula(aktifTema);
  }, [aktifTema]);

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
    yaz("sakai_sekmeler", sekmeler);
    localStorage.setItem("sakai_aktif", aktifSekme);
  }, [sekmeler, aktifSekme]);

  useEffect(() => {
    yaz("sakai_olaylar", olaylar);
  }, [olaylar]);

  useEffect(() => {
    if (!sekmeler.some((s) => s.id === aktifSekme)) setAktifSekme(sekmeler[0]!.id);
    // yalniz acilista bir kez
  }, []);

  function olay(yazi: string) {
    setOlaylar((o) => [`${saat()} ${yazi}`, ...o].slice(0, 200));
  }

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

  async function threadlerYukle() {
    try {
      const r = await threadApi.liste(gateway, arsiv);
      setThreads(r.items ?? []);
    } catch (e) {
      olay(`thread list: ${(e as Error).message}`);
    }
  }

  useEffect(() => {
    threadlerYukle();
  }, [arsiv, gateway]);

  useEffect(() => {
    let iptal = false;
    async function yukle() {
      try {
        const [m, ti, tl] = await Promise.all([
          havuz.modeller(gateway),
          tiers(gateway),
          threadApi.liste(gateway),
        ]);
        if (iptal) return;

        setModeller(m.items ?? []);
        setTipler(ti);

        let liste = tl.items ?? [];

        // eski tarayici oturumlarini bir kez ice aktar
        if (!liste.length) {
          const eski = oku<Oturum[]>("sakai_oturumlar", []);
          const eskiMesaj = oku<Mesaj[]>("sakai_history", []);
          const items: { title: string; messages: { role: string; content: Blok[] }[] }[] = [];

          for (const o of eski) {
            if (o.mesajlar?.length) items.push({ title: o.ad, messages: o.mesajlar });
          }
          if (!items.length && eskiMesaj.length) {
            items.push({ title: adOf(eskiMesaj) || "Eski sohbet", messages: eskiMesaj });
          }

          if (items.length) {
            await threadApi.iceAktar(gateway, items);
            localStorage.removeItem("sakai_oturumlar");
            localStorage.removeItem("sakai_history");
            liste = (await threadApi.liste(gateway)).items ?? [];
            olay(`imported ${items.length} threads`);
          }
        }

        if (!iptal) setThreads(liste);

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

  useEffect(() => {
    const dinle = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "k") {
        e.preventDefault();
        setPaletAcik((v) => !v);
      }
      if ((e.ctrlKey || e.metaKey) && k === ",") {
        e.preventDefault();
        ayarAc("general");
      }
      if ((e.ctrlKey || e.metaKey) && k === "t") {
        e.preventDefault();
        sekmeAc("chat");
      }
      if ((e.ctrlKey || e.metaKey) && k === "w") {
        e.preventDefault();
        sekmeKapat(aktifSekme);
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
        if (k === "s") {
          e.preventDefault();
          sekmeAc("sessions");
        } else if (k === "e") {
          e.preventDefault();
          sekmeAc("logs");
        } else if (k === "a") {
          e.preventDefault();
          sekmeAc("api");
        }
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [aktifSekme, sekmeler]);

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

  function sekmeAc(
    kind: "chat" | "settings" | "profile" | "browser" | "sessions" | "logs" | "api" | "terminal" | "files" | "svg" | "dev" | "home",
    ek = "",
  ) {
    setMenuAcik(false);
    if (!ai && (kind === "chat" || kind === "sessions" || kind === "logs")) return;
    if (kind === "chat") {
      const id = `chat-${kimlik()}`;
      setSekmeler((l) => [
        ...l,
        { id, kind: "chat", threadId: "", ...(ek ? { taslak: ek } : {}) },
      ]);
      setAktifSekme(id);
      return;
    }
    if (kind === "browser") {
      const id = `br-${kimlik()}`;
      setSekmeler((l) => [...l, { id, kind: "browser", url: ek }]);
      setAktifSekme(id);
      return;
    }
    if (kind === "home") {
      setSekmeler((l) => (l.some((s) => s.kind === "home") ? l : [...l, { id: "home", kind: "home" }]));
      setAktifSekme("home");
      return;
    }
    if (kind === "files") {
      const id = "files";
      setSekmeler((l) => (l.some((s) => s.kind === "files") ? l : [...l, { id, kind: "files" }]));
      setAktifSekme(id);
      return;
    }
    if (kind === "svg") {
      const id = "svg";
      setSekmeler((l) => (l.some((s) => s.kind === "svg") ? l : [...l, { id, kind: "svg" }]));
      setAktifSekme(id);
      return;
    }
    if (kind === "dev") {
      const id = "dev";
      setSekmeler((l) => (l.some((s) => s.kind === "dev") ? l : [...l, { id, kind: "dev" }]));
      setAktifSekme(id);
      return;
    }
    if (kind === "terminal") {
      const id = `term-${kimlik()}`;
      setSekmeler((l) => [...l, { id, kind: "terminal", shell }]);
      setAktifSekme(id);
      return;
    }
    setSekmeler((l) => (l.some((s) => s.kind === kind) ? l : [...l, { id: kind, kind } as Sekme]));
    setAktifSekme(kind);
  }

  function ayarAc(b: AyarBolum) {
    setAyarHedef({ bolum: b, n: Date.now() });
    sekmeAc("settings");
  }

  function ayarModSec(v: "view" | "edit") {
    setAyarMod(v);
    yaz("sakai_ayar_duzen", v);
  }

  function sekmeKapat(id: string) {
    const i = sekmeler.findIndex((s) => s.id === id);
    const kalan = sekmeler.filter((s) => s.id !== id);
    if (!kalan.length) {
      const yeni: Sekme = ai
        ? { id: `chat-${kimlik()}`, kind: "chat", threadId: "" }
        : { id: "home", kind: "home" };
      setSekmeler([yeni]);
      setAktifSekme(yeni.id);
      return;
    }
    setSekmeler(kalan);
    if (aktifSekme === id) {
      const sonraki = kalan[Math.min(Math.max(i, 0), kalan.length - 1)]!;
      setAktifSekme(sonraki.id);
    }
    window.setTimeout(() => {
      document
        .querySelector<HTMLTextAreaElement>(".panel:not(.gizli) .xterm-helper-textarea")
        ?.focus();
    }, 80);
  }

  function sohbetAc(threadId: string) {
    if (!ai) return;
    if (!threadId) {
      sekmeAc("chat");
      return;
    }
    const varOlan = sekmeler.find((s) => s.kind === "chat" && s.threadId === threadId);
    if (varOlan) {
      setAktifSekme(varOlan.id);
      return;
    }
    const id = `chat-${kimlik()}`;
    setSekmeler((l) => [...l, { id, kind: "chat", threadId }]);
    setAktifSekme(id);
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
    try {
      await threadApi.sil(gateway, id, arsiv);
      setThreads((l) => l.filter((x) => x.id !== id));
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
      olay(arsiv ? "thread deleted" : "thread archived");
    } catch (e) {
      olay(`delete error: ${(e as Error).message}`);
    }
  }

  async function oturumGeriAl(id: string) {
    try {
      await threadApi.geriAl(gateway, id);
      setThreads((l) => l.filter((x) => x.id !== id));
      olay("thread restored");
    } catch (e) {
      olay(`restore error: ${(e as Error).message}`);
    }
  }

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
    const liste: Komut[] = [
      { id: "chat", label: t("cmd.newChat"), run: yeniSohbet },
      { id: "models", label: t("cmd.models"), hint: `${modeller.length}`, run: () => ayarAc("models") },
      { id: "purposes", label: t("purposes.title"), run: () => ayarAc("purposes") },
      { id: "appearance", label: t("theme.title"), run: () => ayarAc("appearance") },
      { id: "connections", label: t("cmd.connections"), run: () => ayarAc("connections") },
      { id: "settings", label: t("cmd.settings"), run: () => ayarAc("general") },
      { id: "persona", label: t("persona.title"), run: () => ayarAc("persona") },
      { id: "profile", label: t("profile.title"), run: () => ayarAc("account") },
      { id: "browser", label: t("tab.browser"), run: () => sekmeAc("browser") },
      { id: "terminal", label: t("tab.terminal"), run: () => sekmeAc("terminal") },
      { id: "files", label: t("tab.files"), run: () => sekmeAc("files") },
      { id: "sessions", label: t("session.list"), run: () => sekmeAc("sessions") },
      { id: "log", label: t("cmd.log"), run: () => sekmeAc("logs") },
      { id: "api", label: t("tab.api"), run: () => ayarAc("api") },
      { id: "info", label: t("info.shortcuts"), run: () => setInfoAcik(true) },
      { id: "clear", label: t("cmd.clearLog"), run: () => setOlaylar([]) },
    ];
    for (const lv of ["low", "medium", "high"] as Level[]) {
      liste.push({
        id: `int-${lv}`,
        label: `${t("cmd.intel")} ${t(`level.${lv}`)}`,
        hint: tier === lv ? "●" : "",
        run: () => secildi(lv, setTier, "sakai_tier"),
      });
      liste.push({
        id: `eff-${lv}`,
        label: `${t("cmd.effort")} ${t(`effort.${lv}`)}`,
        hint: effort === lv ? "●" : "",
        run: () => secildi(lv, setEffort, "sakai_effort"),
      });
      liste.push({
        id: `turn-${lv}`,
        label: `${t("cmd.turns")} ${t(`turns.${lv}`)}`,
        hint: rounds === lv ? "●" : "",
        run: () => secildi(lv, setRounds, "sakai_rounds"),
      });
    }
    liste.push({
      id: "lang-en",
      label: `${t("cmd.lang")} English`,
      hint: dil === "en" ? "●" : "",
      run: () => dilSec("en"),
    });
    liste.push({
      id: "lang-tr",
      label: `${t("cmd.lang")} Türkçe`,
      hint: dil === "tr" ? "●" : "",
      run: () => dilSec("tr"),
    });
    liste.push({
      id: "mod",
      label: medya ? t("cmd.modalityOff") : t("cmd.modalityOn"),
      run: () => {
        const y = !medya;
        setMedya(y);
        yaz("sakai_medya", y);
      },
    });
    if (!ai) {
      const gizli = ["chat", "models", "connections", "persona", "sessions", "log", "mod"];
      return liste.filter(
        (c) =>
          !gizli.includes(c.id) &&
          !c.id.startsWith("int-") &&
          !c.id.startsWith("eff-") &&
          !c.id.startsWith("turn-"),
      );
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
        <div className="baslik-sekmeler">
          {sekmeler.map((s) => (
            <div
              key={s.id}
              className={`sekme ${s.id === aktifSekme ? "aktif" : ""}`}
              draggable
              onDragStart={(e) => {
                dragRef.current = s.id;
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                e.preventDefault();
                const from = dragRef.current;
                if (!from || from === s.id) return;
                setSekmeler((l) => {
                  const i = l.findIndex((x) => x.id === from);
                  const j = l.findIndex((x) => x.id === s.id);
                  if (i < 0 || j < 0 || i === j) return l;
                  const y = [...l];
                  const [tasan] = y.splice(i, 1);
                  y.splice(j, 0, tasan!);
                  return y;
                });
              }}
              onDragEnd={() => {
                dragRef.current = null;
              }}
              onClick={() => setAktifSekme(s.id)}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  sekmeKapat(s.id);
                }
              }}
            >
              <span className="sekme-ikon">{sekmeIkon(s)}</span>
              <span className="sekme-ad">{sekmeAd(s)}</span>
              <button
                type="button"
                className="sekme-kapat"
                onClick={(e) => {
                  e.stopPropagation();
                  sekmeKapat(s.id);
                }}
              >
                <Close size={10} />
              </button>
            </div>
          ))}
        </div>

        <div className="sekme-ekle-kap" ref={menuRef}>
          <button
            type="button"
            className={`sekme-ekle ${menuAcik ? "acik" : ""}`}
            title={t("tab.menu")}
            onClick={() => setMenuAcik((v) => !v)}
          >
            <Plus size={13} />
          </button>
          {menuAcik && (
            <div className="sekme-menu">
              {(
                [
                  ["home", t("home.title")],
                  ["chat", t("tab.chat")],
                  ["sessions", t("tab.sessions")],
                  ["browser", t("tab.browser")],
                  ["terminal", t("tab.terminal")],
                  ["files", t("tab.files")],
                  ["svg", t("tab.svg")],
                  ["dev", t("tab.dev")],
                  ["logs", t("tab.logs")],
                  ["settings", t("tab.settings")],
                ] as const
              )
                .filter(([k]) => ai || !(["chat", "sessions", "logs"] as readonly string[]).includes(k))
                .map(([kind, label]) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => (kind === "settings" ? ayarAc("general") : sekmeAc(kind))}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="baslik-sag">
          <PencereKontrol t={t} />
        </div>
      </header>

      <div className="icerik">
        {sekmeler.map((s) => {
          if (s.kind !== "chat") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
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
            </div>
          );
        })}

        {aktif.kind === "settings" && (
          <div className="panel">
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
          </div>
        )}

        {aktif.kind === "profile" && (
          <div className="panel panel-kaydir">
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
          </div>
        )}

        {sekmeler.map((s) => {
          if (s.kind !== "browser") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
              <BrowserView
                url={s.url}
                onUrl={(u, ad) => {
                  setSekmeler((l) => l.map((x) => (x.id === s.id ? { ...x, url: u } : x)));
                  gezintiEkle(u, ad);
                }}
                t={t}
              />
            </div>
          );
        })}

        {sekmeler.map((s) => {
          if (s.kind !== "terminal") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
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
            </div>
          );
        })}

        {aktif.kind === "sessions" && (
          <div className="panel">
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
          </div>
        )}

        {aktif.kind === "logs" && (
          <div className="panel">
            <LogsView
              olaylar={olaylar}
              bilgi={bilgi}
              why={why}
              onCloseWhy={() => setWhy(null)}
              onClear={() => setOlaylar([])}
              t={t}
            />
          </div>
        )}

        {aktif.kind === "api" && (
          <div className="panel panel-kaydir">
            <div className="sayfa-icerik">
              <ApiView gateway={gateway} acik={acik} t={t} />
            </div>
          </div>
        )}

        {aktif.kind === "files" && (
          <div className="panel">
            <FilesView t={t} />
          </div>
        )}

        {aktif.kind === "svg" && (
          <div className="panel">
            <Editor t={t} />
          </div>
        )}

        {aktif.kind === "dev" && (
          <div className="panel">
            <DevModeView />
          </div>
        )}

        {aktif.kind === "home" && (
          <div className="panel">
            <HomeView
              ai={ai}
              threads={threads}
              gezinti={gezinti}
              onOpen={(k) => sekmeAc(k)}
              onOpenSite={siteAc}
              onOpenThread={sohbetAc}
              t={t}
            />
          </div>
        )}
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
