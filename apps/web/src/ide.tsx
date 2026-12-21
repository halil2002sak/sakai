// ide.tsx - Sakai IDE: dosya gezgini + sekmeli Monaco editor + entegre terminal (monocolor arayuz).
// AI Chat, gateway inbox olaylariyla (sakai:ide-open / sakai:ide-command / sakai:ide-refresh) bu uygulamayi dogrudan kullanir.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  Card,
  ChevronDownIcon,
  ChevronRightIcon,
  cn,
  FileIcon,
  FolderIcon,
  FolderOpenIcon,
  IconButton,
  Input,
  PanelBottomIcon,
  PlusIcon,
  RotateCwIcon,
  SaveIcon,
  Select,
  TerminalIcon,
  Text,
  XIcon,
} from "monocolor/react";
import { appsApi } from "./api";
import { ideIslendi, ideIslendiMi, ideKuyrukAl, type IdeOlay } from "./ide-bus";
import { MonacoEditor, dilBul } from "./MonacoEditor";
import { TerminalView } from "./terminal";
import { winApi, type ShellDef } from "./win";

type Oge = { ad: string; yol: string; klasor: boolean };
type Sekme = { yol: string; icerik: string; kayitli: string };

const TERM_ID = "ide-term";

export function IdeView(props: {
  gateway: string;
  t: (k: string) => string;
  shell: string;
  shells: ShellDef[];
  onShell: (id: string) => void;
  aktif: boolean;
}) {
  const { gateway, t, shell, shells, onShell, aktif } = props;
  const api = winApi();
  const [kok, setKok] = useState(() => localStorage.getItem("sakai_klasor") ?? "");
  const [liste, setListe] = useState<Record<string, Oge[]>>({});
  const [acikKlasor, setAcikKlasor] = useState<Record<string, boolean>>({});
  const [sekmeler, setSekmeler] = useState<Sekme[]>([]);
  const [aktifYol, setAktifYol] = useState("");
  const [hata, setHata] = useState("");
  const [yeniAd, setYeniAd] = useState<string | null>(null);
  const [onay, setOnay] = useState<{ metin: string; calis: () => void } | null>(null);
  const [terminalAcik, setTerminalAcik] = useState(true);
  const [nesil, setNesil] = useState(0);
  const sekmelerRef = useRef(sekmeler);
  sekmelerRef.current = sekmeler;
  const termGonderRef = useRef<((data: string) => void) | null>(null);
  const bekleyenKomutRef = useRef<string[]>([]);

  const aktifSekme = sekmeler.find((s) => s.yol === aktifYol) ?? null;
  const kirli = (s: Sekme) => s.icerik !== s.kayitli;

  const yukle = useCallback(async (rel: string) => {
    const a = winApi();
    if (!a) return;
    try {
      const l = await a.files.list(rel);
      setListe((m) => ({ ...m, [rel]: l }));
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, []);

  const refreshTree = useCallback(async () => {
    const a = winApi();
    if (!a || !kok) return;
    try {
      const anahtarlar = Object.keys(liste);
      const isler = (anahtarlar.length ? anahtarlar : [""]).map(async (k) => [k, await a.files.list(k)] as const);
      const sonuc = await Promise.all(isler);
      setListe((m) => ({ ...m, ...Object.fromEntries(sonuc) }));
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, [kok, liste]);

  const kokAc = useCallback(async (p: string, kaydet = true) => {
    const a = winApi();
    if (!a || !p) return;
    try {
      const tam = await a.files.setRoot(p);
      if (kaydet) localStorage.setItem("sakai_klasor", tam);
      setKok(tam);
      setListe({});
      setAcikKlasor({});
      setSekmeler([]);
      setAktifYol("");
      setHata("");
      void appsApi.workspace(gateway, tam).catch(() => {});
      await yukle("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, [gateway, yukle]);

  useEffect(() => {
    const a = winApi();
    if (!a) return;
    let iptal = false;
    const baslat = async () => {
      try {
        const kayitli = localStorage.getItem("sakai_klasor") ?? "";
        if (kayitli) {
          await a.files.setRoot(kayitli);
          if (!iptal) {
            setKok(kayitli);
            await yukle("");
          }
          return;
        }
        const w = await appsApi.workspaceAl(gateway).catch(() => null);
        if (w?.root) {
          await a.files.setRoot(w.root);
          if (!iptal) {
            setKok(w.root);
            localStorage.setItem("sakai_klasor", w.root);
            await yukle("");
          }
        }
      } catch {
        if (!iptal) {
          setKok("");
          localStorage.removeItem("sakai_klasor");
        }
      }
    };
    void baslat();
    return () => {
      iptal = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dosyaAc = useCallback(async (yol: string) => {
    const a = winApi();
    if (!a || !yol) return;
    if (sekmelerRef.current.some((s) => s.yol === yol)) {
      setAktifYol(yol);
      return;
    }
    try {
      const icerik = await a.files.read(yol);
      setSekmeler((l) => (l.some((s) => s.yol === yol) ? l : [...l, { yol, icerik, kayitli: icerik }]));
      setAktifYol(yol);
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }, []);

  const acYol = useCallback(async (yol: string) => {
    const a = winApi();
    if (!a || !yol) return;
    try {
      const parcalar = yol.replace(/\\/g, "/").split("/");
      const klasorler = [""];
      for (let i = 1; i < parcalar.length; i++) klasorler.push(parcalar.slice(0, i).join("/"));
      for (let i = 0; i < klasorler.length; i++) {
        const k = klasorler[i]!;
        const l = await a.files.list(k);
        setListe((m) => ({ ...m, [k]: l }));
        if (i > 0) setAcikKlasor((o) => ({ ...o, [k]: true }));
      }
    } catch {
      /* agac yenilenemedi; dosya yine denenir */
    }
    await dosyaAc(yol.replace(/\\/g, "/"));
  }, [dosyaAc]);

  async function klasorSec() {
    const a = winApi();
    if (!a) return;
    const kirliVar = sekmeler.some(kirli);
    const sec = async () => {
      try {
        const p = await a.files.choose();
        if (p) await kokAc(p);
      } catch (e) {
        setHata((e as Error).message);
      }
    };
    if (kirliVar) setOnay({ metin: t("files.dirtyAsk"), calis: () => void sec() });
    else await sec();
  }

  async function kaydet() {
    const a = winApi();
    if (!a || !aktifSekme) return;
    try {
      await a.files.write(aktifSekme.yol, aktifSekme.icerik);
      setSekmeler((l) => l.map((s) => (s.yol === aktifSekme.yol ? { ...s, kayitli: s.icerik } : s)));
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  function sekmeKapat(yol: string) {
    const kapat = () => {
      setSekmeler((l) => l.filter((s) => s.yol !== yol));
      setAktifYol((cur) => {
        if (cur !== yol) return cur;
        const kalan = sekmelerRef.current.filter((s) => s.yol !== yol);
        return kalan.length ? kalan[kalan.length - 1]!.yol : "";
      });
    };
    const s = sekmeler.find((x) => x.yol === yol);
    if (s && kirli(s)) setOnay({ metin: t("files.dirtyAsk"), calis: kapat });
    else kapat();
  }

  async function yeniOlustur(ad: string) {
    const a = winApi();
    const yol = ad.trim().replace(/\\/g, "/");
    if (!a || !yol) return;
    setYeniAd(null);
    try {
      await a.files.yeni(yol);
      await refreshTree();
      await acYol(yol);
      setHata("");
    } catch (e) {
      setHata((e as Error).message);
    }
  }

  // AI Chat'ten gelen uygulama olaylari (kuyrukli: IDE kapaliyken gelenler acilinca uygulanir)
  const olayUygulaRef = useRef<(o: IdeOlay) => void>(() => {});
  olayUygulaRef.current = (o: IdeOlay) => {
    if (o.tip === "open") {
      if (o.path) void acYol(o.path);
      else void refreshTree();
    } else if (o.tip === "refresh") {
      void refreshTree();
    } else if (o.tip === "command") {
      setTerminalAcik(true);
      if (termGonderRef.current) termGonderRef.current(`${o.command}\r`);
      else bekleyenKomutRef.current.push(`${o.command}\r`);
    }
  };
  useEffect(() => {
    const isle = (o: IdeOlay) => {
      if (ideIslendiMi(o.id)) return;
      ideIslendi(o.id);
      olayUygulaRef.current?.(o);
    };
    const dinle = (e: Event) => isle((e as CustomEvent<IdeOlay>).detail);
    window.addEventListener("sakai:ide-event", dinle);
    for (const o of ideKuyrukAl()) isle(o);
    return () => window.removeEventListener("sakai:ide-event", dinle);
  }, []);

  if (!api) {
    return (
      <div className="flex flex-1 items-center justify-center bg-bg p-6">
        <Text as="p" size="sm" tone="muted">{t("files.desktopOnly")}</Text>
      </div>
    );
  }

  function Dal({ rel, derinlik }: { rel: string; derinlik: number }) {
    const ogeler = liste[rel] ?? [];
    return (
      <>
        {ogeler.map((o) => {
          const sec = aktifYol === o.yol;
          const acikMi = Boolean(acikKlasor[o.yol]);
          return (
            <div key={o.yol}>
              <button
                type="button"
                className={cn(
                  "flex h-7 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[11.5px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent",
                  sec ? "bg-surface-2 text-text" : "text-muted hover:bg-surface-2 hover:text-text",
                )}
                style={{ paddingLeft: 8 + derinlik * 12 }}
                title={o.yol}
                onClick={() => {
                  if (o.klasor) {
                    const yeni = !acikMi;
                    setAcikKlasor((a) => ({ ...a, [o.yol]: yeni }));
                    if (yeni && !liste[o.yol]) void yukle(o.yol);
                  } else {
                    void dosyaAc(o.yol);
                  }
                }}
              >
                {o.klasor ? (
                  acikMi ? (
                    <>
                      <ChevronDownIcon size="xs" className="shrink-0 text-faint" />
                      <FolderOpenIcon size="sm" className="shrink-0 text-faint" />
                    </>
                  ) : (
                    <>
                      <ChevronRightIcon size="xs" className="shrink-0 text-faint" />
                      <FolderIcon size="sm" className="shrink-0 text-faint" />
                    </>
                  )
                ) : (
                  <>
                    <span className="w-3 shrink-0" />
                    <FileIcon size="sm" className="shrink-0 text-faint" />
                  </>
                )}
                <span className="min-w-0 truncate">{o.ad}</span>
              </button>
              {o.klasor && acikMi && <Dal rel={o.yol} derinlik={derinlik + 1} />}
            </div>
          );
        })}
      </>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg text-text">
      {/* ust cubuk */}
      <div className="flex min-w-0 items-center gap-1.5 border-b border-border bg-surface px-3 py-1.5">
        <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
          {t("tab.ide")}
        </Text>
        <span className="mx-1 h-4 w-px bg-border" />
        <FolderOpenIcon size="sm" className="shrink-0 text-faint" />
        <Text as="span" size="xs" tone="muted" className="min-w-0 max-w-[240px] truncate" title={kok}>
          {kok ? kok.split(/[\\/]/).filter(Boolean).pop() : t("files.none")}
        </Text>
        <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void klasorSec()}>
          <FolderOpenIcon size="sm" />
          <span>{t("files.choose")}</span>
        </Button>
        <IconButton label={t("ide.refresh")} size="sm" variant="ghost" onClick={() => void refreshTree()}>
          <RotateCwIcon size="sm" />
        </IconButton>
        <IconButton label={t("files.new")} size="sm" variant="ghost" disabled={!kok} onClick={() => setYeniAd(seciliYolOnerisi(aktifYol))}>
          <PlusIcon size="sm" />
        </IconButton>
        <IconButton
          label={t("files.save")}
          size="sm"
          variant="ghost"
          disabled={!aktifSekme || !kirli(aktifSekme)}
          onClick={() => void kaydet()}
        >
          <SaveIcon size="sm" />
        </IconButton>
        <span className="flex-1" />
        {aktifSekme && (
          <Text as="span" size="2xs" font="mono" tone="faint" className="hidden truncate sm:block">
            {aktifSekme.yol}
            {kirli(aktifSekme) ? " *" : ""}
          </Text>
        )}
        <IconButton
          label={t("ide.terminal")}
          size="sm"
          variant={terminalAcik ? "secondary" : "ghost"}
          aria-pressed={terminalAcik}
          onClick={() => setTerminalAcik((v) => !v)}
        >
          <PanelBottomIcon size="sm" />
        </IconButton>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1">
        {/* dosya gezgini */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
              {t("ide.explorer")}
            </Text>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {kok ? (
              <Dal rel="" derinlik={0} />
            ) : (
              <div className="flex flex-col items-center gap-2.5 px-2 py-8 text-center">
                <FolderOpenIcon size="lg" className="text-faint" />
                <Text as="p" size="xs" tone="muted" className="leading-relaxed">{t("files.chooseHint")}</Text>
                <Button variant="primary" size="sm" className="gap-1.5" onClick={() => void klasorSec()}>
                  <FolderOpenIcon size="sm" />
                  <span>{t("files.choose")}</span>
                </Button>
              </div>
            )}
          </div>
        </aside>

        {/* editor + terminal */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex h-9 min-w-0 shrink-0 items-stretch gap-0.5 overflow-x-auto overflow-y-hidden border-b border-border bg-surface px-1.5">
            {sekmeler.map((s) => {
              const sec = s.yol === aktifYol;
              const ad = s.yol.split("/").pop() ?? s.yol;
              return (
                <div
                  key={s.yol}
                  className={cn(
                    "group relative flex h-9 max-w-[200px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-2.5 text-xs transition-colors",
                    sec ? "bg-bg text-text" : "text-muted hover:bg-surface-2 hover:text-text",
                  )}
                  onClick={() => setAktifYol(s.yol)}
                  title={s.yol}
                >
                  {sec && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-t bg-accent" />}
                  <FileIcon size="xs" className="shrink-0 text-faint" />
                  <span className="min-w-0 truncate">{ad}</span>
                  {kirli(s) && <span className="size-1.5 shrink-0 rounded-full bg-accent" title={t("ide.unsaved")} />}
                  <IconButton
                    label={t("action.close")}
                    size="sm"
                    variant="ghost"
                    className={cn("size-5 opacity-60 group-hover:opacity-100", sec && "opacity-100")}
                    onClick={(e) => {
                      e.stopPropagation();
                      sekmeKapat(s.yol);
                    }}
                  >
                    <XIcon size="xs" />
                  </IconButton>
                </div>
              );
            })}
            {sekmeler.length === 0 && (
              <div className="flex items-center px-2 text-[11px] text-faint">{t("ide.noTabs")}</div>
            )}
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden bg-bg">
            {aktifSekme ? (
              <MonacoEditor
                key={aktifSekme.yol}
                value={aktifSekme.icerik}
                language={dilBul(aktifSekme.yol)}
                path={aktifSekme.yol}
                onChange={(v) =>
                  setSekmeler((l) => l.map((s) => (s.yol === aktifSekme.yol ? { ...s, icerik: v } : s)))
                }
                onSave={() => void kaydet()}
              />
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2.5 p-8 text-center">
                <FileIcon size="lg" className="text-faint" />
                <Text as="p" size="sm" tone="muted">
                  {kok ? t("files.pick") : t("files.chooseHint")}
                </Text>
                <Text as="p" size="2xs" font="mono" tone="faint">
                  {t("ide.shortcutHint")}
                </Text>
              </div>
            )}
          </div>

          {/* entegre terminal */}
          <div
            className={cn(
              "flex shrink-0 flex-col border-t border-border bg-bg",
              terminalAcik ? "h-64" : "hidden",
            )}
          >
            <div className="flex h-9 shrink-0 items-center gap-2 border-b border-border bg-surface px-3">
              <TerminalIcon size="sm" className="text-faint" />
              <Text as="span" size="2xs" weight="semibold" tracking="eyebrow" tone="faint" className="uppercase">
                {t("ide.terminal")}
              </Text>
              {shells.length > 0 && (
                <Select
                  boyut="sm"
                  value={shell}
                  title={t("terminal.shell")}
                  aria-label={t("terminal.shell")}
                  onChange={(e) => onShell(e.target.value)}
                  className="h-6 w-auto px-2 text-[11px]"
                >
                  {shells.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.ad}
                    </option>
                  ))}
                </Select>
              )}
              <span className="flex-1" />
              <IconButton label={t("terminal.restart")} size="sm" variant="ghost" onClick={() => setNesil((n) => n + 1)}>
                <RotateCwIcon size="xs" />
              </IconButton>
              <IconButton label={t("action.close")} size="sm" variant="ghost" onClick={() => setTerminalAcik(false)}>
                <XIcon size="xs" />
              </IconButton>
            </div>
            <div className={cn("flex min-h-0 flex-1 flex-col", !terminalAcik && "hidden")}>
              <TerminalView
                id={TERM_ID}
                shell={shell}
                nesil={nesil}
                cwd={kok || undefined}
                aktif={aktif && terminalAcik}
                onReady={(gonder) => {
                  termGonderRef.current = gonder;
                  const bekleyen = bekleyenKomutRef.current.splice(0);
                  for (const d of bekleyen) gonder(d);
                }}
                onRestart={() => setNesil((n) => n + 1)}
                t={t}
              />
            </div>
          </div>

          {hata && (
            <div className="flex items-center gap-2 border-t border-red-2 bg-red-1/20 px-3 py-1.5 text-[11px] text-red-3">
              <span className="min-w-0 flex-1 truncate">{hata}</span>
              <button type="button" className="shrink-0 hover:text-text" onClick={() => setHata("")}>
                <XIcon size="xs" />
              </button>
            </div>
          )}
        </div>
      </div>

      {yeniAd !== null && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black-1/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setYeniAd(null);
          }}
        >
          <Card className="w-full max-w-sm p-4">
            <Text as="h3" size="sm" weight="semibold">{t("files.new")}</Text>
            <Text as="p" size="xs" tone="muted" className="mt-1">{t("files.newAsk")}</Text>
            <form
              className="mt-3 flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (yeniAd) void yeniOlustur(yeniAd);
              }}
            >
              <Input
                autoFocus
                value={yeniAd}
                spellCheck={false}
                className="h-8 text-xs"
                onChange={(e) => setYeniAd(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setYeniAd(null);
                  }
                }}
              />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setYeniAd(null)}>{t("dialog.cancel")}</Button>
                <Button variant="primary" size="sm" type="submit" disabled={!yeniAd.trim()}>{t("files.create")}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {onay && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-black-1/60 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOnay(null);
          }}
        >
          <Card className="w-full max-w-sm p-4">
            <Text as="p" size="sm">{onay.metin}</Text>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setOnay(null)}>{t("dialog.cancel")}</Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  const f = onay.calis;
                  setOnay(null);
                  f();
                }}
              >
                {t("dialog.confirm")}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function seciliYolOnerisi(aktifYol: string): string {
  return aktifYol ? `${aktifYol.slice(0, aktifYol.lastIndexOf("/") + 1)}yeni.txt` : "yeni.txt";
}
