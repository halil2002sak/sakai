// app.tsx - sakai arayuzu (React)
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  VARSAYILAN,
  akis,
  havuz,
  saglik,
  urlAyarla,
  type Blok,
  type Mesaj,
  type ModelSatir,
} from "./api";

type Level = "low" | "medium" | "high";

const GRUPLAR: { id: Level; ad: string }[] = [
  { id: "low", ad: "low" },
  { id: "medium", ad: "medium" },
  { id: "high", ad: "high" },
];

const SIKLET = [
  { deger: "low" as Level, etiket: "low", ipucu: "hafif siklet: ucuz ve hizli modeller" },
  { deger: "medium" as Level, etiket: "medium", ipucu: "orta siklet: gunluk isin ustu" },
  { deger: "high" as Level, etiket: "high", ipucu: "agir siklet: en guclu ve pahali" },
];

const MUHAKEME = [
  { deger: "low" as Level, etiket: "3k", ipucu: "native muhakeme butcesi: 3000 token" },
  { deger: "medium" as Level, etiket: "5k", ipucu: "native muhakeme butcesi: 5000 token" },
  { deger: "high" as Level, etiket: "8k", ipucu: "native muhakeme butcesi: 8000 token" },
];

const TUR = [
  { deger: "low" as Level, etiket: "2", ipucu: "2 tur yapay muhakeme" },
  { deger: "medium" as Level, etiket: "4", ipucu: "4 tur yapay muhakeme" },
  { deger: "high" as Level, etiket: "6", ipucu: "6 tur yapay muhakeme" },
];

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
  return m.content.filter((b) => b.type === "text").map((b) => (b.type === "text" ? b.text : "")).join("");
}

