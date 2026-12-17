// chat.tsx - tek sohbet paneli. her sekme kendi kopyasini tasir.
import { useEffect, useRef, useState, type ChangeEvent } from "react";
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
  const [girdi, setGirdi] = useState(props.taslak ?? "");
  const [ekler, setEkler] = useState<Blok[]>([]);
  const [ekleAcik, setEkleAcik] = useState(false);
  const [gecen, setGecen] = useState(0);
  const [mesgul, setMesgul] = useState(false);

  const sonRef = useRef<HTMLDivElement | null>(null);
  const dosyaRef = useRef<HTMLInputElement | null>(null);
  const girdiRef = useRef<HTMLTextAreaElement | null>(null);
  const atlaRef = useRef<string | null>(null);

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
        props.onEvent(`thread load: ${(e as Error).message}`);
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

  function dosyaAl(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 8_000_000) {
      props.onEvent("error: image over 8 MB");
      return;
    }
    const okuyucu = new FileReader();
    okuyucu.onload = () => {
      setEkler((a) => [...a, { type: "image", url: String(okuyucu.result) }]);
      props.onEvent(`image attached: ${Math.round(f.size / 1024)} KB`);
    };
    okuyucu.readAsDataURL(f);
  }

  function baglantiEkle(kind: "video" | "audio") {
    const v = window.prompt(kind === "video" ? "Video URL (mp4)" : "Audio URL (mp3 / wav)");
    if (!v?.trim()) return;
    setEkler((a) => [...a, { type: kind, url: v.trim() }]);
  }

  function goster(m: Mesaj): string {
    const etiket = m.content
      .filter((b) => b.type !== "text")
      .map((b) => (b.type === "image" ? "[image]" : b.type === "video" ? "[video]" : "[audio]"))
      .join(" ");
    return [etiket, metinOf(m)].filter(Boolean).join("\n");
  }

  const etkin = (v: Secim): Level =>
    v === "auto" ? (props.ayar.tier === "auto" ? "medium" : props.ayar.tier) : v;

  async function calistir(gecmis: Mesaj[], kullanici: Mesaj, regen = false) {
    let tid = threadId;
    if (!tid) {
      const yeni = await threadApi.olustur(gateway).catch((e: Error) => {
        props.onEvent(`thread error: ${e.message}`);
        return null;
      });
      if (!yeni) return;
      tid = yeni.id;
      atlaRef.current = yeni.id;
      props.onThread(yeni.id);
    }

    setMesgul(true);

    setMesajlar([...gecmis, kullanici, { role: "assistant", content: [] }]);

    let toplam = "";

    try {
      for await (const ev of akis(gateway, {
        version: "v1",
        target: "auto",
        session: tid,
        threadId: tid,
        stream: true,
        instructions: props.ayar.instructions,
        reasoning: {
          tier: props.ayar.tier,
          effort: etkin(props.ayar.effort),
          rounds: etkin(props.ayar.rounds),
          modality: props.ayar.medya,
          ...(Object.keys(props.ayar.perModel).length ? { perModel: props.ayar.perModel } : {}),
          ...(props.ayar.enabled?.length ? { enabled: props.ayar.enabled } : {}),
          ...(props.ayar.bolt ? { judge: true } : {}),
        },
        messages: [...gecmis, kullanici],
        ...(regen ? { regen: true } : {}),
      })) {
        if (ev.type === "start") {
          const ad = `${ev.provider}/${ev.native}`;
          props.onPick(ad);
          props.onInfo(
            [
              `gateway: ${gateway}`,
              `model: ${ad}`,
              `intelligence: ${props.ayar.tier} | reasoning: ${props.ayar.effort} | passes: ${props.ayar.rounds}`,
              `modality: ${props.ayar.medya ? "on" : "off"} | pick: ${props.ayar.bolt ? "judge" : "auto"}`,
              `session: ${tid.slice(0, 8)}`,
            ].join("\n"),
          );
          props.onEvent(`started: ${ad}`);
        } else if (ev.type === "text") {
          toplam += ev.text;
          setMesajlar((g) => {
            const k = [...g];
            k[k.length - 1] = { role: "assistant", content: [{ type: "text", text: toplam }] };
            return k;
          });
        } else if (ev.type === "tool") {
          props.onEvent(`tool ${ev.phase}: ${ev.name ?? ev.index}`);
        } else if (ev.type === "done") {
          if (ev.meta) {
            const meta: CevapMeta = ev.meta;
            setMesajlar((g) => {
              const k = [...g];
              const son = k[k.length - 1];
              if (son && son.role === "assistant") k[k.length - 1] = { ...son, meta };
              return k;
            });
          }
          props.onEvent(`done: ${ev.finish} | ${ev.usage.input}->${ev.usage.output}`);
          props.onThreads();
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
      props.onEvent(m);
    } finally {
      setMesgul(false);
    }
  }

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
    await calistir(gecmis, kullanici);
  }

  async function yenidenUret() {
    if (mesgul) return;
    let i = -1;
    for (let j = mesajlar.length - 1; j >= 0; j--) {
      if (mesajlar[j]!.role === "user") {
        i = j;
        break;
      }
    }
    if (i < 0) return;
    await calistir(mesajlar.slice(0, i), mesajlar[i]!, true);
  }

  const saat = new Date().getHours();
  const selamKey =
    saat < 5 ? "night" : saat < 12 ? "morning" : saat < 18 ? "afternoon" : saat < 23 ? "evening" : "night";
  const selam = `${t(`home.${selamKey}`)}${props.ayar.isim ? `, ${props.ayar.isim}` : ""}`;
  const ev = !threadId || mesajlar.length === 0;

  return (
    <main className={`sohbet ${ev ? "ev" : ""}`}>
      {ev && (
        <>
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
        </>
      )}

      {!ev && (
        <div className="mesajlar" ref={sonRef}>
          {mesajlar.map((m, i) => {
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
                    <Markdown text={yazi} t={t} />
                  )}
                </div>
                {m.role === "assistant" && !bekliyor && (
                  <div className="mesaj-eylem">
                    {yazi && (
                      <button
                        type="button"
                        onClick={() => void navigator.clipboard.writeText(yazi)}
                      >
                        {t("msg.copy")}
                      </button>
                    )}
                    {i === mesajlar.length - 1 && !mesgul && (
                      <button type="button" onClick={() => void yenidenUret()}>
                        {t("msg.retry")}
                      </button>
                    )}
                    {m.meta && (
                      <button
                        type="button"
                        className="why-btn"
                        onClick={() => {
                          props.onWhy(mesajlar, i);
                          props.onOpenLog();
                        }}
                      >
                        {t("why.button")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <form
        className={`yaz ${ev ? "buyuk" : ""}`}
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
