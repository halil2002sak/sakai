// chat.tsx - tek sohbet paneli (monocolor bilesenleri + anlamsal token siniflari).
// Performans: akis parcalari rAF ile tamponlanir; eski mesajlar memoized (MesajSatir) -> akista yeniden cizilmez.
// Akis sirasinda duz metin + imlec (markdown parse yok); bitince bir kez Markdown olarak cizilir.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Badge,
  type BadgeTone,
  Button,
  Card,
  CheckIcon,
  ChevronDownIcon,
  cn,
  CodeIcon,
  CopyIcon,
  GlobeIcon,
  PaletteIcon,
  IconButton,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuTrigger,
  Prose,
  RotateCwIcon,
  SendIcon,
  Spinner,
  Text,
  Textarea,
  XIcon,
} from "monocolor/react";
import { akis, threadApi, type AracIzi, type CevapMeta, type Mesaj, type ModelSatir, type ThreadSatir } from "./api";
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

const KopyaDugmesi = memo(function KopyaDugmesi(props: { metin: string; t: (k: string) => string }) {
  const { metin, t } = props;
  const [kopyalandi, setKopyalandi] = useState(false);
  const kopyala = () => {
    void navigator.clipboard
      .writeText(metin)
      .then(() => {
        setKopyalandi(true);
        window.setTimeout(() => setKopyalandi(false), 1200);
      })
      .catch(() => {});
  };
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-5 gap-1 rounded-md px-1.5 text-[10px] font-normal text-faint hover:text-text"
      onClick={kopyala}
    >
      {kopyalandi ? <CheckIcon size="xs" /> : <CopyIcon size="xs" />}
      <span>{kopyalandi ? t("md.copied") : t("md.copy")}</span>
    </Button>
  );
});

