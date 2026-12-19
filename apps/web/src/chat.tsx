// chat.tsx - tek sohbet paneli. her sekme kendi kopyasini tasir.
// Performans: akis parcalari rAF ile tamponlanir; eski mesajlar memoized (MesajSatir) → akista yeniden cizilmez.
// Akis sirasinda duz metin + imlec (markdown parse yok); bitince bir kez Markdown olarak cizilir.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { akis, threadApi, type Blok, type CevapMeta, type Level, type Mesaj, type Secim, type ThreadSatir, type Tier } from "./api";
import {
  AudioIcon,
  Close,
  Globe,
  ImageIcon,
  Plus,
  Send,
  VideoIcon,
} from "./icons";
import { IconBtn } from "./ui";
import { Markdown } from "./markdown";

export type ChatAyar = {
  tier: Tier;
  effort: Secim;
  rounds: Secim;
  medya: boolean;
  bolt: boolean;
  perModel: Record<string, Level>;
  enabled?: string[];
  instructions: string;
  isim: string;
};

export function metinOf(m: Mesaj): string {
  return m.content
    .filter((b) => b.type === "text")
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("");
}

function kisa(ref: string): string {
  return ref.replace(/^[^/]+\//, "");
}

type Akis = { metin: string; arac: string; bas: number; model: string };

/** tek mesaj satırı — memoized: akış sırasında eski mesajlar (ve markdown'ları) yeniden çizilmez */
const MesajSatir = memo(function MesajSatir(props: {
  m: Mesaj;
  index: number;
  t: (k: string) => string;
  sonMu: boolean;
  mesgul: boolean;
  onRetry: (i: number) => void;
  onWhy: (i: number) => void;
}) {
  const { m, index, t } = props;
  const yazi = useMemo(() => metinOf(m), [m]);
  const medya = useMemo(() => m.content.filter((b) => b.type !== "text"), [m]);
  const [kopyalandi, setKopyalandi] = useState(false);
  const kopyala = () => {
    void navigator.clipboard.writeText(yazi).then(() => {
      setKopyalandi(true);
      window.setTimeout(() => setKopyalandi(false), 1200);
    });
  };
  const bekliyor = !yazi && !medya.length;

  return (
    <div className={`mesaj ${m.role === "user" ? "ben" : "model"}`}>
      {m.role === "assistant" && (m.meta?.model || m.meta?.ms != null) && (
        <div className="mesaj-ust">
          {m.meta?.model && <span className="mesaj-model">{kisa(m.meta.model)}</span>}
          {m.meta?.ms != null && <span className="mesaj-sure">{(m.meta.ms / 1000).toFixed(1)} sn</span>}
        </div>
      )}
      <div className="mesaj-govde">
        {medya.length > 0 && (
          <div className="mesaj-medya">
            {medya.map((b, i) => {
              if (b.type === "image") return <img key={i} src={b.url} alt={t("attach.image")} className="mesaj-resim" />;
              if (b.type === "video") return <video key={i} src={b.url} controls className="mesaj-video" />;
              if (b.type === "audio") return <audio key={i} src={b.url} controls className="mesaj-ses" />;
              return null;
            })}
          </div>
        )}
        {yazi ? <Markdown text={yazi} t={t} /> : null}
        {bekliyor && <span className="mesaj-bos">{t("msg.empty")}</span>}
      </div>
      {m.role === "assistant" && (
        <div className="mesaj-eylem">
          {yazi && (
            <button type="button" onClick={kopyala}>{kopyalandi ? t("md.copied") : t("msg.copy")}</button>
          )}
          {props.sonMu && !props.mesgul && (
            <button type="button" onClick={() => props.onRetry(index)}>{t("msg.retry")}</button>
          )}
          {m.meta && (
            <button type="button" className="why-btn" onClick={() => props.onWhy(index)}>{t("why.button")}</button>
          )}
        </div>
      )}
    </div>
  );
});

export function ChatPane(props: {
  gateway: string;
  threadId: string;
  taslak?: string;
  ayar: ChatAyar;
  t: (k: string) => string;
  gezinti: { url: string; ad: string }[];
  onOpenSite: (url: string) => void;
  threads?: ThreadSatir[];
  onOpenThread?: (id: string) => void;
  onQuick?: (k: "browser" | "terminal" | "files") => void;
  onThread: (id: string) => void;
  onThreads: () => void;
  onPick: (ref: string) => void;
  onEvent: (line: string) => void;
  onInfo: (text: string) => void;
  onWhy: (mesajlar: Mesaj[], index: number) => void;
  onOpenLog: () => void;
}) {
  const { gateway, t, threadId } = props;

  const [mesajlar, setMesajlar] = useState<Mesaj[]>([]);
  const [akisDurum, setAkisDurum] = useState<Akis | null>(null);
  const [girdi, setGirdi] = useState(props.taslak ?? "");
  const [ekler, setEkler] = useState<Blok[]>([]);
  const [ekleAcik, setEkleAcik] = useState(false);
  const [gecen, setGecen] = useState(0);
  const [mesgul, setMesgul] = useState(false);
  const [asagida, setAsagida] = useState(true);

  const sonRef = useRef<HTMLDivElement | null>(null);
  const dosyaRef = useRef<HTMLInputElement | null>(null);
  const girdiRef = useRef<HTMLTextAreaElement | null>(null);
  const atlaRef = useRef<string | null>(null);

  // akış tamponu (state'i her token'da değil, kare başına bir kez güncelle)
  const akisRef = useRef<{ metin: string; arac: string; bas: number; model: string; meta?: CevapMeta } | null>(null);
  const rafRef = useRef(0);
  const yapistiRef = useRef(true);
  const mesajlarRef = useRef(mesajlar);
  const mesgulRef = useRef(mesgul);
  const propsRef = useRef(props);
  const calistirRef = useRef<(gecmis: Mesaj[], kullanici: Mesaj, regen?: boolean) => Promise<void>>(async () => {});
  mesajlarRef.current = mesajlar;
  mesgulRef.current = mesgul;
  propsRef.current = props;

  const akisYay = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const a = akisRef.current;
      if (!a) return;
      setAkisDurum({ metin: a.metin, arac: a.arac, bas: a.bas, model: a.model });
    });
  }, []);
  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  // --- thread yükleme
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
    setMesajlar([]);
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
        propsRef.current.onEvent(`thread load: ${(e as Error).message}`);
      });
    return () => {
      iptal = true;
    };
  }, [threadId, gateway]);

  // --- otomatik kaydırma: yalnız kullanıcı alttaysa (ya da yeni mesaj gönderince)
  useEffect(() => {
    const d = sonRef.current;
    if (!d) return;
    if (yapistiRef.current) d.scrollTop = d.scrollHeight;
  }, [mesajlar, akisDurum]);

  useEffect(() => {
    if (!mesgul) {
      setGecen(0);
      return;
    }
    const z = setInterval(() => setGecen((g) => g + 1), 1000);
    return () => clearInterval(z);
  }, [mesgul]);

  // --- textarea otomatik büyüme
  useEffect(() => {
    const el = girdiRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [girdi]);

  const kaydirma = () => {
    const d = sonRef.current;
    if (!d) return;
    const yakin = d.scrollHeight - d.scrollTop - d.clientHeight < 80;
    yapistiRef.current = yakin;
    setAsagida((o) => (o === yakin ? o : yakin));
  };
  const enAlta = () => {
    const d = sonRef.current;
    if (d) d.scrollTop = d.scrollHeight;
    yapistiRef.current = true;
    setAsagida(true);
  };

  function dosyaAl(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 8_000_000) {
      propsRef.current.onEvent("error: image over 8 MB");
      return;
    }
    const okuyucu = new FileReader();
    okuyucu.onload = () => {
      setEkler((a) => [...a, { type: "image", url: String(okuyucu.result) }]);
      propsRef.current.onEvent(`image attached: ${Math.round(f.size / 1024)} KB`);
    };
    okuyucu.readAsDataURL(f);
  }

  function baglantiEkle(kind: "video" | "audio") {
    const v = window.prompt(kind === "video" ? "Video URL (mp4)" : "Audio URL (mp3 / wav)");
    if (!v?.trim()) return;
    setEkler((a) => [...a, { type: kind, url: v.trim() }]);
  }

  const etkin = (v: Secim): Level =>
    v === "auto" ? (props.ayar.tier === "auto" ? "medium" : props.ayar.tier) : v;

  async function calistir(gecmis: Mesaj[], kullanici: Mesaj, regen = false) {
    let tid = threadId;
    if (!tid) {
      const yeni = await threadApi.olustur(gateway).catch((e: Error) => {
        propsRef.current.onEvent(`thread error: ${e.message}`);
        return null;
      });
      if (!yeni) return;
      tid = yeni.id;
      atlaRef.current = yeni.id;
      propsRef.current.onThread(yeni.id);
    }

    setMesgul(true);
    yapistiRef.current = true;
    setAsagida(true);
    setMesajlar([...gecmis, kullanici]);
    akisRef.current = { metin: "", arac: "", bas: Date.now(), model: "" };
    setAkisDurum({ metin: "", arac: "", bas: akisRef.current.bas, model: "" });

    try {
      for await (const ev of akis(gateway, {
        version: "v1",
        target: "auto",
        session: tid,
        threadId: tid,
        stream: true,
        instructions: propsRef.current.ayar.instructions,
        reasoning: {
          tier: propsRef.current.ayar.tier,
          effort: etkin(propsRef.current.ayar.effort),
          // "auto" = ek muhakeme turu yok (hızlı); dolu deger = 2/4/6 tur
          ...(propsRef.current.ayar.rounds !== "auto" ? { rounds: propsRef.current.ayar.rounds } : {}),
          modality: propsRef.current.ayar.medya,
          ...(Object.keys(propsRef.current.ayar.perModel).length ? { perModel: propsRef.current.ayar.perModel } : {}),
          ...(propsRef.current.ayar.enabled?.length ? { enabled: propsRef.current.ayar.enabled } : {}),
          ...(propsRef.current.ayar.bolt ? { judge: true } : {}),
        },
        messages: [...gecmis, kullanici],
        ...(regen ? { regen: true } : {}),
      })) {
        const a = akisRef.current;
        if (!a) break;
        if (ev.type === "start") {
          const ad = `${ev.provider}/${ev.native}`;
          a.model = ad;
          akisYay();
          propsRef.current.onPick(ad);
          propsRef.current.onInfo(
            [
              `gateway: ${gateway}`,
              `model: ${ad}`,
              `intelligence: ${propsRef.current.ayar.tier} | reasoning: ${propsRef.current.ayar.effort} | passes: ${propsRef.current.ayar.rounds}`,
              `modality: ${propsRef.current.ayar.medya ? "on" : "off"} | pick: ${propsRef.current.ayar.bolt ? "judge" : "auto"}`,
              `session: ${tid.slice(0, 8)}`,
            ].join("\n"),
          );
          propsRef.current.onEvent(`started: ${ad}`);
        } else if (ev.type === "text") {
          a.metin += ev.text;
          akisYay();
        } else if (ev.type === "tool") {
          if (ev.phase === "start") {
            a.arac = ev.name ?? `araç ${ev.index}`;
            akisYay();
          }
          propsRef.current.onEvent(`tool ${ev.phase}: ${ev.name ?? ev.index}`);
        } else if (ev.type === "done") {
          if (ev.meta) a.meta = ev.meta;
          propsRef.current.onEvent(`done: ${ev.finish} | ${ev.usage.input}->${ev.usage.output}`);
          propsRef.current.onThreads();
        } else if (ev.type === "error") {
          throw new Error(ev.error.message);
        }
      }

      const a = akisRef.current;
      const metin = a?.metin ?? "";
      const sonMetin = metin.trim() ? metin : t("msg.empty");
      const meta = a?.meta;
      setMesajlar((g) => [
        ...g,
        { role: "assistant", content: [{ type: "text", text: sonMetin }], ...(meta ? { meta } : {}) },
      ]);
    } catch (e) {
      const m = `${t("msg.error")}: ${(e as Error).message}`;
      setMesajlar((g) => [...g, { role: "assistant", content: [{ type: "text", text: m }] }]);
      propsRef.current.onEvent(m);
    } finally {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
      akisRef.current = null;
      setAkisDurum(null);
      setMesgul(false);
    }
  }
  calistirRef.current = calistir;

  async function gonder() {
    const metin = girdi.trim();
    if ((!metin && !ekler.length) || mesgul) return;
    const kullanici: Mesaj = {
      role: "user",
      content: [...ekler, ...(metin ? [{ type: "text" as const, text: metin }] : [])],
    };
    const gecmis = mesajlar;
    setGirdi("");
    setEkleAcik(false);
    setEkler([]);
    yapistiRef.current = true;
    setAsagida(true);
    await calistir(gecmis, kullanici);
  }

  /** son kullanıcı mesajından yeniden üret (memoized satırdan çağrılır, kimliği sabit) */
  const yenidenUretSatir = useCallback((_i: number) => {
    if (mesgulRef.current) return;
    const ms = mesajlarRef.current;
    let i = -1;
    for (let j = ms.length - 1; j >= 0; j--) {
      if (ms[j]!.role === "user") {
        i = j;
        break;
      }
    }
    if (i < 0) return;
    void calistirRef.current(ms.slice(0, i), ms[i]!, true);
  }, []);

  const whyAc = useCallback((i: number) => {
    propsRef.current.onWhy(mesajlarRef.current, i);
    propsRef.current.onOpenLog();
  }, []);

  const saat = new Date().getHours();
  const selamKey =
    saat < 5 ? "night" : saat < 12 ? "morning" : saat < 18 ? "afternoon" : saat < 23 ? "evening" : "night";
  const selam = `${t(`home.${selamKey}`)}${props.ayar.isim ? `, ${props.ayar.isim}` : ""}`;
  const ev = !threadId || mesajlar.length === 0;
  const akisVar = Boolean(akisDurum);

  return (
    <main className={`sohbet ${ev ? "ev" : ""}`}>
      {ev && (
        <div className="ev-ic">
          <div className="ev-bas">
            <div className="ev-selam">{selam}</div>
            <p className="ev-not">{t("home.hint")}</p>
          </div>
          {(props.onQuick || (props.threads?.length ?? 0) > 0 || props.gezinti.length > 0) && (
            <div className="ev-pano">
              {props.onQuick && (
                <div className="ev-hizli">
                  {(["browser", "terminal", "files"] as const).map((k) => (
                    <button key={k} type="button" onClick={() => props.onQuick?.(k)}>
                      <span>{t(`tab.${k}`)}</span>
                    </button>
                  ))}
                </div>
              )}
              {(props.threads?.length ?? 0) > 0 && (
                <section className="ev-bolum">
                  <h2>{t("home.recent")}</h2>
                  <div className="ev-oturumlar">
                    {props.threads!.slice(0, 3).map((o) => (
                      <button key={o.id} type="button" onClick={() => props.onOpenThread?.(o.id)}>
                        <span>{o.title || t("session.untitled")}</span>
                        <small>
                          {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
                        </small>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {!ev && (
        <div className="mesajlar" ref={sonRef} onScroll={kaydirma}>
          {mesajlar.map((m, i) => (
            <MesajSatir
              key={i}
              m={m}
              index={i}
              t={t}
              sonMu={i === mesajlar.length - 1 && !akisVar}
              mesgul={mesgul}
              onRetry={yenidenUretSatir}
              onWhy={whyAc}
            />
          ))}
          {akisDurum && (
            <div className="mesaj model akis">
              <div className="mesaj-ust">
                <span className="mesaj-model">{akisDurum.model ? `${kisa(akisDurum.model)} · ` : ""}{akisDurum.arac ? `⚙ ${akisDurum.arac}` : `${t("status.thinking")}…`}</span>
                <span className="mesaj-sure">{gecen} sn</span>
              </div>
              <div className="mesaj-govde">
                {akisDurum.metin ? (
                  <div className="md akis-metin">
                    {akisDurum.metin}
                    <span className="imlec" aria-hidden />
                  </div>
                ) : (
                  <span className="bekle">
                    <span className="nokta-nabiz" />
                    <span>{akisDurum.arac || t("status.thinking")}</span>
                    <span className="bekle-sure">{gecen} sn</span>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {!ev && !asagida && (
        <button type="button" className="mesaj-asagi" title={t("msg.latest")} aria-label={t("msg.latest")} onClick={enAlta}>
          ↓
        </button>
      )}

      <form
        className={`yaz ${ev ? "buyuk" : ""}`}
        onSubmit={(e) => {
          e.preventDefault();
          void gonder();
        }}
      >
        <div className="yaz-kutu">
          {ekler.length > 0 && (
            <div className="ekler">
              {ekler.map((e, i) => (
                <span key={`${e.type}-${i}`} className="ek">
                  {e.type === "image"
                    ? t("attach.image")
                    : e.type === "video"
                      ? t("attach.video")
                      : t("attach.audio")}
                  <button
                    type="button"
                    className="ek-sil"
                    title={t("attach.remove")}
                    onClick={() => setEkler((a) => a.filter((_, j) => j !== i))}
                  >
                    <Close size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}

          <textarea
            ref={girdiRef}
            className="girdi-alani"
            rows={1}
            value={girdi}
            placeholder={t("composer.placeholder")}
            onChange={(e) => setGirdi(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void gonder();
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
                    dosyaRef.current?.click();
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
            <button
              className="gonder"
              type="submit"
              title={t("composer.send")}
              aria-label={t("composer.send")}
              disabled={mesgul || (!girdi.trim() && !ekler.length)}
            >
              {mesgul ? (
                <span className="bekle">
                  <span className="nokta-nabiz" />
                  {gecen}s
                </span>
              ) : (
                <Send />
              )}
            </button>
          </div>
        </div>
      </form>

      {ev && (
        <div className="ev-alt">
          {props.gezinti.length > 0 && (
            <div className="ev-siteler">
              {props.gezinti.map((g) => (
                <button
                  key={g.url}
                  type="button"
                  className="ev-site"
                  onClick={() => props.onOpenSite(g.url)}
                  title={g.url}
                >
                  <Globe size={11} />
                  <span>{g.ad}</span>
                </button>
              ))}
            </div>
          )}

          <div className="ev-kisa">
            {[1, 2, 3].map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setGirdi(t(`scenario.${i}.prompt`));
                  girdiRef.current?.focus();
                }}
              >
                {t(`scenario.${i}.ad`)}
              </button>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}
