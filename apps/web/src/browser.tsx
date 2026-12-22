// browser.tsx - gercek chromium gorunumu (Electron webview), tarayicida iframe yedegi
import { createElement, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  GlobeIcon,
  HomeIcon,
  IconButton,
  LockIcon,
  RotateCwIcon,
  SearchIcon,
  StarIcon,
  Text,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "monocolor/react";
import { winApi } from "./win";

type WebviewEl = HTMLElement & {
  loadURL: (url: string) => void;
  goBack: () => void;
  goForward: () => void;
  reload: () => void;
  canGoBack: () => boolean;
  canGoForward: () => boolean;
  getURL: () => string;
  getTitle: () => string;
  stop?: () => void;
  setZoomFactor?: (n: number) => void;
  findInPage?: (metin: string, opts?: { forward?: boolean; findNext?: boolean }) => void;
  stopFindInPage?: (action: string) => void;
};

type Kisayol = { url: string; ad: string };

function gez(v: string): string {
  const ham = v.trim();
  if (!ham) return "";
  if (/^https?:\/\//i.test(ham)) return ham;
  if (/^(localhost|127\.|192\.168\.|10\.)/i.test(ham)) return `http://${ham}`;
  return `https://${ham}`;
}

function goster(u: string): string {
  return u.replace(/^https?:\/\//i, "").replace(/\/$/, "");
}

export function BrowserView(props: {
  url: string;
  onUrl: (v: string, ad?: string) => void;
  t: (k: string) => string;
  aktif?: boolean;
}) {
  const { t } = props;
  const chromium = Boolean(winApi());

  const [adres, setAdres] = useState(props.url);
  const [geri, setGeri] = useState(false);
  const [ileri, setIleri] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [anahtar, setAnahtar] = useState(0);
  const [ustHedef, setUstHedef] = useState<HTMLElement | null>(null);
  const [zoom, setZoom] = useState(() => {
    const v = Number(localStorage.getItem("sakai_tarayici_zoom") || "1");
    return Number.isFinite(v) && v >= 0.5 && v <= 2 ? v : 1;
  });
  const [favoriler, setFavoriler] = useState<Kisayol[]>(() => {
    try {
      const j = JSON.parse(localStorage.getItem("sakai_favoriler") || "[]");
      return Array.isArray(j) ? j : [];
    } catch {
      return [];
    }
  });
  const [gecmis, setGecmis] = useState<Kisayol[]>(() => {
    try {
      const j = JSON.parse(localStorage.getItem("sakai_tarayici_gecmis") || "[]");
      return Array.isArray(j) ? j : [];
    } catch {
      return [];
    }
  });
  const [bulAcik, setBulAcik] = useState(false);
  const [bulMetin, setBulMetin] = useState("");
  const [bulSonuc, setBulSonuc] = useState<{ aktif: number; toplam: number } | null>(null);
  const bulRef = useRef<HTMLInputElement | null>(null);

  function zoomAyarla(n: number) {
    const y = Math.max(0.5, Math.min(2, Math.round(n * 10) / 10));
    setZoom(y);
    localStorage.setItem("sakai_tarayici_zoom", String(y));
    cerceveRef.current?.setZoomFactor?.(y);
  }

  function favoriDegistir() {
    if (!props.url) return;
    const varMi = favoriler.some((f) => f.url === props.url);
    const yeni = varMi
      ? favoriler.filter((f) => f.url !== props.url)
      : [{ url: props.url, ad: (props.url.replace(/^https?:\/\//, "").replace(/\/$/, "") || props.url).slice(0, 48) }, ...favoriler];
    setFavoriler(yeni);
    localStorage.setItem("sakai_favoriler", JSON.stringify(yeni));
  }

  function gecmiseEkle(u: string, ad?: string) {
    if (!/^https?:\/\//i.test(u)) return;
    let host = u;
    try {
      host = new URL(u).host.replace(/^www\./, "");
    } catch {}
    const etiket = (ad ?? "").trim().slice(0, 48) || host;
    setGecmis((l) => {
      const yeni = [{ url: u, ad: etiket }, ...l.filter((x) => x.url !== u)].slice(0, 60);
      localStorage.setItem("sakai_tarayici_gecmis", JSON.stringify(yeni));
      return yeni;
    });
  }

  function bulCalistir(metin: string, ileri = true, ilk = true) {
    const el = cerceveRef.current;
    if (!el || !chromium) return;
    if (!metin.trim()) {
      el.stopFindInPage?.("clearSelection");
      setBulSonuc(null);
      return;
    }
    el.findInPage?.(metin, { forward: ileri, findNext: ilk ? false : true });
  }

  useEffect(() => {
    setUstHedef(props.aktif === false ? null : document.getElementById("sakai-browser-ust"));
  }, [props.aktif]);

  const girdiRef = useRef<HTMLInputElement | null>(null);
  const cerceveRef = useRef<WebviewEl | null>(null);
  const ilkUrl = useRef(props.url);

  if (!props.url) ilkUrl.current = "";
  else if (!ilkUrl.current) ilkUrl.current = props.url;

  useEffect(() => {
    if (props.aktif === false) return;
    const dinle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        girdiRef.current?.focus();
        girdiRef.current?.select();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setBulAcik(true);
        window.setTimeout(() => {
          bulRef.current?.focus();
          bulRef.current?.select();
        }, 40);
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, [props.aktif]);

  useEffect(() => {
    setAdres(props.url);
  }, [props.url]);

  useEffect(() => {
    const el = cerceveRef.current;
    if (!el || !chromium) return;

    const urlDegisti = (e: Event) => {
      const u = (e as Event & { url?: string }).url ?? el.getURL();
      if (!u) return;
      setAdres(u);
      gecmiseEkle(u, el.getTitle());
      props.onUrl(u, el.getTitle());
    };
    const bulundu = (e: Event) => {
      const d = (e as Event & { result?: { activeMatchOrdinal?: number; matches?: number } }).result;
      if (d) setBulSonuc({ aktif: d.activeMatchOrdinal ?? 0, toplam: d.matches ?? 0 });
    };
    const baslik = () => {
      const u = el.getURL();
      if (u) props.onUrl(u, el.getTitle());
    };
    const basla = () => setYukleniyor(true);
    const bitir = () => {
      setYukleniyor(false);
      setGeri(el.canGoBack());
      setIleri(el.canGoForward());
      el.setZoomFactor?.(Number(localStorage.getItem("sakai_tarayici_zoom") || "1"));
    };

    el.addEventListener("did-start-loading", basla);
    el.addEventListener("did-stop-loading", bitir);
    el.addEventListener("did-navigate", urlDegisti);
    el.addEventListener("did-navigate-in-page", urlDegisti);
    el.addEventListener("page-title-updated", baslik);
    el.addEventListener("dom-ready", bitir);
    el.addEventListener("found-in-page", bulundu);

    return () => {
      el.removeEventListener("did-start-loading", basla);
      el.removeEventListener("did-stop-loading", bitir);
      el.removeEventListener("did-navigate", urlDegisti);
      el.removeEventListener("did-navigate-in-page", urlDegisti);
      el.removeEventListener("page-title-updated", baslik);
      el.removeEventListener("dom-ready", bitir);
      el.removeEventListener("found-in-page", bulundu);
    };
  }, [props.url, chromium, anahtar]);

  useEffect(() => {
    if (!bulAcik) return;
    bulCalistir(bulMetin, true, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bulMetin, bulAcik]);

  function git(ham: string) {
    const u = gez(ham);
    if (!u) return;
    setAdres(u);
    props.onUrl(u);
    setYukleniyor(true);

    if (chromium && cerceveRef.current) {
      cerceveRef.current.loadURL(u);
    } else {
      setAnahtar((k) => k + 1);
    }
  }

  function geriGit() {
    if (chromium) cerceveRef.current?.goBack();
  }

  function ileriGit() {
    if (chromium) cerceveRef.current?.goForward();
  }

  function yenile() {
    if (!props.url) return;
    setYukleniyor(true);
    if (chromium) cerceveRef.current?.reload();
    else setAnahtar((k) => k + 1);
  }

  const guvenli = props.url.startsWith("https://");

  const ustBar = (
    <form
      className="flex w-full min-w-0 items-center gap-0.5"
      onSubmit={(e) => {
        e.preventDefault();
        git(adres);
      }}
    >
      <IconButton
        label={t("browser.home")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        onClick={() => {
          props.onUrl("", "");
          setAdres("");
        }}
      >
        <HomeIcon size="xs" />
      </IconButton>
      <IconButton
        label={t("browser.back")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        disabled={!chromium || !geri}
        onClick={geriGit}
      >
        <ArrowLeftIcon size="xs" />
      </IconButton>
      <IconButton
        label={t("browser.forward")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        disabled={!chromium || !ileri}
        onClick={ileriGit}
      >
        <ArrowRightIcon size="xs" />
      </IconButton>
      {yukleniyor ? (
        <IconButton
          label={t("browser.stop")}
          size="sm"
          variant="ghost"
          className="size-6 shrink-0"
          onClick={() => cerceveRef.current?.stop?.()}
        >
          <XIcon size="xs" />
        </IconButton>
      ) : (
        <IconButton
          label={t("browser.reload")}
          size="sm"
          variant="ghost"
          className="size-6 shrink-0"
          disabled={!props.url}
          onClick={yenile}
        >
          <RotateCwIcon size="xs" />
        </IconButton>
      )}

      <div className="mx-0.5 flex h-6 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-transparent px-1.5 text-faint transition-colors hover:bg-surface-2 focus-within:border-border focus-within:bg-bg-2">
        {props.url && guvenli ? <LockIcon size="xs" /> : <GlobeIcon size="xs" />}
        <input
          ref={girdiRef}
          value={adres}
          spellCheck={false}
          placeholder={t("browser.address")}
          aria-label={t("browser.address")}
          className="min-w-0 flex-1 border-0 bg-transparent font-mono text-[11px] text-text outline-none placeholder:text-faint"
          onChange={(e) => setAdres(e.target.value)}
          onBlur={() => setAdres(props.url || adres)}
        />
      </div>

      <IconButton
        label={t("browser.zoomOut")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        onClick={() => zoomAyarla(zoom - 0.1)}
      >
        <ZoomOutIcon size="xs" />
      </IconButton>
      <button
        type="button"
        title={t("browser.resetZoom")}
        onClick={() => zoomAyarla(1)}
        className="h-6 min-w-9 shrink-0 rounded-md px-1 font-mono text-[10px] tabular-nums text-faint transition-colors hover:bg-surface-2 hover:text-text"
      >
        {Math.round(zoom * 100)}%
      </button>
      <IconButton
        label={t("browser.zoomIn")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        onClick={() => zoomAyarla(zoom + 0.1)}
      >
        <ZoomInIcon size="xs" />
      </IconButton>
      <IconButton
        label={t("browser.find")}
        size="sm"
        variant="ghost"
        className="size-6 shrink-0"
        disabled={!props.url}
        onClick={() => {
          setBulAcik(true);
          window.setTimeout(() => {
            bulRef.current?.focus();
            bulRef.current?.select();
          }, 40);
        }}
      >
        <SearchIcon size="xs" />
      </IconButton>
      <IconButton
        label={props.url && favoriler.some((f) => f.url === props.url) ? t("browser.unfavorite") : t("browser.favorite")}
        size="sm"
        variant="ghost"
        className={`size-6 shrink-0 ${props.url && favoriler.some((f) => f.url === props.url) ? "text-accent" : ""}`}
        disabled={!props.url}
        onClick={favoriDegistir}
      >
        <StarIcon size="xs" />
      </IconButton>
      <a
        className="grid size-6 shrink-0 place-items-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        href={props.url || undefined}
        target="_blank"
        rel="noreferrer"
        title={t("browser.external")}
        aria-label={t("browser.external")}
        onClick={(e) => {
          if (!props.url) e.preventDefault();
        }}
      >
        <ExternalLinkIcon size="xs" />
      </a>
    </form>
  );

  return (
    <div className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
      {ustHedef && createPortal(ustBar, ustHedef)}

      {bulAcik && (
        <div className="absolute right-3 top-2 z-20 flex items-center gap-1 rounded-lg border border-border bg-surface p-1">
          <input
            ref={bulRef}
            value={bulMetin}
            spellCheck={false}
            placeholder={t("browser.findPlaceholder")}
            onChange={(e) => setBulMetin(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setBulAcik(false);
                bulCalistir("", true, true);
              } else if (e.key === "Enter") {
                e.preventDefault();
                bulCalistir(bulMetin, !e.shiftKey, false);
              }
            }}
            className="h-6 w-44 border-0 bg-transparent px-1.5 text-[11.5px] text-text outline-none placeholder:text-faint"
          />
          <span className="min-w-8 text-center font-mono text-[10px] text-faint tabular-nums">
            {bulSonuc ? `${bulSonuc.aktif}/${bulSonuc.toplam}` : "0/0"}
          </span>
          <button
            type="button"
            title={t("browser.findPrev")}
            onClick={() => bulCalistir(bulMetin, false, false)}
            className="grid size-6 place-items-center rounded text-faint hover:bg-surface-2 hover:text-text"
          >
            <ArrowLeftIcon size="xs" />
          </button>
          <button
            type="button"
            title={t("browser.findNext")}
            onClick={() => bulCalistir(bulMetin, true, false)}
            className="grid size-6 place-items-center rounded text-faint hover:bg-surface-2 hover:text-text"
          >
            <ArrowRightIcon size="xs" />
          </button>
          <button
            type="button"
            title={t("action.close")}
            onClick={() => {
              setBulAcik(false);
              bulCalistir("", true, true);
            }}
            className="grid size-6 place-items-center rounded text-faint hover:bg-surface-2 hover:text-text"
          >
            <XIcon size="xs" />
          </button>
        </div>
      )}

      {yukleniyor && props.url && (
        <div className="h-0.5 shrink-0 overflow-hidden bg-surface">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-accent" />
        </div>
      )}

      {props.url ? (
        chromium ? (
          createElement("webview", {
            key: `${anahtar}-${ilkUrl.current}`,
            ref: (el: unknown) => {
              cerceveRef.current = el as WebviewEl | null;
            },
            src: ilkUrl.current,
            allowpopups: "true",
            className: "w-full flex-1 border-0 bg-white-6",
          })
        ) : (
          <iframe
            key={anahtar}
            className="w-full flex-1 border-0 bg-white-6"
            src={props.url}
            title={goster(props.url)}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
            onLoad={() => setYukleniyor(false)}
          />
        )
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-6">
          <div className="mx-auto flex w-full max-w-[680px] flex-col gap-7 py-6">
            <div className="flex flex-col items-center gap-2 text-center">
              <span className="mb-2 grid size-10 place-items-center rounded-xl border border-border bg-surface text-muted">
                <GlobeIcon size="lg" />
              </span>
              <Text as="h3" size="sm" weight="semibold">{t("browser.emptyTitle")}</Text>
              <Text as="p" size="xs" tone="faint" className="leading-relaxed">{t("browser.hint")}</Text>
            </div>

            <section className="flex flex-col gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {t("browser.favorites")}
              </span>
              {favoriler.length === 0 ? (
                <p className="text-[11.5px] text-faint">{t("browser.noFavorites")}</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {favoriler.map((f) => (
                    <button
                      key={f.url}
                      type="button"
                      onClick={() => git(f.url)}
                      className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-left transition-colors hover:border-border-strong"
                    >
                      <StarIcon size="xs" className="shrink-0 text-accent" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] text-text">{f.ad}</span>
                        <span className="block truncate font-mono text-[10px] text-faint">{goster(f.url)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                  {t("browser.history")}
                </span>
                {gecmis.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setGecmis([]);
                      localStorage.removeItem("sakai_tarayici_gecmis");
                    }}
                    className="text-[10.5px] text-faint hover:text-text"
                  >
                    {t("browser.clearHistory")}
                  </button>
                )}
              </div>
              {gecmis.length === 0 ? (
                <p className="text-[11.5px] text-faint">{t("browser.noHistory")}</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border bg-surface">
                  {gecmis.slice(0, 8).map((h) => (
                    <button
                      key={h.url}
                      type="button"
                      onClick={() => git(h.url)}
                      className="flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left transition-colors last:border-b-0 hover:bg-surface-2"
                    >
                      <GlobeIcon size="xs" className="shrink-0 text-faint" />
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">{h.ad}</span>
                      <span className="shrink-0 truncate font-mono text-[9.5px] text-faint">{goster(h.url)}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