const AracKarti = memo(function AracKarti(props: { a: AracKartiVeri; t: (k: string) => string }) {
  const { a, t } = props;
  const [acik, setAcik] = useState(true);
  const bitti = a.phase === "done" || (a.phase === undefined && a.output !== undefined);
  const calisiyor = !a.isError && !bitti;
  const durum = a.isError ? t("tool.error") : bitti ? t("tool.done") : t("tool.running");
  const tone: BadgeTone = a.isError ? "danger" : calisiyor ? "accent" : "neutral";
  const args = aracArgsYazi(a);
  const ozet = aracArgsOzet(a);

  return (
    <Card
      className={cn(
        "overflow-hidden rounded-xl",
        a.isError && "border-red-2",
        calisiyor && "border-border-strong",
      )}
    >
      <button
        type="button"
        className="flex w-full items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent"
        onClick={() => setAcik((v) => !v)}
        aria-expanded={acik}
      >
        <span className="grid size-4 shrink-0 place-items-center text-muted" aria-hidden>
          {a.isError ? (
            <XIcon size="xs" className="text-red-3" />
          ) : calisiyor ? (
            <Spinner className="size-3.5 text-accent" />
          ) : (
            <CheckIcon size="xs" />
          )}
        </span>
        <Text as="span" font="mono" size="xs" weight="semibold" className="shrink-0">
          {a.name}
        </Text>
        {ozet && (
          <Text as="span" font="mono" size="2xs" tone="faint" className="min-w-0 flex-1 truncate">
            {ozet}
          </Text>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {a.ms != null && (
            <Text as="span" font="mono" size="2xs" tone="faint" className="tabular-nums">
              {a.ms < 1000 ? `${a.ms} ms` : `${(a.ms / 1000).toFixed(1)} ${t("unit.sec")}`}
            </Text>
          )}
          <Badge tone={tone}>{durum}</Badge>
          <ChevronDownIcon
            size="xs"
            className={cn("text-faint transition-transform", acik && "rotate-180")}
          />
        </span>
      </button>
      {acik && (
        <div className="flex flex-col gap-3 border-t border-border px-3 pb-3 pt-2.5">
          {args && (
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                  {t("tool.request")}
                </Text>
                <KopyaDugmesi metin={args} t={t} />
              </div>
              <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-surface-2 p-2.5 font-mono text-[11px] leading-relaxed text-text">
                {args}
              </pre>
            </div>
          )}
          {a.output !== undefined ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                  {t("tool.result")}
                </Text>
                <KopyaDugmesi metin={a.output} t={t} />
              </div>
              <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-surface-2 p-2.5 font-mono text-[11px] leading-relaxed text-text">
                {a.output || t("tool.empty")}
              </pre>
            </div>
          ) : calisiyor ? (
            <Text as="span" size="xs" tone="muted">
              {t("tool.running")}…
            </Text>
          ) : null}
        </div>
      )}
    </Card>
  );
});

const AracKartlari = memo(function AracKartlari(props: {
  araclar: AracKartiVeri[];
  t: (k: string) => string;
}) {
  if (!props.araclar.length) return null;
  return (
    <div className="mb-3 flex flex-col gap-1.5">
      {props.araclar.map((a, i) => (
        <AracKarti key={a.id || `${i}-${a.name}`} a={a} t={props.t} />
      ))}
    </div>
  );
});

/** tek mesaj satiri - memoized: akis sirasinda eski mesajlar (ve markdown'lari) yeniden cizilmez */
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

  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[78%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md border border-border bg-surface px-3.5 py-2.5 text-sm leading-relaxed text-text">
          {yazi || <span className="italic text-faint">{t("msg.empty")}</span>}
        </div>
      </div>
    );
  }

  return (
    <article className="group flex min-w-0 flex-col gap-1.5">
      {(m.meta?.model || m.meta?.ms != null) && (
        <div className="flex min-w-0 items-center gap-2">
          <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="muted" className="shrink-0 uppercase">
            {t("msg.model")}
          </Text>
          {m.meta?.model && (
            <Text as="span" size="2xs" font="mono" tone="faint" className="min-w-0 truncate">
              {kisa(m.meta.model)}
            </Text>
          )}
          {m.meta?.ms != null && (
            <Text as="span" size="2xs" font="mono" tone="faint" className="ml-auto shrink-0 tabular-nums">
              {(m.meta.ms / 1000).toFixed(1)} {t("unit.sec")}
            </Text>
          )}
        </div>
      )}
      <div className="flex min-w-0 flex-col">
        {medya.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {medya.map((b, i) => {
              if (b.type === "image") {
                return (
                  <img
                    key={i}
                    src={b.url}
                    alt={t("attach.image")}
                    className="block max-h-[180px] max-w-[220px] rounded-xl border border-border-strong"
                  />
                );
              }
              if (b.type === "video") return <video key={i} src={b.url} controls className="block max-w-[280px] rounded-xl" />;
              if (b.type === "audio") return <audio key={i} src={b.url} controls className="max-w-[260px]" />;
              return null;
            })}
          </div>
        )}
        {m.meta?.tools && m.meta.tools.length > 0 && <AracKartlari araclar={m.meta.tools} t={t} />}
        {yazi ? (
          <Markdown text={yazi} t={t} />
        ) : bekliyor ? (
          <Text as="span" size="sm" tone="faint" className="italic">
            {t("msg.empty")}
          </Text>
        ) : null}
      </div>
      <div className="flex items-center gap-0.5 opacity-70 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        {yazi && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-1.5 text-[10.5px] font-normal text-faint hover:text-text"
            onClick={kopyala}
            title={t("msg.copy")}
          >
            {kopyalandi ? <CheckIcon size="xs" /> : <CopyIcon size="xs" />}
            <span>{kopyalandi ? t("md.copied") : t("msg.copy")}</span>
          </Button>
        )}
        {props.sonMu && !props.mesgul && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 gap-1 px-1.5 text-[10.5px] font-normal text-faint hover:text-text"
            onClick={() => props.onRetry(index)}
            title={t("msg.retry")}
          >
            <RotateCwIcon size="xs" />
            <span>{t("msg.retry")}</span>
          </Button>
        )}
        {m.meta && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-1.5 text-[10.5px] font-normal text-faint hover:text-text"
            onClick={() => props.onWhy(index)}
          >
            {t("why.button")}
          </Button>
        )}
      </div>
    </article>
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
  const oto = !value || value === "auto";
  const etiket = oto ? t("models.auto") : kisa(value);

  return (
    <Menu open={acik} onOpenChange={setAcik}>
      <MenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="max-w-[280px] gap-1 px-2 text-[11.5px] font-normal text-muted hover:text-text"
          title={t("cmd.model")}
        >
          <span className="min-w-0 truncate">{etiket}</span>
          <ChevronDownIcon size="xs" className={cn("shrink-0 transition-transform", acik && "rotate-180")} />
        </Button>
      </MenuTrigger>
      <MenuContent side="top" align="start" className="max-h-72 w-72 overflow-y-auto">
        <MenuLabel>{t("cmd.model")}</MenuLabel>
        <MenuItem selected={oto} onSelect={() => props.onChange("auto")} title={t("models.autoHint")}>
          {t("models.auto")}
        </MenuItem>
        {modeller.map((m) => (
          <MenuItem
            key={m.ref}
            selected={value === m.ref}
            description={m.provider}
            onSelect={() => props.onChange(m.ref)}
            title={m.ref}
          >
            {m.native}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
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
  onQuick?: (k: "ide" | "studio" | "browser") => void;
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
  const akisRef = useRef<{
    metin: string;
    arac: string;
    bas: number;
    model: string;
    araclar: AracGorunum[];
    meta?: CevapMeta;
  } | null>(null);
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
      setAkisDurum({
        metin: a.metin,
        arac: a.arac,
        bas: a.bas,
        model: a.model,
        araclar: a.araclar.map((x) => ({ ...x })),
      });
    });
  }, []);
  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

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
              x = {
                key: `${a.araclar.length}-${evIndex}`,
                index: evIndex,
                id: evId ?? "",
                name: ad,
                argsText: "",
                phase: "streaming",
              };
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
              x = {
                key: `${a.araclar.length}-${evIndex}`,
                index: evIndex,
                id: evId ?? "",
                name: ev.name ?? `araç ${evIndex}`,
                argsText: "",
                phase: "done",
              };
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
      setMesajlar((g) => [
        ...g,
        { role: "assistant", content: [{ type: "text", text: m }], ...(hataMeta ? { meta: hataMeta } : {}) },
      ]);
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

  const composer = (
    <form
      className={cn("w-full", ev ? "mt-5" : "px-6 pb-4 pt-2")}
      onSubmit={(e) => {
        e.preventDefault();
        void gonder();
      }}
    >
      <div className="mx-auto w-full max-w-[760px] rounded-2xl border border-border-strong bg-surface transition-colors focus-within:border-accent">
        <Textarea
          ref={girdiRef}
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
          className={cn(
            "min-h-0 resize-none border-0 bg-transparent px-4 pb-1 pt-3.5 text-sm leading-relaxed text-text placeholder:text-faint focus:border-transparent focus-visible:outline-none",
            ev && "min-h-[52px] pt-4",
          )}
        />
        <div className="flex min-w-0 items-center gap-2 px-2.5 pb-2.5 pt-1">
          <ModelSec value={props.ayar.model || "auto"} modeller={props.modeller} t={t} onChange={props.onModel} />
          <span className="flex-1" />
          <Text as="span" size="2xs" tone="faint" className="hidden min-w-0 truncate sm:block">
            {t("composer.enter")}
          </Text>
          <IconButton
            type="submit"
            variant="primary"
            size="md"
            label={t("composer.send")}
            loading={mesgul}
            disabled={mesgul || !girdi.trim()}
            className="size-8 shrink-0"
          >
            <SendIcon size="sm" />
          </IconButton>
        </div>
      </div>
    </form>
  );

  if (ev) {
    return (
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-bg">
        <div className="m-auto flex w-full max-w-[808px] flex-col items-center self-center px-6 py-7">
          <div className="flex w-full max-w-[760px] flex-col items-center text-center">
            <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
              {t("msg.model")}
            </Text>
            <Text as="h1" font="serif" size="3xl" weight="medium" tracking="tight" leading="tight" className="mt-1.5">
              {selam}
            </Text>
            <Text as="p" size="xs" tone="muted" className="mt-1">
              {t("home.hint")}
            </Text>
          </div>

          {composer}

          <div className="mt-4 flex w-full max-w-[760px] flex-col gap-5">
            <div className="flex flex-wrap justify-center gap-1.5">
              {[1, 2, 3].map((i) => (
                <Button
                  key={i}
                  variant="outline"
                  size="sm"
                  className="h-7 rounded-full px-3 text-[11px] font-normal text-muted hover:text-text"
                  onClick={() => {
                    setGirdi(t(`scenario.${i}.prompt`));
                    girdiRef.current?.focus();
                  }}
                >
                  {t(`scenario.${i}.ad`)}
                </Button>
              ))}
            </div>

            {(props.onQuick || (props.threads?.length ?? 0) > 0) && (
              <div className="grid w-full grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                {props.onQuick && (
                  <section className="flex min-w-0 flex-col gap-1">
                    <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="mb-0.5 uppercase">
                      {t("home.apps")}
                    </Text>
                    {(["ide", "studio", "browser"] as const).map((k) => (
                      <Button
                        key={k}
                        variant="ghost"
                        size="md"
                        className="h-9 w-full justify-start gap-2 rounded-lg px-2 text-xs font-normal text-text"
                        onClick={() => props.onQuick?.(k)}
                      >
                        {k === "ide" ? (
                          <CodeIcon size="sm" className="text-faint" />
                        ) : k === "studio" ? (
                          <PaletteIcon size="sm" className="text-faint" />
                        ) : (
                          <GlobeIcon size="sm" className="text-faint" />
                        )}
                        <span>{t(`tab.${k}`)}</span>
                      </Button>
                    ))}
                  </section>
                )}
                {(props.threads?.length ?? 0) > 0 && (
                  <section className="flex min-w-0 flex-col gap-1">
                    <Text as="h2" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="mb-0.5 uppercase">
                      {t("home.recent")}
                    </Text>
                    {props.threads!.slice(0, 4).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        className="flex w-full flex-col items-start gap-0.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                        onClick={() => props.onOpenThread?.(o.id)}
                      >
                        <Text as="span" size="xs" className="max-w-full truncate">
                          {o.title || t("session.untitled")}
                        </Text>
                        <Text as="span" size="2xs" font="mono" tone="faint" className="max-w-full truncate">
                          {o.count} {t("status.messages")} · {new Date(o.updatedAt).toLocaleDateString()}
                        </Text>
                      </button>
                    ))}
                  </section>
                )}
              </div>
            )}

            {props.gezinti.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {props.gezinti.map((g) => (
                  <Button
                    key={g.url}
                    variant="outline"
                    size="sm"
                    className="h-6 max-w-[220px] gap-1 rounded-full px-2.5 text-[10.5px] font-normal text-muted hover:text-text"
                    onClick={() => props.onOpenSite(g.url)}
                    title={g.url}
                  >
                    <GlobeIcon size="xs" className="shrink-0" />
                    <span className="truncate">{g.ad}</span>
                  </Button>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="relative grid min-h-0 min-w-0 flex-1 grid-rows-[1fr_auto] bg-bg">
      <div ref={sonRef} onScroll={kaydirma} className="min-h-0 overflow-y-auto px-6 py-7">
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-7">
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
            <article className="flex min-w-0 flex-col gap-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="muted" className="shrink-0 uppercase">
                  {t("msg.model")}
                </Text>
                {akisDurum.model && (
                  <Text as="span" size="2xs" font="mono" tone="faint" className="min-w-0 truncate">
                    {kisa(akisDurum.model)}
                  </Text>
                )}
                <Text as="span" size="2xs" font="mono" tone="faint" className="ml-auto shrink-0 tabular-nums">
                  {gecen} {t("unit.sec")}
                </Text>
              </div>
              <div className="flex min-w-0 flex-col">
                {akisDurum.araclar.length > 0 && <AracKartlari araclar={akisDurum.araclar} t={t} />}
                {akisDurum.metin ? (
                  <Prose font="serif" className="whitespace-pre-wrap break-words text-base leading-[1.7]">
                    {akisDurum.metin}
                    <span
                      className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 rounded-full bg-text motion-safe:animate-pulse"
                      aria-hidden
                    />
                  </Prose>
                ) : (
                  <div className="flex items-center gap-2.5 py-0.5">
                    <Spinner className="size-3.5 text-accent" />
                    <Text as="span" size="xs" tone="muted">
                      {akisDurum.arac || `${t("status.thinking")}…`}
                    </Text>
                  </div>
                )}
              </div>
            </article>
          )}
        </div>
      </div>

      {!asagida && (
        <IconButton
          label={t("msg.latest")}
          size="md"
          variant="outline"
          className="absolute bottom-28 left-1/2 z-10 -translate-x-1/2 rounded-full"
          onClick={enAlta}
        >
          <ChevronDownIcon size="sm" />
        </IconButton>
      )}

      {composer}
    </main>
  );
}