function kisa(ref: string): string {
  return ref.replace(/^[^/]+\//, "");
}

type Oturum = { id: string; ad: string; mesajlar: Mesaj[]; guncelleme: number };

function adOf(mesajlar: Mesaj[]): string {
  for (const m of mesajlar) {
    if (m.role !== "user") continue;
    const t = metinOf(m).trim();
    if (t) return t.length > 34 ? `${t.slice(0, 34)}…` : t;
  }
  return "";
}

function Kayar(props: {
  ad: string;
  deger: Level;
  secenekler: { deger: Level; etiket: string; ipucu: string }[];
  set: (v: Level) => void;
}) {
  const i = Math.max(0, props.secenekler.findIndex((s) => s.deger === props.deger));
  return (
    <div className="kayar-grup">
      <span className="kayar-ad">{props.ad}</span>
      <div className="kayar" title={props.secenekler[i]?.ipucu}>
        <span className="kayar-isik" style={{ transform: `translateX(${i * 100}%)` }} />
        {props.secenekler.map((s) => (
          <button
            key={s.deger}
            type="button"
            className={props.deger === s.deger ? "on" : ""}
            onClick={() => props.set(s.deger)}
            title={s.ipucu}
          >
            {s.etiket}
          </button>
        ))}
      </div>
    </div>
  );
}

export function App() {
  const [gateway, setGateway] = useState(() => localStorage.getItem("sakai_url") || VARSAYILAN);
  const [acik, setAcik] = useState(false);
  const [modeller, setModeller] = useState<ModelSatir[]>([]);
  const [sayilar, setSayilar] = useState<Record<string, number>>({});
  const [mesajlar, setMesajlar] = useState<Mesaj[]>(() => oku<Mesaj[]>("sakai_history", []));
  const [oturumlar, setOturumlar] = useState<Oturum[]>(() =>
    oku<Oturum[]>("sakai_oturumlar", []),
  );
  const [olaylar, setOlaylar] = useState<string[]>([]);
  const [bilgi, setBilgi] = useState("");
  const [secilenModel, setSecilenModel] = useState("");
  const [mesgul, setMesgul] = useState(false);
  const [girdi, setGirdi] = useState("");
  const [ekler, setEkler] = useState<Blok[]>([]);
  const [gecen, setGecen] = useState(0);
  const [ayarAcik, setAyarAcik] = useState(false);
  const [adres, setAdres] = useState(gateway);

  const [tier, setTier] = useState<Level>(() => oku<Level>("sakai_tier", "medium"));
  const [effort, setEffort] = useState<Level>(() => oku<Level>("sakai_effort", "low"));
  const [rounds, setRounds] = useState<Level>(() => oku<Level>("sakai_rounds", "low"));
  const [medya, setMedya] = useState<boolean>(() => oku<boolean>("sakai_medya", true));
  const [boltSec, setBoltSec] = useState<boolean>(() => oku<boolean>("sakai_bolts", true));
  const [kapali, setKapali] = useState<Record<string, boolean>>(() =>
    oku<Record<string, boolean>>("sakai_kapali", {}),
  );

  const [oturum, setOturum] = useState(() => {
    const v = localStorage.getItem("sakai_session");
    if (v) return v;
    const y = crypto.randomUUID();
    localStorage.setItem("sakai_session", y);
    return y;
  });

  const sonRef = useRef<HTMLDivElement | null>(null);
  const dosyaRef = useRef<HTMLInputElement | null>(null);

  function olay(yazi: string) {
    setOlaylar((o) => [`${saat()} ${yazi}`, ...o].slice(0, 120));
  }

  useEffect(() => {
    let iptal = false;

    async function dene() {
      const ok = await saglik(gateway);
      if (!iptal) setAcik(ok);
    }

    dene();
    const t = setInterval(dene, 5000);
    return () => {
      iptal = true;
      clearInterval(t);
    };
  }, [gateway]);

  useEffect(() => {
    let iptal = false;

    async function yukle() {
      try {
        const m = await havuz.modeller(gateway);
        if (iptal) return;
        setModeller(m.items ?? []);

        const s: Record<string, number> = {};
        for (const tur of ["tools", "tasks", "workflows", "agents", "swarms"]) {
          s[tur] = (await havuz.sayi(gateway, tur)).count ?? 0;
        }
        if (!iptal) setSayilar(s);
        olay(`havuz: ${m.count ?? 0} model`);
      } catch (e) {
        if (!iptal) olay(`havuz hatasi: ${(e as Error).message}`);
      }
    }

    yukle();
    return () => {
      iptal = true;
    };
  }, [gateway]);

  useEffect(() => {
    yaz("sakai_history", mesajlar.slice(-60));
    const d = sonRef.current;
    if (d) d.scrollTop = d.scrollHeight;
  }, [mesajlar]);

  // sohbet listesi: her degisiklikte gecerli oturumu kaydet
  useEffect(() => {
    if (!mesajlar.length) return;
    const ad = adOf(mesajlar) || "yeni sohbet";
    setOturumlar((liste) => {
      const yeni: Oturum[] = [
        { id: oturum, ad, mesajlar: mesajlar.slice(-60), guncelleme: Date.now() },
        ...liste.filter((o) => o.id !== oturum),
      ].slice(0, 30);
      yaz("sakai_oturumlar", yeni);
      return yeni;
    });
  }, [mesajlar, oturum]);

  useEffect(() => {
    if (!mesgul) {
      setGecen(0);
      return;
    }
    const t = setInterval(() => setGecen((g) => g + 1), 1000);
    return () => clearInterval(t);
  }, [mesgul]);

  function gorselSec() {
    dosyaRef.current?.click();
  }

  function dosyaAl(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 8_000_000) {
      olay("hata: gorsel 8 MB'dan buyuk");
      return;
    }
    const okuyucu = new FileReader();
    okuyucu.onload = () => {
      setEkler((a) => [...a, { type: "image", url: String(okuyucu.result) }]);
      olay(`gorsel eklendi: ${Math.round(f.size / 1024)} KB`);
    };
    okuyucu.readAsDataURL(f);
  }

  function baglantiEkle(kind: "video" | "audio") {
    const v = window.prompt(
      kind === "video" ? "Video baglantisi (mp4)" : "Ses baglantisi (mp3 / wav)",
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
      .map((b) => (b.type === "image" ? "[görsel]" : b.type === "video" ? "[video]" : "[ses]"))
      .join(" ");
    const metin = metinOf(m);
    return [etiket, metin].filter(Boolean).join("\n");
  }

  function kapat(ref: string, kapansin: boolean) {
    setKapali((k) => {
      const y = { ...k, [ref]: kapansin };
      yaz("sakai_kapali", y);
      return y;
    });
  }

  function sec(anahtar: string, set: (v: Level) => void) {
    return (v: Level) => {
      set(v);
      yaz(anahtar, v);
    };
  }

  async function gonder() {
    const metin = girdi.trim();
    if ((!metin && !ekler.length) || mesgul) return;

    const acikModeller = modeller.filter((m) => !kapali[m.ref]);
    if (modeller.length && !acikModeller.length) {
      olay("hata: butun modeller kapali");
      return;
    }

    setMesgul(true);
    setGirdi("");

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
        session: oturum,
        stream: true,
        reasoning: {
          tier,
          effort,
          rounds,
          modality: medya,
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
              `secilen: ${ad}`,
              `siklet: ${tier} | muhakeme: ${effort} | tur: ${rounds}`,
              `medya: ${medya ? "yardimci" : "kapali"} | secim: ${boltSec ? "bolt" : "otomatik"}`,
              `oturum: ${oturum.slice(0, 8)}`,
            ].join("\n"),
          );
          olay(`basladi: ${ad}`);
        } else if (ev.type === "text") {
          toplam += ev.text;
          setMesajlar((g) => {
            const k = [...g];
            k[k.length - 1] = { role: "assistant", content: [{ type: "text", text: toplam }] };
            return k;
          });
        } else if (ev.type === "tool") {
          olay(`arac ${ev.phase}: ${ev.name ?? ev.index}`);
        } else if (ev.type === "done") {
          olay(`bitti: ${ev.finish} | ${ev.usage.input}->${ev.usage.output}`);
        } else if (ev.type === "error") {
          throw new Error(ev.error.message);
        }
      }

      if (!toplam) {
        setMesajlar((g) => {
          const k = [...g];
          k[k.length - 1] = { role: "assistant", content: [{ type: "text", text: "(bos cevap)" }] };
          return k;
        });
      }
    } catch (e) {
      const m = `hata: ${(e as Error).message}`;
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
    const y = crypto.randomUUID();
    localStorage.setItem("sakai_session", y);
    setOturum(y);
    setMesajlar([]);
    setGirdi("");
    setEkler([]);
    olay("yeni sohbet");
  }

  function oturumAc(id: string) {
    const o = oturumlar.find((x) => x.id === id);
    if (!o) return;
    localStorage.setItem("sakai_session", id);
    setOturum(id);
    setMesajlar(o.mesajlar);
    setGirdi("");
    setEkler([]);
    olay(`oturum yuklendi: ${o.ad}`);
  }

  function oturumSil(id: string) {
    const kalan = oturumlar.filter((o) => o.id !== id);
    yaz("sakai_oturumlar", kalan);
    setOturumlar(kalan);
    if (id === oturum) {
      if (kalan.length) {
        const y = kalan[0]!;
        localStorage.setItem("sakai_session", y.id);
        setOturum(y.id);
        setMesajlar(y.mesajlar);
        setGirdi("");
        setEkler([]);
      } else {
        yeniSohbet();
      }
    }
    olay("oturum silindi");
  }

  function kaydetAdres() {
    const v = urlAyarla(adres);
    localStorage.setItem("sakai_url", v);
    setGateway(v);
    setAyarAcik(false);
  }

  const mod = modeller.filter((m) => m.caps?.some((c) => c === "image" || c === "audio" || c === "video"));

  return (
    <>
      <header>
        <div className="marka">
          <span className="logo">sakai</span>
          <span className={`durum ${acik ? "acik" : "kapali"}`}>{acik ? "acik" : "kapali"}</span>
        </div>

        <div className="orta">
          <Kayar ad="siklet" deger={tier} secenekler={SIKLET} set={sec("sakai_tier", setTier)} />
          <Kayar ad="muhakeme" deger={effort} secenekler={MUHAKEME} set={sec("sakai_effort", setEffort)} />
          <Kayar ad="tur" deger={rounds} secenekler={TUR} set={sec("sakai_rounds", setRounds)} />
        </div>

        <div className="sag">
          {secilenModel && (
            <span className="secik" title="son secilen model">
              {secilenModel}
            </span>
          )}
          <button className="ikincil" onClick={() => { setAdres(gateway); setAyarAcik(true); }}>
            ayar
          </button>
        </div>
      </header>

      <main>
        <nav className="yan-sol">
          <section>
            <div className="baslik">
              oturumlar
              <button className="mini" onClick={yeniSohbet}>
                + yeni
              </button>
            </div>
            <div className="liste kisa">
              {oturumlar.length === 0 && <div className="satir kapali">henuz yok</div>}
              {oturumlar.map((o) => (
                <div
                  key={o.id}
                  className={`satir ${o.id === oturum ? "secili" : ""}`}
                  onClick={() => oturumAc(o.id)}
                  title={`${o.ad}\n${o.mesajlar.length} mesaj`}
                >
                  <span className="ad">{o.ad}</span>
                  <span className="rozet">{o.mesajlar.length}</span>
                  <button
                    className="mini"
                    title="sil"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Silinsin mi: ${o.ad}`)) oturumSil(o.id);
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </section>

          {GRUPLAR.map((g) => {
            const liste = modeller.filter((m) => m.tier === g.id);
            const acikSayi = liste.filter((m) => !kapali[m.ref]).length;
            return (
              <section key={g.id}>
                <div className="baslik">
                  {g.ad}
                  <span className="rozet">
                    {acikSayi}/{liste.length}
                  </span>
                </div>
                <div className="liste">
                  {liste.map((m) => (
                    <label
                      key={m.ref}
                      className={`satir ${kapali[m.ref] ? "kapali" : ""}`}
                      title={`${m.ref}\n${(m.caps ?? []).join(", ")}`}
                    >
                      <input
                        type="checkbox"
                        checked={!kapali[m.ref]}
                        onChange={(e) => kapat(m.ref, !e.target.checked)}
                      />
                      <span className="ad">{kisa(m.ref)}</span>
                      <span className="etiket">{(m.tags ?? []).slice(0, 2).join(" ")}</span>
                    </label>
                  ))}
                </div>
              </section>
            );
          })}

          <section>
            <div className="baslik">
              modalite <span className="rozet">{medya ? "acik" : "kapali"}</span>
            </div>
            <div className="liste kisa">
              {mod.length === 0 && <div className="satir kapali">yardimci yok</div>}
              {mod.map((m) => (
                <div key={m.ref} className="satir" title={m.ref}>
                  <span className="ad">{kisa(m.ref)}</span>
                  <span className="etiket">{(m.caps ?? []).filter((c) => c !== "text" && c !== "tools" && c !== "stream").join(" ")}</span>
                </div>
              ))}
            </div>
            <div className="not">asil model medyayi gormez. yardimci model yaziya cevirir.</div>
          </section>

          <section>
            <div className="baslik">diger</div>
            <div className="liste kisa">
              <div className="satir">arac: {sayilar.tools ?? 0}</div>
              <div className="satir">gorev: {sayilar.tasks ?? 0}</div>
              <div className="satir">ajan: {sayilar.agents ?? 0}</div>
              <div className="satir">akis: {sayilar.workflows ?? 0}</div>
              <div className="satir">suru: {sayilar.swarms ?? 0}</div>
            </div>
          </section>
        </nav>

        <section className="sohbet">
          <div className="mesajlar" ref={sonRef}>
            {mesajlar.length === 0 ? (
              <div className="bos">
                <div className="buyuk">sakai</div>
                bir şey yaz, modeli o seçsin
              </div>
            ) : (
              mesajlar.map((m, i) => {
                const yazi = goster(m);
                const bekliyor = !yazi && mesgul && i === mesajlar.length - 1;
                return (
                  <div
                    key={i}
                    className={`msg ${m.role === "user" ? "kullanici" : "asistan"}${bekliyor ? " bekliyor" : ""}`}
                  >
                    <span className="kim">{m.role === "user" ? "sen" : "sakai"}</span>
                    {bekliyor ? `düşünüyor… ${gecen}s · ${tier} / ${effort} / ${rounds}` : yazi}
                  </div>
                );
              })
            )}
          </div>

          <form
            className="yaz"
            onSubmit={(e) => {
              e.preventDefault();
              gonder();
            }}
          >
            <div className="ekler">
              <input ref={dosyaRef} type="file" accept="image/*" hidden onChange={dosyaAl} />
              {ekler.map((e, i) => (
                <span key={`${e.type}-${i}`} className="ek">
                  {e.type === "image" ? "görsel" : e.type}
                  <button type="button" className="mini" onClick={() => ekSil(i)} title="kaldir">
                    ×
                  </button>
                </span>
              ))}
              <button type="button" className="mini" onClick={gorselSec}>
                + görsel
              </button>
              <button type="button" className="mini" onClick={() => baglantiEkle("video")}>
                + video
              </button>
              <button type="button" className="mini" onClick={() => baglantiEkle("audio")}>
                + ses
              </button>
              {!medya && <span className="uyari">medya yardımcısı kapalı</span>}
            </div>
            <textarea
              rows={3}
              value={girdi}
              placeholder="Mesaj yaz... (Enter gonder, Shift+Enter alt satir)"
              onChange={(e) => setGirdi(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  gonder();
                }
              }}
            />
            <button type="submit" disabled={mesgul}>
              {mesgul ? "..." : "gonder"}
            </button>
          </form>
        </section>

        <aside className="yan-sag">
          <div className="baslik">
            olaylar
            <button className="mini" onClick={() => setOlaylar([])}>
              temizle
            </button>
          </div>
          <div className="olaylar">
            {olaylar.map((o, i) => (
              <div key={i} className="olay">
                {o}
              </div>
            ))}
          </div>

          <div className="baslik">bilgi</div>
          <div className="bilgi">{bilgi}</div>
        </aside>
      </main>

      {ayarAcik && (
        <div className="perde" onClick={() => setAyarAcik(false)}>
          <div className="ayar-kutu" onClick={(e) => e.stopPropagation()}>
            <h3>ayarlar</h3>

            <label htmlFor="adres">gateway adresi</label>
            <input
              id="adres"
              value={adres}
              spellCheck={false}
              onChange={(e) => setAdres(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") kaydetAdres();
              }}
            />

            <label className="onay">
              <input
                type="checkbox"
                checked={medya}
                onChange={(e) => {
                  setMedya(e.target.checked);
                  yaz("sakai_medya", e.target.checked);
                }}
              />
              medya yardimcilari (gorme / duyma)
            </label>

            <label className="onay">
              <input
                type="checkbox"
                checked={boltSec}
                onChange={(e) => {
                  setBoltSec(e.target.checked);
                  yaz("sakai_bolts", e.target.checked);
                }}
              />
              modeli bolt + decider secsin (yavas, daha akilli)
            </label>

            <div className="ayar-alt">
              <button className="ikincil" onClick={() => setAyarAcik(false)}>
                iptal
              </button>
              <button onClick={kaydetAdres}>kaydet</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const kok = document.getElementById("kok");
if (kok) createRoot(kok).render(<App />);
