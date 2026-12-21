// chat.tsx - tek sohbet paneli. her sekme kendi kopyasini tasir.
// Performans: akis parcalari rAF ile tamponlanir; eski mesajlar memoized (MesajSatir) -> akista yeniden cizilmez.
// Akis sirasinda duz metin + imlec (markdown parse yok); bitince bir kez Markdown olarak cizilir.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { akis, threadApi, type AracIzi, type CevapMeta, type Mesaj, type ModelSatir, type ThreadSatir } from "./api";
import { Check, ChevronDown, Close, Copy, FolderIcon, Globe, RotateCw, Send, TerminalIcon } from "./icons";
import { Markdown } from "./markdown";

export type ChatAyar = {
  model: string;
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

type AracFaz = "streaming" | "running" | "done";

type AracGorunum = {
  key: string;
  index: number;
  id: string;
  name: string;
  argsText: string;
  args?: unknown;
  output?: string;
  isError?: boolean;
  ms?: number;
  phase: AracFaz;
};

type AracKartiVeri = {
  key?: string;
  id: string;
  name: string;
  args?: unknown;
  argsText?: string;
  output?: string;
  isError?: boolean;
  ms?: number;
  phase?: string;
};

type Akis = { metin: string; arac: string; bas: number; model: string; araclar: AracGorunum[] };

function aracArgsYazi(a: AracKartiVeri): string {
  if (a.args !== undefined) {
    if (typeof a.args === "string") return a.args;
    try {
      return JSON.stringify(a.args, null, 2);
    } catch {
      return String(a.args);
    }
  }
  return a.argsText ?? "";
}

function aracArgsOzet(a: AracKartiVeri): string {
  const args = a.args;
  if (args && typeof args === "object" && !Array.isArray(args)) {
    const entries = Object.entries(args as Record<string, unknown>);
    if (!entries.length) return "{}";
    const parca = entries.slice(0, 2).map(([k, v]) => {
      if (typeof v === "string") return `${k}: "${v.length > 28 ? `${v.slice(0, 28)}…` : v}"`;
      if (typeof v === "number" || typeof v === "boolean" || v === null) return `${k}: ${String(v)}`;
      return k;
    });
    return parca.join(" · ") + (entries.length > 2 ? " …" : "");
  }
  if (typeof args === "string") return args.length > 40 ? `${args.slice(0, 40)}…` : args;
  const raw = (a.argsText ?? "").replace(/\s+/g, " ").trim();
  return raw.length > 40 ? `${raw.slice(0, 40)}…` : raw;
}

function aracOzetleri(araclar: AracGorunum[]): AracIzi[] {
  return araclar
    .filter((x) => x.phase === "done")
    .map((x) => ({
      id: x.id,
      name: x.name,
      ...(x.args !== undefined ? { args: x.args } : x.argsText ? { args: x.argsText } : {}),
      ...(x.output !== undefined ? { output: x.output } : {}),
      ...(x.isError ? { isError: true } : {}),
      ...(x.ms !== undefined ? { ms: x.ms } : {}),
    }));
}

const AracKarti = memo(function AracKarti(props: { a: AracKartiVeri; t: (k: string) => string }) {
  const { a, t } = props;
  const [acik, setAcik] = useState(true);
  const [kopya, setKopya] = useState<"" | "args" | "out">("");
  const bitti = a.phase === "done" || (a.phase === undefined && a.output !== undefined);
  const calisiyor = !a.isError && !bitti;
  const durum = a.isError ? t("tool.error") : bitti ? t("tool.done") : t("tool.running");
  const args = aracArgsYazi(a);
  const ozet = aracArgsOzet(a);

  const kopyala = (tur: "args" | "out", metin: string) => {
    void navigator.clipboard
      .writeText(metin)
      .then(() => {
        setKopya(tur);
        window.setTimeout(() => setKopya((x) => (x === tur ? "" : x)), 1200);
      })
      .catch(() => {});
  };

  return (
    <section className={`arac ${a.isError ? "hata" : calisiyor ? "calisiyor" : "bitti"}`}>
      <button type="button" className="arac-ust" onClick={() => setAcik((v) => !v)} aria-expanded={acik}>
        <span className="arac-ikon" aria-hidden>
          {a.isError ? <Close size={11} /> : calisiyor ? <span className="arac-nokta" /> : <Check size={11} />}
        </span>
        <span className="arac-ad">{a.name}</span>
        {ozet && <span className="arac-ozet">{ozet}</span>}
        <span className="arac-sag">
          {a.ms != null && (
            <span className="arac-sure">
              {a.ms < 1000 ? `${a.ms} ms` : `${(a.ms / 1000).toFixed(1)} ${t("unit.sec")}`}
            </span>
          )}
          <span className="arac-durum">{durum}</span>
          <ChevronDown size={12} className={`arac-ok ${acik ? "acik" : ""}`} />
        </span>
      </button>
      {acik && (
        <div className="arac-govde">
          {args && (
            <div className="arac-bolum">
              <div className="arac-bas">
                <span>{t("tool.request")}</span>
                <button type="button" onClick={() => kopyala("args", args)}>
                  {kopya === "args" ? t("md.copied") : t("md.copy")}
                </button>
              </div>
              <pre className="arac-kod">{args}</pre>
            </div>
          )}
          {a.output !== undefined ? (
            <div className="arac-bolum">
              <div className="arac-bas">
                <span>{t("tool.result")}</span>
                <button type="button" onClick={() => kopyala("out", a.output ?? "")}>
                  {kopya === "out" ? t("md.copied") : t("md.copy")}
                </button>
              </div>
              <pre className="arac-kod">{a.output || t("tool.empty")}</pre>
            </div>
          ) : calisiyor ? (
            <div className="arac-bolum arac-bekliyor">
              <span>{t("tool.running")}…</span>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
});

const AracKartlari = memo(function AracKartlari(props: { araclar: AracKartiVeri[]; t: (k: string) => string }) {
  if (!props.araclar.length) return null;
  return (
    <div className="araclar">
      {props.araclar.map((a, i) => (
        <AracKarti key={a.id || `${i}-${a.name}`} a={a} t={props.t} />
      ))}
    </div>
  );
});

/** tek mesaj satiri — memoized: akis sirasinda eski mesajlar (ve markdown'lari) yeniden cizilmez */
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
    void navigator.clipboard
      .writeText(yazi)
      .then(() => {
        setKopyalandi(true);
        window.setTimeout(() => setKopyalandi(false), 1200);
      })
      .catch(() => {});
  };
  const bekliyor = !yazi && !medya.length;
  const kullanici = m.role === "user";

  return (
    <div className={`msg ${kullanici ? "kullanici" : "asistan"}`}>
      {!kullanici && (m.meta?.model || m.meta?.ms != null) && (
        <div className="msg-ust">
          <span className="msg-marka">{t("msg.model")}</span>
          {m.meta?.model && <span className="msg-model">{kisa(m.meta.model)}</span>}
          {m.meta?.ms != null && (
            <span className="msg-sure">
              {(m.meta.ms / 1000).toFixed(1)} {t("unit.sec")}
            </span>
          )}
        </div>
      )}
      <div className="msg-govde">
        {medya.length > 0 && (
          <div className="msg-medya">
            {medya.map((b, i) => {
              if (b.type === "image") return <img key={i} src={b.url} alt={t("attach.image")} className="msg-resim" />;
              if (b.type === "video") return <video key={i} src={b.url} controls className="msg-video" />;
              if (b.type === "audio") return <audio key={i} src={b.url} controls className="msg-ses" />;
              return null;
            })}
          </div>
        )}
        {!kullanici && m.meta?.tools && m.meta.tools.length > 0 && <AracKartlari araclar={m.meta.tools} t={t} />}
        {yazi ? kullanici ? <div className="msg-metin">{yazi}</div> : <Markdown text={yazi} t={t} /> : null}
        {bekliyor && <span className="msg-bos">{t("msg.empty")}</span>}
      </div>
      {!kullanici && (
        <div className="msg-eylem">
          {yazi && (
            <button type="button" onClick={kopyala} title={t("msg.copy")}>
              <Copy size={11} />
              <span>{kopyalandi ? t("md.copied") : t("msg.copy")}</span>
            </button>
          )}
          {props.sonMu && !props.mesgul && (
            <button type="button" onClick={() => props.onRetry(index)} title={t("msg.retry")}>
              <RotateCw size={11} />
              <span>{t("msg.retry")}</span>
            </button>
          )}
          {m.meta && (
            <button type="button" className="why-btn" onClick={() => props.onWhy(index)}>
              {t("why.button")}
            </button>
          )}
        </div>
      )}
    </div>
  );
});

function ModelSec(props: {
  value: string;
  modeller: ModelSatir[];
  t: (k: string) => string;
  onChange: (ref: string) => void;
}) {
  const { value, modeller, t } = props;
  const [acik, setAcik] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!acik) return;
    const dinle = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setAcik(false);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAcik(false);
    };
    document.addEventListener("mousedown", dinle);
    document.addEventListener("keydown", tus);
    return () => {
      document.removeEventListener("mousedown", dinle);
      document.removeEventListener("keydown", tus);
    };
  }, [acik]);

  const oto = !value || value === "auto";
  const etiket = oto ? t("models.auto") : kisa(value);

  return (
    <div className="chat-model" ref={ref}>
      <button
        type="button"
        className={`chat-model-btn ${acik ? "acik" : ""}`}
        onClick={() => setAcik((v) => !v)}
        title={t("cmd.model")}
        aria-haspopup="listbox"
        aria-expanded={acik}
      >
        <span className="chat-model-ad">{etiket}</span>
        <ChevronDown size={12} className={acik ? "acik" : ""} />
      </button>
      {acik && (
        <div className="chat-model-menu" role="listbox" aria-label={t("cmd.model")}>
          <div className="chat-model-menu-ust">{t("cmd.model")}</div>
          <button
            type="button"
            role="option"
            aria-selected={oto}
            className={`chat-model-opt ${oto ? "on" : ""}`}
            title={t("models.autoHint")}
            onClick={() => {
              props.onChange("auto");
              setAcik(false);
            }}
          >
            <span className="chat-model-opt-ad">{t("models.auto")}</span>
            {oto && <Check size={12} />}
          </button>
          {modeller.map((m) => {
            const on = value === m.ref;
            return (
              <button
                key={m.ref}
                type="button"
                role="option"
                aria-selected={on}
                className={`chat-model-opt ${on ? "on" : ""}`}
                title={m.ref}
                onClick={() => {
                  props.onChange(m.ref);
                  setAcik(false);
                }}
              >
                <span className="chat-model-opt-ad">{m.native}</span>
                <small>{m.provider}</small>
                {on && <Check size={12} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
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
  modeller: ModelSatir[];
  onModel: (ref: string) => void;
}) {
  const { gateway, t, threadId } = props;

  const [mesajlar, setMesajlar] = useState<Mesaj[]>([]);
  const [akisDurum, setAkisDurum] = useState<Akis | null>(null);
  const [girdi, setGirdi] = useState(props.taslak ?? "");
  const [gecen, setGecen] = useState(0);
  const [mesgul, setMesgul] = useState(false);
  const [asagida, setAsagida] = useState(true);

  const sonRef = useRef<HTMLDivElement | null>(null);
  const girdiRef = useRef<HTMLTextAreaElement | null>(null);
  const atlaRef = useRef<string | null>(null);
  const gonderiliyorRef = useRef(false);

  // akis tamponu (state'i her token'da degil, kare basina bir kez guncelle)
  const akisRef = useRef<{ metin: string; arac: string; bas: number; model: string; araclar: AracGorunum[]; meta?: CevapMeta } | null>(null);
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
      setAkisDurum({ metin: a.metin, arac: a.arac, bas: a.bas, model: a.model, araclar: a.araclar.map((x) => ({ ...x })) });
    });
  }, []);
  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  // --- thread yukleme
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

  // --- otomatik kaydirma: yalniz kullanici alttaysa (ya da yeni mesaj gonderince)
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

  // --- textarea otomatik buyume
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
    akisRef.current = { metin: "", arac: "", bas: Date.now(), model: "", araclar: [] };
    setAkisDurum({ metin: "", arac: "", bas: akisRef.current.bas, model: "", araclar: [] });

    const contexts: unknown[] = [];
    const sistem = propsRef.current.ayar.instructions;
    if (sistem && sistem.trim()) contexts.push({ type: "text", role: "system", text: sistem });
    for (const m of [...gecmis, kullanici]) {
      for (const b of m.content) {
        if (b.type === "text") contexts.push({ type: "text", role: m.role, text: b.text });
        else if (b.type === "image" || b.type === "audio" || b.type === "video") contexts.push({ type: b.type, url: b.url });
      }
    }

    try {
      for await (const ev of akis(gateway, {
        head: {
          version: "v1",
          threadId: tid,
          ...(regen ? { regenerate: true } : {}),
        },
        body: {
          config: {
            provider: "auto",
            model: propsRef.current.ayar.model || "auto",
            session: tid,
            stream: true,
          },
          contexts,
          tasks: {
            answer: { kind: "text", instruction: "Reply to the user's last message." },
          },
        },
      })) {
        const a = akisRef.current;
        if (!a) break;
        if (ev.type === "start") {
          const ad = `${ev.provider}/${ev.native}`;
          a.model = ad;
          akisYay();
          propsRef.current.onPick(ad);
          propsRef.current.onInfo(
            [`gateway: ${gateway}`, `model: ${ad}`, `session: ${tid.slice(0, 8)}`].join("\n"),
          );
          propsRef.current.onEvent(`started: ${ad}`);
        } else if (ev.type === "text") {
          a.metin += ev.text;
          akisYay();
        } else if (ev.type === "tool") {
          const evIndex = ev.index;
          const evId = ev.id;
          const bulAktif = () =>
            a.araclar.find((x) => x.phase !== "done" && x.index === evIndex && (!evId || !x.id || x.id === evId)) ??
            (evId ? a.araclar.find((x) => x.phase !== "done" && x.id === evId) : undefined);
          if (ev.phase === "start") {
            const ad = ev.name ?? `araç ${evIndex}`;
            let x = bulAktif();
            if (!x) {
              x = { key: `${a.araclar.length}-${evIndex}`, index: evIndex, id: evId ?? "", name: ad, argsText: "", phase: "streaming" };
              a.araclar.push(x);
            } else {
              if (evId) x.id = evId;
              x.name = ad;
              x.phase = "streaming";
            }
            a.arac = ad;
            akisYay();
          } else if (ev.phase === "args") {
            const x = bulAktif();
            if (x && ev.text) x.argsText += ev.text;
            akisYay();
          } else if (ev.phase === "end") {
            const x = bulAktif();
            if (x) {
              x.phase = "running";
              a.arac = x.name;
            }
            akisYay();
          } else if (ev.phase === "result") {
            let x = bulAktif() ?? (evId ? a.araclar.find((y) => y.phase === "done" && y.id === evId) : undefined);
            if (!x) {
              x = { key: `${a.araclar.length}-${evIndex}`, index: evIndex, id: evId ?? "", name: ev.name ?? `araç ${evIndex}`, argsText: "", phase: "done" };
              a.araclar.push(x);
            }
            if (evId) x.id = evId;
            if (ev.name) x.name = ev.name;
            if (ev.args !== undefined) x.args = ev.args;
            if (ev.output !== undefined) x.output = ev.output;
            if (ev.isError) x.isError = true;
            if (ev.ms !== undefined) x.ms = ev.ms;
            x.phase = "done";
            a.arac = "";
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
      const canliAraclar = aracOzetleri(a?.araclar ?? []);
      const metaBase = a?.meta;
      const meta: CevapMeta | undefined = metaBase?.tools?.length
        ? metaBase
        : canliAraclar.length
          ? { ...(metaBase ?? {}), tools: canliAraclar }
          : metaBase;
      setMesajlar((g) => [
        ...g,
        { role: "assistant", content: [{ type: "text", text: sonMetin }], ...(meta ? { meta } : {}) },
      ]);
    } catch (e) {
      const m = `${t("msg.error")}: ${(e as Error).message}`;
      const canliAraclar = aracOzetleri(akisRef.current?.araclar ?? []);
      const hataMeta: CevapMeta | undefined = canliAraclar.length ? { tools: canliAraclar } : undefined;
      setMesajlar((g) => [...g, { role: "assistant", content: [{ type: "text", text: m }], ...(hataMeta ? { meta: hataMeta } : {}) }]);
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
    if (!metin || mesgul || gonderiliyorRef.current) return;
    gonderiliyorRef.current = true;
    const kullanici: Mesaj = {
      role: "user",
      content: [{ type: "text" as const, text: metin }],
    };
    const gecmis = mesajlar;
    setGirdi("");
    yapistiRef.current = true;
    setAsagida(true);
    try {
      await calistir(gecmis, kullanici);
    } finally {
      gonderiliyorRef.current = false;
    }
  }

  /** son kullanici mesajindan yeniden uret (memoized satirdan cagrilir, kimligi sabit) */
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
            <span className="ev-eyebrow">{t("msg.model")}</span>
            <div className="ev-selam">{selam}</div>
            <p className="ev-not">{t("home.hint")}</p>
          </div>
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
            <div className="msg asistan akis">
              <div className="msg-ust">
                <span className="msg-marka">{t("msg.model")}</span>
                {akisDurum.model && <span className="msg-model">{kisa(akisDurum.model)}</span>}
                <span className="msg-sure">
                  {gecen} {t("unit.sec")}
                </span>
              </div>
              <div className="msg-govde">
                {akisDurum.araclar.length > 0 && <AracKartlari araclar={akisDurum.araclar} t={t} />}
                {akisDurum.metin ? (
                  <div className="md akis-metin">
                    {akisDurum.metin}
                    <span className="imlec" aria-hidden />
                  </div>
                ) : (
                  <div className="akis-bekle">
                    <span className="akis-noktalar" aria-hidden>
                      <i />
                      <i />
                      <i />
                    </span>
                    <span>{akisDurum.arac || `${t("status.thinking")}…`}</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {!ev && !asagida && (
        <button type="button" className="mesaj-asagi" title={t("msg.latest")} aria-label={t("msg.latest")} onClick={enAlta}>
          <ChevronDown size={14} />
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
            <ModelSec value={props.ayar.model || "auto"} modeller={props.modeller} t={t} onChange={props.onModel} />
            <span className="esnek" />
            <span className="yaz-ipucu">{t("composer.enter")}</span>
            <button
              className={`gonder ${mesgul ? "calisiyor" : ""}`}
              type="submit"
              title={t("composer.send")}
              aria-label={t("composer.send")}
              disabled={mesgul || !girdi.trim()}
            >
              {mesgul ? (
                <span className="bekle">
                  <span className="nokta-nabiz" />
                  {gecen}
                </span>
              ) : (
                <Send size={14} />
              )}
            </button>
          </div>
        </div>
      </form>

      {ev && (
        <div className="ev-alt">
          <div className="ev-kisa">
            {[1, 2, 3].map((i) => (
              <button
                key={i}
                type="button"
                className="ev-chip"
                onClick={() => {
                  setGirdi(t(`scenario.${i}.prompt`));
                  girdiRef.current?.focus();
                }}
              >
                {t(`scenario.${i}.ad`)}
              </button>
            ))}
          </div>

          {(props.onQuick || (props.threads?.length ?? 0) > 0) && (
            <div className="ev-pano">
              {props.onQuick && (
                <section className="ev-bolum">
                  <h2>{t("home.apps")}</h2>
                  <div className="ev-hizli">
                    {(["browser", "terminal", "files"] as const).map((k) => (
                      <button key={k} type="button" onClick={() => props.onQuick?.(k)}>
                        {k === "browser" ? <Globe size={13} /> : k === "terminal" ? <TerminalIcon size={13} /> : <FolderIcon size={13} />}
                        <span>{t(`tab.${k}`)}</span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {(props.threads?.length ?? 0) > 0 && (
                <section className="ev-bolum">
                  <h2>{t("home.recent")}</h2>
                  <div className="ev-oturumlar">
                    {props.threads!.slice(0, 4).map((o) => (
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
        </div>
      )}
    </main>
  );
}
