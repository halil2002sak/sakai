// app.tsx - sakai arayuzu
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  VARSAYILAN,
  akis,
  havuz,
  profilApi,
  saglik,
  threadApi,
  tiers,
  urlAyarla,
  type Blok,
  type CevapMeta,
  type Level,
  type Mesaj,
  type ModelSatir,
  type ThreadSatir,
  type Tier,
  type TiersInfo,
} from "./api";
import { ceviri, type Dil } from "./i18n";
import {
  AudioIcon,
  Close,
  ImageIcon,
  Logo,
  LogIcon,
  PanelIcon,
  Plus,
  Send,
  Settings as SettingsIcon,
  Spark,
  Trash,
  VideoIcon,
} from "./icons";
import { ModelsPanel } from "./models";
import { Palette, type Komut } from "./palette";
import { SettingsView } from "./settings";
import { BrowserView } from "./browser";
import { ConnectionsSheet } from "./connections";
import { PersonaSheet } from "./persona";
import { ilkProfiller, profilTalimat, type Profil } from "./persona";
import { IconBtn, Cycle, Segmented, Sheet, Switch } from "./ui";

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

function metinOf(m: Mesaj): string {
  return m.content
    .filter((b) => b.type === "text")
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("");
}

function kisa(ref: string): string {
  return ref.replace(/^[^/]+\//, "");
}

type Oturum = { id: string; ad: string; mesajlar: Mesaj[]; guncelleme: number };

type Sekme = { id: string; kind: "chat" | "settings" | "browser"; url?: string };

function adOf(mesajlar: Mesaj[]): string {
  for (const m of mesajlar) {
    if (m.role !== "user") continue;
    const t = metinOf(m).trim();
    if (t) return t.length > 34 ? `${t.slice(0, 34)}…` : t;
  }
  return "";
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
      soru = metinOf(x);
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
          <span>{metinOf(m)}</span>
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

  const [mesajlar, setMesajlar] = useState<Mesaj[]>(() => oku<Mesaj[]>("sakai_history", []));
  const [threads, setThreads] = useState<ThreadSatir[]>([]);
  const [threadId, setThreadId] = useState(() => localStorage.getItem("sakai_thread") ?? "");
  const [why, setWhy] = useState<number | null>(null);
  const [isim, setIsim] = useState(() => localStorage.getItem("sakai_isim") ?? "");
  const [profiller, setProfiller] = useState<Profil[]>(() =>
    oku<Profil[]>("sakai_profiller", ilkProfiller()),
  );
  const [profilId, setProfilId] = useState(
    () => localStorage.getItem("sakai_profil") ?? "default",
  );

  const [girdi, setGirdi] = useState("");
  const [ekler, setEkler] = useState<Blok[]>([]);
  const [ekleAcik, setEkleAcik] = useState(false);
  const [gecen, setGecen] = useState(0);
  const [mesgul, setMesgul] = useState(false);

  const [olaylar, setOlaylar] = useState<string[]>([]);
  const [bilgi, setBilgi] = useState("");
  const [secilenModel, setSecilenModel] = useState("");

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
  const [logAcik, setLogAcik] = useState(false);
  const [paletAcik, setPaletAcik] = useState(false);
  const [modellerAcik, setModellerAcik] = useState(false);
  const [baglantiAcik, setBaglantiAcik] = useState(false);
  const [personaAcik, setPersonaAcik] = useState(false);
  const [yenile, setYenile] = useState(0);
  const [sekmeler, setSekmeler] = useState<Sekme[]>([{ id: "chat", kind: "chat" }]);
  const [aktifSekme, setAktifSekme] = useState("chat");

  const sonRef = useRef<HTMLDivElement | null>(null);
  const dosyaRef = useRef<HTMLInputElement | null>(null);
  const atlaRef = useRef<string | null>(null);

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
    if (threadId) localStorage.setItem("sakai_thread", threadId);
    else localStorage.removeItem("sakai_thread");
  }, [threadId]);

  useEffect(() => {
    if (!threadId) {
      setMesajlar([]);
      return;
    }
    if (atlaRef.current === threadId) {
      atlaRef.current = null;
      return;
    }
    let iptal = false;
    threadApi
      .get(gateway, threadId)
      .then((d) => {
        if (iptal) return;
        setMesajlar(
          d.events.map((e) => ({
            role: e.role === "user" ? "user" : "assistant",
            content: e.content,
            ...(e.meta ? { meta: e.meta } : {}),
          })),
        );
      })
      .catch((e) => {
        if (iptal) return;
        const m = (e as Error).message;
        if (m.includes("404")) {
          setThreadId("");
          setMesajlar([]);
        }
        olay(`thread load: ${m}`);
      });
    return () => {
      iptal = true;
    };
  }, [threadId, gateway]);

  useEffect(() => {
    const d = sonRef.current;
    if (d) d.scrollTop = d.scrollHeight;
  }, [mesajlar]);

  useEffect(() => {
    if (!mesgul) {
      setGecen(0);
      return;
    }
    const z = setInterval(() => setGecen((g) => g + 1), 1000);
    return () => clearInterval(z);
  }, [mesgul]);

  useEffect(() => {
    const dinle = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "k") {
        e.preventDefault();
        setPaletAcik((v) => !v);
      }
      if ((e.ctrlKey || e.metaKey) && k === ",") {
        e.preventDefault();
        sekmeAc("settings");
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, []);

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

  function gorselSec() {
    dosyaRef.current?.click();
  }

  function dosyaAl(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 8_000_000) {
      olay("error: image over 8 MB");
      return;
    }
    const okuyucu = new FileReader();
    okuyucu.onload = () => {
      setEkler((a) => [...a, { type: "image", url: String(okuyucu.result) }]);
      olay(`image attached: ${Math.round(f.size / 1024)} KB`);
    };
    okuyucu.readAsDataURL(f);
  }

  function baglantiEkle(kind: "video" | "audio") {
    const v = window.prompt(
      kind === "video" ? "Video URL (mp4)" : "Audio URL (mp3 / wav)",
    );
    if (!v?.trim()) return;
    setEkler((a) => [...a, { type: kind, url: v.trim() }]);
  }

  function ekSil(i: number) {
    setEkler((a) => a.filter((_, j) => j !== i));
  }

  function goster(m: Mesaj): string {
    const etiket = m.content
      .filter((b) => b.type !== "text")
      .map((b) => (b.type === "image" ? "[image]" : b.type === "video" ? "[video]" : "[audio]"))
      .join(" ");
    const metin = metinOf(m);
    return [etiket, metin].filter(Boolean).join("\n");
  }

  async function gonder() {
    const metin = girdi.trim();
    if ((!metin && !ekler.length) || mesgul) return;

    if (modeller.length && !acikModeller.length) {
      olay("error: all models are off");
      return;
    }

    let tid = threadId;
    if (!tid) {
      const t = await threadApi.olustur(gateway).catch((e: Error) => {
        olay(`thread error: ${e.message}`);
        return null;
      });
      if (!t) return;
      tid = t.id;
      atlaRef.current = t.id;
      setThreads((l) => [t, ...l]);
      setThreadId(t.id);
    }

    setMesgul(true);
    setWhy(null);
    setGirdi("");
    setEkleAcik(false);

    const onceki = mesajlar;
    const icerik: Blok[] = [
      ...ekler,
      ...(metin ? [{ type: "text" as const, text: metin }] : []),
    ];
    const kullanici: Mesaj = { role: "user", content: icerik };
    setMesajlar([...onceki, kullanici, { role: "assistant", content: [] }]);
    setEkler([]);

    let toplam = "";

    try {
      for await (const ev of akis(gateway, {
        version: "v1",
        target: "auto",
        session: tid,
        threadId: tid,
        stream: true,
        instructions: profilTalimat(aktifProfil),
        reasoning: {
          tier,
          effort,
          rounds,
          modality: medya,
          ...(Object.keys(perModel).length ? { perModel } : {}),
          ...(acikModeller.length && acikModeller.length < modeller.length
            ? { enabled: acikModeller.map((m) => m.ref) }
            : {}),
          ...(boltSec ? { judge: true } : {}),
        },
        messages: [...onceki, kullanici],
      })) {
        if (ev.type === "start") {
          const ad = `${ev.provider}/${ev.native}`;
          setSecilenModel(ad);
          setBilgi(
            [
              `gateway: ${gateway}`,
              `model: ${ad}`,
              `intelligence: ${tier} | reasoning: ${effort} | passes: ${rounds}`,
              `modality: ${medya ? "on" : "off"} | pick: ${boltSec ? "judge" : "auto"}`,
              `session: ${tid.slice(0, 8)}`,
            ].join("\n"),
          );
          olay(`started: ${ad}`);
        } else if (ev.type === "text") {
          toplam += ev.text;
          setMesajlar((g) => {
            const k = [...g];
            k[k.length - 1] = { role: "assistant", content: [{ type: "text", text: toplam }] };
            return k;
          });
        } else if (ev.type === "tool") {
          olay(`tool ${ev.phase}: ${ev.name ?? ev.index}`);
        } else if (ev.type === "done") {
          if (ev.meta) {
            setMesajlar((g) => {
              const k = [...g];
              const son = k[k.length - 1];
              if (son && son.role === "assistant") k[k.length - 1] = { ...son, meta: ev.meta };
              return k;
            });
          }
          olay(`done: ${ev.finish} | ${ev.usage.input}->${ev.usage.output}`);
          threadApi
            .liste(gateway)
            .then((r) => setThreads(r.items ?? []))
            .catch(() => {});
        } else if (ev.type === "error") {
          throw new Error(ev.error.message);
        }
      }

      if (!toplam) {
        setMesajlar((g) => {
          const k = [...g];
          k[k.length - 1] = {
            role: "assistant",
            content: [{ type: "text", text: t("msg.empty") }],
          };
          return k;
        });
      }
    } catch (e) {
      const m = `${t("msg.error")}: ${(e as Error).message}`;
      setMesajlar((g) => {
        const k = [...g];
        k[k.length - 1] = { role: "assistant", content: [{ type: "text", text: m }] };
        return k;
      });
      olay(m);
    } finally {
      setMesgul(false);
    }
  }

  function yeniSohbet() {
    setThreadId("");
    setMesajlar([]);
    setGirdi("");
    setEkler([]);
    setWhy(null);
    olay("new thread");
  }

  function oturumAc(id: string) {
    if (id === threadId) return;
    setThreadId(id);
    setMesajlar([]);
    setGirdi("");
    setEkler([]);
    setWhy(null);
    olay(`thread: ${id.slice(0, 8)}`);
  }

  async function oturumSil(id: string) {
    if (!window.confirm(t("session.delete"))) return;
    try {
      await threadApi.sil(gateway, id);
      const kalan = threads.filter((x) => x.id !== id);
      setThreads(kalan);
      if (id === threadId) {
        if (kalan.length) setThreadId(kalan[0]!.id);
        else {
          setThreadId("");
          setMesajlar([]);
        }
      }
      olay("thread deleted");
    } catch (e) {
      olay(`delete error: ${(e as Error).message}`);
    }
  }

  function rayDegistir() {
    setRay((v) => {
      yaz("sakai_ray", !v);
      return !v;
    });
  }

  function sekmeAc(kind: "settings" | "browser") {
    if (kind === "settings") {
      setSekmeler((l) =>
        l.some((s) => s.kind === "settings") ? l : [...l, { id: "settings", kind: "settings" }],
      );
      setAktifSekme("settings");
      return;
    }
    const id = crypto.randomUUID().slice(0, 8);
    setSekmeler((l) => [...l, { id, kind: "browser", url: "" }]);
    setAktifSekme(id);
  }

  function sekmeKapat(id: string) {
    if (id === "chat") return;
    setSekmeler((l) => l.filter((s) => s.id !== id));
    setAktifSekme((a) => (a === id ? "chat" : a));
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
      { id: "models", label: t("cmd.models"), hint: `${modeller.length}`, run: () => setModellerAcik(true) },
      { id: "connections", label: t("cmd.connections"), run: () => setBaglantiAcik(true) },
      { id: "settings", label: t("cmd.settings"), run: () => sekmeAc("settings") },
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
  }, [t, tier, effort, rounds, dil, medya, modeller.length]);

  const saatSimdi = new Date().getHours();
  const selamKey =
    saatSimdi < 5 ? "night" : saatSimdi < 12 ? "morning" : saatSimdi < 18 ? "afternoon" : saatSimdi < 23 ? "evening" : "night";
  const selam = `${t(`home.${selamKey}`)}${isim ? `, ${isim}` : ""}`;
  const ev = !threadId || mesajlar.length === 0;

  const composer = (buyuk: boolean) => (
    <form
      className={`yaz ${buyuk ? "buyuk" : ""}`}
      onSubmit={(e) => {
        e.preventDefault();
        gonder();
      }}
    >
      <div className="yaz-kutu">

        {ekler.length > 0 && (
          <div className="ekler">
            {ekler.map((e, i) => (
              <span key={`${e.type}-${i}`} className="ek">
                {e.type === "image" ? t("attach.image") : e.type === "video" ? t("attach.video") : t("attach.audio")}
                <button
                  type="button"
                  className="ek-sil"
                  title={t("attach.remove")}
                  onClick={() => ekSil(i)}
                >
                  <Close size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          className="girdi-alani"
          rows={2}
          value={girdi}
          placeholder={t("composer.placeholder")}
          onChange={(e) => setGirdi(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              gonder();
            }
          }}
        />

        <div className="yaz-alt">
          <div className={`ekle ${ekleAcik ? "acik" : ""}`}>
            <input ref={dosyaRef} type="file" accept="image/*" hidden onChange={dosyaAl} />
            <IconBtn
              title={ekleAcik ? t("attach.remove") : t("attach.add")}
              onClick={() => setEkleAcik((v) => !v)}
              active={ekleAcik}
            >
              {ekleAcik ? <Close /> : <Plus />}
            </IconBtn>
            <div className="ekle-grup">
              <IconBtn
                title={t("attach.image")}
                onClick={() => {
                  setEkleAcik(false);
                  gorselSec();
                }}
              >
                <ImageIcon />
              </IconBtn>
              <IconBtn
                title={t("attach.video")}
                onClick={() => {
                  setEkleAcik(false);
                  baglantiEkle("video");
                }}
              >
                <VideoIcon />
              </IconBtn>
              <IconBtn
                title={t("attach.audio")}
                onClick={() => {
                  setEkleAcik(false);
                  baglantiEkle("audio");
                }}
              >
                <AudioIcon />
              </IconBtn>
            </div>
          </div>
          <span className="esnek" />
          <span className="ipucu">{t("composer.enter")}</span>
          <button
            className="gonder"
            type="submit"
            disabled={mesgul || (!girdi.trim() && !ekler.length)}
          >
            {mesgul ? (
              <span className="bekle">
                <span className="nokta-nabiz" />
                {gecen}s
              </span>
            ) : (
              <>
                <Send />
                {t("composer.send")}
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );

  const aktif = sekmeler.find((s) => s.id === aktifSekme) ?? sekmeler[0]!;

  function sekmeAd(s: Sekme): string {
    if (s.kind === "chat") {
      const th = threads.find((x) => x.id === threadId);
      return th?.title || t("tab.chat");
    }
    if (s.kind === "settings") return t("tab.settings");
    return s.url ? s.url.replace(/^https?:\/\//, "").slice(0, 30) : t("tab.browser");
  }

  const durum = acik ? t("status.connected") : t("status.offline");

  return (
    <div className={`uygulama ${ray ? "" : "raysiz"} ${logAcik ? "loglu" : ""}`}>
      <header className="ust">
        <div className="marka">
          <span className="marka-ikon">
            <Logo size={20} />
          </span>
          <span className="marka-ad">sakai</span>
        </div>

        <button type="button" className="komut" onClick={() => setPaletAcik(true)}>
          <span>{t("nav.command")}</span>
          <kbd className="kbd">Ctrl K</kbd>
        </button>
      </header>

      <div className="govde">
        <aside className={`kenar ${ray ? "" : "ince"}`}>
          {ray ? (
            <>
              <div className="kenar-ust">
                <span>{t("session.list")}</span>
                <span className="kenar-dugme">
                  <IconBtn title={t("session.new")} onClick={yeniSohbet}>
                    <Plus />
                  </IconBtn>
                  <IconBtn title={t("nav.collapse")} onClick={rayDegistir}>
                    <PanelIcon />
                  </IconBtn>
                </span>
              </div>
              <div className="kenar-liste">
                {threads.length === 0 && <div className="kenar-bos">{t("session.empty")}</div>}
                {threads.map((o) => (
                  <div
                    key={o.id}
                    className={`oturum ${o.id === threadId ? "aktif" : ""}`}
                    onClick={() => oturumAc(o.id)}
                    title={o.title || t("session.untitled")}
                  >
                    <span className="oturum-ad">{o.title || t("session.untitled")}</span>
                    <span className="oturum-sayi">{o.count}</span>
                    <button
                      type="button"
                      className="oturum-sil"
                      title={t("session.delete")}
                      onClick={(e) => {
                        e.stopPropagation();
                        oturumSil(o.id);
                      }}
                    >
                      <Trash />
                    </button>
                  </div>
                ))}
              </div>
              <div className="kenar-alt">
                <span className="mono">{sayilar.tools ?? 0} {t("pool.tools")}</span>
                <span className="mono">{sayilar.agents ?? 0} {t("pool.agents")}</span>
                <span className="mono">{sayilar.workflows ?? 0} {t("pool.flows")}</span>
                <span className="mono">{sayilar.swarms ?? 0} {t("pool.swarms")}</span>
              </div>
            </>
          ) : (
            <div className="ince-ic">
              <IconBtn title={t("nav.expand")} onClick={rayDegistir}>
                <PanelIcon />
              </IconBtn>
              <IconBtn title={t("session.new")} onClick={yeniSohbet}>
                <Plus />
              </IconBtn>
            </div>
          )}
        </aside>

        <div className="ana">
          <div className="sekmeler">
            {sekmeler.map((s) => (
              <div
                key={s.id}
                className={`sekme ${s.id === aktifSekme ? "aktif" : ""}`}
                onClick={() => setAktifSekme(s.id)}
              >
                <span className="sekme-ad">{sekmeAd(s)}</span>
                {s.kind !== "chat" && (
                  <button
                    type="button"
                    className="sekme-kapat"
                    onClick={(e) => {
                      e.stopPropagation();
                      sekmeKapat(s.id);
                    }}
                  >
                    <Close size={11} />
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              className="sekme-ekle"
              title={t("tab.newBrowser")}
              onClick={() => sekmeAc("browser")}
            >
              <Plus size={13} />
            </button>
          </div>

          <div className="sekme-govde">
            {aktif?.kind === "chat" ? (
          <main className={`sohbet ${ev ? "ev" : ""}`}>
          {ev && (
            <div className="ev-bas">
              <div className="ev-selam">{selam}</div>
              <p className="ev-not">{t("home.hint")}</p>
            </div>
          )}

          {!ev && (
          <div className="mesajlar" ref={sonRef}>
            {mesajlar.length === 0 ? (
              <div className="bos">
                <div className="bos-ikon">
                  <Logo size={34} />
                </div>
                <div className="bos-ad">sakai</div>
                <div className="bos-yazi">{t("empty.hint")}</div>
                <div className="bos-kisa">{t("empty.shortcut")}</div>
              </div>
            ) : (
              mesajlar.map((m, i) => {
                const yazi = goster(m);
                const bekliyor = !yazi && mesgul && i === mesajlar.length - 1;
                return (
                  <div key={i} className={`mesaj ${m.role === "user" ? "ben" : "model"}`}>
                    <div className="mesaj-kim">
                      {m.role === "user" ? t("msg.you") : t("msg.model")}
                      {m.role === "assistant" && m.meta?.model && (
                        <span className="mesaj-model"> · {kisa(m.meta.model)}</span>
                      )}
                    </div>
                    <div className="mesaj-govde">
                      {bekliyor ? (
                        <span className="bekle">
                          <span className="nokta-nabiz" />
                          {t("status.thinking")} {gecen}s
                        </span>
                      ) : (
                        yazi
                      )}
                    </div>
                    {m.role === "assistant" && m.meta && !bekliyor && (
                      <button
                        type="button"
                        className="why-btn"
                        onClick={() => {
                          setWhy(i);
                          setLogAcik(true);
                        }}
                      >
                        {t("why.button")}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
          )}

          {composer(ev)}

          {ev && (
            <div className="ev-oneriler">
              {["home.s1", "home.s2", "home.s3"].map((k) => (
                <button key={k} type="button" className="oneri" onClick={() => setGirdi(t(k))}>
                  {t(k)}
                </button>
              ))}
            </div>
          )}
        </main>
            ) : aktif?.kind === "settings" ? (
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
                onModels={() => setModellerAcik(true)}
                onConnections={() => setBaglantiAcik(true)}
                onPersona={() => setPersonaAcik(true)}
                version={SURUM}
                t={t}
              />
            ) : aktif ? (
              <BrowserView
                url={aktif.url ?? ""}
                onUrl={(u) =>
                  setSekmeler((l) =>
                    l.map((s) => (s.id === aktif.id ? { ...s, url: u } : s)),
                  )
                }
                t={t}
              />
            ) : null}
          </div>
        </div>

        {logAcik && (
          <aside className="gunluk">
            {why !== null && mesajlar[why] ? (
              <WhyPanel
                mesajlar={mesajlar}
                index={why}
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
      </div>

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
            <Spark size={12} />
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
          <span>
            {mesajlar.length} {t("status.messages")}
          </span>
          <span className="ayrac">·</span>
          <span>{dil.toUpperCase()}</span>
          <span className="ayrac">·</span>
          <span className="mono">{SURUM}</span>
          <IconBtn
            title={t("nav.settings")}
            onClick={() => sekmeAc("settings")}
            active={aktifSekme === "settings"}
          >
            <SettingsIcon />
          </IconBtn>
          <IconBtn title={t("nav.log")} onClick={() => setLogAcik((v) => !v)} active={logAcik}>
            <LogIcon />
          </IconBtn>
        </div>
      </footer>

      <Sheet
        open={modellerAcik}
        onClose={() => setModellerAcik(false)}
        title={t("models.title")}
        subtitle={t("models.hint")}
        wide
        closeLabel={t("action.close")}
      >
        <ModelsPanel
          models={modeller}
          off={kapali}
          onOff={kapat}
          perModel={perModel}
          onEffort={modelButce}
          tiers={tipler}
          t={t}
        />
      </Sheet>

      <ConnectionsSheet
        open={baglantiAcik}
        onClose={() => setBaglantiAcik(false)}
        gateway={gateway}
        onChanged={() => setYenile((n) => n + 1)}
        t={t}
      />

      <PersonaSheet
        open={personaAcik}
        onClose={() => setPersonaAcik(false)}
        profiller={profiller}
        aktifId={profilId}
        onSec={(id) => {
          setProfilId(id);
          localStorage.setItem("sakai_profil", id);
        }}
        onChange={(l) => {
          setProfiller(l);
        }}
        onKaydet={profilKaydet}
        onSil={profilSilServer}
        t={t}
      />

      <Palette
        open={paletAcik}
        onClose={() => setPaletAcik(false)}
        commands={komutlar}
        t={t}
      />
    </div>
  );
}

const kok = document.getElementById("kok");
if (kok) createRoot(kok).render(<App />);
