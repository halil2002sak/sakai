// app.tsx - sakai kabugu: pencere basligi, sekmeler, sol ray, durum cubugu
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
  type Mesaj,
  type ModelSatir,
  type ThreadSatir,
  type Tier,
  type TiersInfo,
} from "./api";
import { ceviri, type Dil } from "./i18n";
import {
  Archive,
  ArchiveRestore,
  ChatIcon,
  Close,
  Logo,
  Globe,
  LogIcon,
  Minus,
  More,
  PanelClose,
  PanelOpen,
  Plus,
  Search,
  Settings as SettingsIcon,
  Square,
  Trash,
  UserIcon,
} from "./icons";
import { ModelsPanel } from "./models";
import { Palette, type Komut } from "./palette";
import { SettingsView, type AyarBolum } from "./settings";
import { BrowserView } from "./browser";
import { ConnectionsView } from "./connections";
import { PersonaView } from "./persona";
import { ProfileView } from "./profile";
import { ilkProfiller, profilTalimat, type Profil } from "./persona";
import { ChatPane } from "./chat";
import { Cycle, IconBtn, Switch } from "./ui";
import { winApi } from "./win";

const SURUM = "v1";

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

function kisa(ref: string): string {
  return ref.replace(/^[^/]+\//, "");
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
  | { id: string; kind: "chat"; threadId: string }
  | { id: string; kind: "settings" }
  | { id: string; kind: "profile" }
  | { id: string; kind: "browser"; url: string };

function kimlik(): string {
  return crypto.randomUUID().slice(0, 8);
}

function PencereKontrol({ t }: { t: (k: string) => string }) {
  const api = winApi();
  const [acik, setAcik] = useState(false);
  const [max, setMax] = useState(false);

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

function WhyPanel(props: {
  mesajlar: Mesaj[];
  index: number;
  onClose: () => void;
  t: (k: string) => string;
}) {
  const { t, index } = props;
  const m = props.mesajlar[index];
  if (!m) return null;

  const meta = m.meta;
  let soru = "";
  for (let i = index - 1; i >= 0; i--) {
    const x = props.mesajlar[i];
    if (x?.role === "user") {
      soru = x.content
        .filter((b) => b.type === "text")
        .map((b) => (b.type === "text" ? b.text : ""))
        .join("");
      break;
    }
  }

  return (
    <>
      <div className="gunluk-ust">
        <span>{t("why.title")}</span>
        <button type="button" className="mini-btn" onClick={props.onClose}>
          {t("why.close")}
        </button>
      </div>

      <div className="why">
        <div className="why-satir">
          <b>{t("why.message")}</b>
          <span>{soru || "—"}</span>
        </div>

        {meta ? (
          <>
            <div className="why-satir">
              <b>{t("why.choice")}</b>
              <span className="mono">{meta.model ?? "—"}</span>
            </div>
            <div className="why-satir">
              <b>{t("why.settings")}</b>
              <span className="mono">
                {[meta.tier, meta.effort, meta.passes].filter(Boolean).join(" · ") || "—"}
              </span>
            </div>
            <div className="why-satir">
              <b>{t("why.pick")}</b>
              <span>{meta.judge ? t("why.judge") : t("why.auto")}</span>
            </div>
            <div className="why-satir">
              <b>{t("why.tools")}</b>
              <span>{meta.tools?.length ? meta.tools.join(", ") : "—"}</span>
            </div>
            <div className="why-satir">
              <b>{t("why.usage")}</b>
              <span className="mono">
                {meta.usage?.input ?? 0} → {meta.usage?.output ?? 0} · {meta.ms ?? 0} ms
              </span>
            </div>
          </>
        ) : (
          <div className="why-satir soluk">{t("why.none")}</div>
        )}

        <div className="why-satir">
          <b>{t("why.answer")}</b>
          <span>
            {m.content
              .filter((b) => b.type === "text")
              .map((b) => (b.type === "text" ? b.text : ""))
              .join("")}
          </span>
        </div>
      </div>
    </>
  );
}

export function App() {
  const [gateway, setGateway] = useState(() => localStorage.getItem("sakai_url") || VARSAYILAN);
  const [acik, setAcik] = useState(false);
  const [modeller, setModeller] = useState<ModelSatir[]>([]);
  const [tipler, setTipler] = useState<TiersInfo | null>(null);
  const [sayilar, setSayilar] = useState<Record<string, number>>({});

  const [threads, setThreads] = useState<ThreadSatir[]>([]);
  const [isim, setIsim] = useState(() => localStorage.getItem("sakai_isim") ?? "");
  const [profiller, setProfiller] = useState<Profil[]>(() =>
    oku<Profil[]>("sakai_profiller", ilkProfiller()),
  );
  const [profilId, setProfilId] = useState(
    () => localStorage.getItem("sakai_profil") ?? "default",
  );

  const [olaylar, setOlaylar] = useState<string[]>([]);
  const [bilgi, setBilgi] = useState("");
  const [secilenModel, setSecilenModel] = useState("");
  const [why, setWhy] = useState<{ mesajlar: Mesaj[]; index: number } | null>(null);

  const [dil, setDil] = useState<Dil>(() => oku<Dil>("sakai_lang", "en"));
  const [tier, setTier] = useState<Tier>(() => oku<Tier>("sakai_tier", "auto"));
  const [effort, setEffort] = useState<Level>(() => oku<Level>("sakai_effort", "low"));
  const [rounds, setRounds] = useState<Level>(() => oku<Level>("sakai_rounds", "low"));
  const [medya, setMedya] = useState<boolean>(() => oku<boolean>("sakai_medya", true));
  const [boltSec, setBoltSec] = useState<boolean>(() => oku<boolean>("sakai_bolts", true));
  const [kapali, setKapali] = useState<Record<string, boolean>>(() =>
    oku<Record<string, boolean>>("sakai_kapali", {}),
  );
  const [perModel, setPerModel] = useState<Record<string, Level>>(() =>
    oku<Record<string, Level>>("sakai_perModel", {}),
  );

  const [ray, setRay] = useState(() => oku<boolean>("sakai_ray", false));
  const [arsiv, setArsiv] = useState(false);
  const [logAcik, setLogAcik] = useState(false);
  const [paletAcik, setPaletAcik] = useState(false);
  const [menuAcik, setMenuAcik] = useState(false);
  const [ayarHedef, setAyarHedef] = useState<{ bolum: AyarBolum; n: number } | null>(null);
  const [ayarMod, setAyarMod] = useState<"view" | "edit">(() =>
    oku<"view" | "edit">("sakai_ayar_mod", "view"),
  );
  const [yenile, setYenile] = useState(0);

  const [sekmeler, setSekmeler] = useState<Sekme[]>(() => [
    { id: "chat-0", kind: "chat", threadId: "" },
  ]);
  const [aktifSekme, setAktifSekme] = useState("chat-0");

  const menuRef = useRef<HTMLDivElement | null>(null);

  const t = useMemo(() => ceviri(dil), [dil]);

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
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [aktifSekme, sekmeler]);

  const acikModeller = useMemo(() => modeller.filter((m) => !kapali[m.ref]), [modeller, kapali]);
  const aktifProfil = profiller.find((p) => p.id === profilId) ?? profiller[0];

  function ayarYaz(anahtar: string, deger: unknown) {
    yaz(anahtar, deger);
  }

  function secildi(v: Level, set: (x: Level) => void, anahtar: string) {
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

  function sekmeAc(kind: "chat" | "settings" | "profile" | "browser") {
    setMenuAcik(false);
    if (kind === "chat") {
      const id = `chat-${kimlik()}`;
      setSekmeler((l) => [...l, { id, kind: "chat", threadId: "" }]);
      setAktifSekme(id);
      return;
    }
    if (kind === "browser") {
      const id = `br-${kimlik()}`;
      setSekmeler((l) => [...l, { id, kind: "browser", url: "" }]);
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
    yaz("sakai_ayar_mod", v);
  }

  function sekmeKapat(id: string) {
    const i = sekmeler.findIndex((s) => s.id === id);
    const kalan = sekmeler.filter((s) => s.id !== id);
    if (!kalan.length) {
      const yeni: Sekme = { id: `chat-${kimlik()}`, kind: "chat", threadId: "" };
      setSekmeler([yeni]);
      setAktifSekme(yeni.id);
      return;
    }
    setSekmeler(kalan);
    if (aktifSekme === id) {
      const sonraki = kalan[Math.min(Math.max(i, 0), kalan.length - 1)]!;
      setAktifSekme(sonraki.id);
    }
  }

  function sohbetAc(threadId: string) {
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
    if (!window.confirm(t(arsiv ? "session.deleteForever" : "session.archiveConfirm"))) return;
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

  function rayDegistir() {
    setRay((v) => {
      yaz("sakai_ray", !v);
      return !v;
    });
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

  const komutlar: Komut[] = useMemo(() => {
    const liste: Komut[] = [
      { id: "chat", label: t("cmd.newChat"), run: yeniSohbet },
      { id: "models", label: t("cmd.models"), hint: `${modeller.length}`, run: () => ayarAc("models") },
      { id: "connections", label: t("cmd.connections"), run: () => ayarAc("connections") },
      { id: "settings", label: t("cmd.settings"), run: () => ayarAc("general") },
      { id: "persona", label: t("persona.title"), run: () => ayarAc("persona") },
      { id: "profile", label: t("profile.title"), run: () => sekmeAc("profile") },
      { id: "browser", label: t("tab.browser"), run: () => sekmeAc("browser") },
      { id: "log", label: t("cmd.log"), run: () => setLogAcik((v) => !v) },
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
    return liste;
  }, [t, tier, effort, rounds, dil, medya, modeller.length, sekmeler, aktifSekme]);

  const aktif = sekmeler.find((s) => s.id === aktifSekme) ?? sekmeler[0]!;
  const aktifThreadId = aktif.kind === "chat" ? aktif.threadId : "";

  function sekmeAd(s: Sekme): string {
    if (s.kind === "chat") {
      const th = threads.find((x) => x.id === s.threadId);
      return th?.title || t("tab.newChat");
    }
    if (s.kind === "settings") return t("tab.settings");
    if (s.kind === "profile") return t("profile.title");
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
    if (s.kind === "profile") return <UserIcon size={12} />;
    return <SettingsIcon size={12} />;
  }

  const durum = acik ? t("status.connected") : t("status.offline");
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
    instructions: profilTalimat(aktifProfil),
    isim,
  };

  return (
    <div className={`uygulama ${ray ? "ray-acik" : ""} ${logAcik ? "loglu" : ""}`}>
      <aside className="ray">
        <div className="ray-tepe">
          <button
            type="button"
            className="ray-marka"
            title={ray ? t("nav.collapse") : t("nav.expand")}
            onClick={rayDegistir}
          >
            <span className="ray-logo">
              <Logo size={19} />
            </span>
            {ray && <span className="ray-ad">sakai</span>}
            <span className="ray-katla">
              {ray ? <PanelClose size={15} /> : <PanelOpen size={15} />}
            </span>
          </button>
        </div>

        {!ray && (
          <div className="ray-ince">
            <IconBtn title={t("nav.command")} onClick={() => setPaletAcik(true)}>
              <Search />
            </IconBtn>
            <IconBtn title={t("session.new")} onClick={yeniSohbet}>
              <Plus />
            </IconBtn>
          </div>
        )}

        {ray && (
          <>
            <div className="ray-eylem-ust">
              <button type="button" className="ray-yeni" onClick={yeniSohbet}>
                <Plus size={14} />
                <span>{t("session.new")}</span>
              </button>
              <IconBtn
                title={t("session.archive")}
                active={arsiv}
                onClick={() => setArsiv((v) => !v)}
              >
                <Archive />
              </IconBtn>
              <IconBtn title={t("nav.command")} onClick={() => setPaletAcik(true)}>
                <Search />
              </IconBtn>
            </div>

            <div className="ray-liste">
              {arsiv && <div className="ray-liste-bas">{t("session.archive")}</div>}
              {threads.length === 0 && (
                <div className="ray-bos">
                  {arsiv ? t("session.archiveEmpty") : t("session.empty")}
                </div>
              )}
              {threads.map((o) => (
                <div
                  key={o.id}
                  className={`ray-kart ${o.id === aktifThreadId ? "aktif" : ""} ${
                    arsiv ? "arsivde" : ""
                  }`}
                  onClick={() => (arsiv ? undefined : sohbetAc(o.id))}
                  title={o.title || t("session.untitled")}
                >
                  <div className="ray-kart-ust">
                    <span className="ray-kart-ikon">
                      <ChatIcon size={12} />
                    </span>
                    <span className="ray-kart-sayi">
                      {o.count} {t("status.messages")}
                    </span>
                    <button
                      type="button"
                      className={`ray-kart-sil ${arsiv ? "geri" : ""}`}
                      title={arsiv ? t("session.restore") : t("session.delete")}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (arsiv) oturumGeriAl(o.id);
                        else oturumSil(o.id);
                      }}
                    >
                      {arsiv ? <ArchiveRestore size={12} /> : <Trash size={12} />}
                    </button>
                  </div>
                  <div className="ray-kart-ad">{o.title || t("session.untitled")}</div>
                  {o.summary && <div className="ray-kart-not">{o.summary}</div>}
                  <div className="ray-kart-alt">
                    <span className="chip">{new Date(o.updatedAt).toLocaleDateString()}</span>
                    <span className="mono ray-kart-id">#{o.id.slice(0, 6)}</span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="ray-alt">
          {ray && (
            <div className="ray-istat">
              <span>
                <b>{sayilar.tools ?? 0}</b>
                {t("pool.tools")}
              </span>
              <span>
                <b>{sayilar.agents ?? 0}</b>
                {t("pool.agents")}
              </span>
              <span>
                <b>{sayilar.workflows ?? 0}</b>
                {t("pool.flows")}
              </span>
              <span>
                <b>{sayilar.swarms ?? 0}</b>
                {t("pool.swarms")}
              </span>
            </div>
          )}
          <div className="ray-eylemler">
            <button
              type="button"
              className="ray-profil"
              title={t("profile.title")}
              onClick={() => sekmeAc("profile")}
            >
              <span className="avatar">
                {isim.trim() ? isim.trim()[0]!.toUpperCase() : <Logo size={13} />}
              </span>
            </button>
            <button
              type="button"
              className="ray-dil"
              title={t("language")}
              onClick={() => dilSec(dil === "en" ? "tr" : "en")}
            >
              {dil.toUpperCase()}
            </button>
            <IconBtn
              title={t("nav.settings")}
              onClick={() => ayarAc("general")}
              active={aktifSekme === "settings"}
            >
              <SettingsIcon />
            </IconBtn>
            <IconBtn title={t("nav.log")} onClick={() => setLogAcik((v) => !v)} active={logAcik}>
              <LogIcon />
            </IconBtn>
          </div>
        </div>
      </aside>

      <header className="baslik">
        <div className="baslik-sekmeler">
          {sekmeler.map((s) => (
            <div
              key={s.id}
              className={`sekme ${s.id === aktifSekme ? "aktif" : ""}`}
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
            className="sekme-ekle"
            title={t("tab.menu")}
            onClick={() => setMenuAcik((v) => !v)}
          >
            <Plus size={13} />
          </button>
          {menuAcik && (
            <div className="sekme-menu">
              {(
                [
                  ["chat", t("tab.newChat")],
                  ["settings", t("tab.settings")],
                  ["profile", t("profile.title")],
                  ["browser", t("tab.browser")],
                ] as const
              ).map(([kind, label]) => (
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
                ayar={ayar}
                t={t}
                onThread={(id) => {
                  sekmeThread(s.id, id);
                  threadlerYukle();
                }}
                onThreads={threadlerYukle}
                onPick={setSecilenModel}
                onEvent={olay}
                onInfo={setBilgi}
                onWhy={(mesajlar, index) => setWhy({ mesajlar, index })}
                onOpenLog={() => setLogAcik(true)}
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
              onSettings={() => ayarAc("general")}
              t={t}
            />
          </div>
        )}

        {sekmeler.map((s) => {
          if (s.kind !== "browser") return null;
          return (
            <div key={s.id} className={`panel ${s.id === aktifSekme ? "" : "gizli"}`}>
              <BrowserView
                url={s.url}
                onUrl={(u) =>
                  setSekmeler((l) => l.map((x) => (x.id === s.id ? { ...x, url: u } : x)))
                }
                t={t}
              />
            </div>
          );
        })}
      </div>

      {logAcik && (
        <aside className="gunluk">
          {why ? (
            <WhyPanel
              mesajlar={why.mesajlar}
              index={why.index}
              onClose={() => setWhy(null)}
              t={t}
            />
          ) : (
            <>
              <div className="gunluk-ust">
                <span>{t("events.title")}</span>
                <IconBtn title={t("action.clear")} onClick={() => setOlaylar([])}>
                  <Trash />
                </IconBtn>
              </div>
              <div className="gunluk-liste">
                {olaylar.map((o, i) => (
                  <div key={i} className="gunluk-satir">
                    {o}
                  </div>
                ))}
              </div>
              <div className="gunluk-ust">{t("info.title")}</div>
              <div className="gunluk-bilgi">{bilgi}</div>
            </>
          )}
        </aside>
      )}

      <footer className="durum">
        <div className="durum-sol">
          <span className={`nokta ${acik ? "iyi" : "kotu"}`} />
          <span>{durum}</span>
          <span className="ayrac">·</span>
          <span className="mono">{gateway.replace(/^https?:\/\//, "")}</span>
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
            options={(["low", "medium", "high"] as Level[]).map((lv) => ({
              value: lv,
              label: t(`effort.${lv}`),
            }))}
            onChange={(v) => secildi(v, setEffort, "sakai_effort")}
          />
          <Cycle
            label={t("turns")}
            value={rounds}
            options={(["low", "medium", "high"] as Level[]).map((lv) => ({
              value: lv,
              label: t(`turns.${lv}`),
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
          <span className="secik">{secilenModel ? kisa(secilenModel) : "auto"}</span>
          <span className="ayrac">·</span>
          <span className="mono">{SURUM}</span>
        </div>
      </footer>

      <Palette open={paletAcik} onClose={() => setPaletAcik(false)} commands={komutlar} t={t} />
    </div>
  );
}

const kok = document.getElementById("kok");
if (kok) createRoot(kok).render(<App />);
