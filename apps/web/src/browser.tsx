// browser.tsx - gercek chromium gorunumu (Electron webview), tarayicida iframe yedegi
import { createElement, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  GlobeIcon,
  IconButton,
  LockIcon,
  RotateCwIcon,
  Text,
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
};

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
      props.onUrl(u, el.getTitle());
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
    };

    el.addEventListener("did-start-loading", basla);
    el.addEventListener("did-stop-loading", bitir);
    el.addEventListener("did-navigate", urlDegisti);
    el.addEventListener("did-navigate-in-page", urlDegisti);
    el.addEventListener("page-title-updated", baslik);
    el.addEventListener("dom-ready", bitir);

    return () => {
      el.removeEventListener("did-start-loading", basla);
      el.removeEventListener("did-stop-loading", bitir);
      el.removeEventListener("did-navigate", urlDegisti);
      el.removeEventListener("did-navigate-in-page", urlDegisti);
      el.removeEventListener("page-title-updated", baslik);
      el.removeEventListener("dom-ready", bitir);
    };
  }, [props.url, chromium, anahtar]);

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
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
      {ustHedef && createPortal(ustBar, ustHedef)}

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
        <div className="grid flex-1 place-items-center p-6">
          <div className="flex max-w-[380px] flex-col items-center gap-2 text-center">
            <span className="mb-2 grid size-10 place-items-center rounded-xl border border-border bg-surface text-muted">
              <GlobeIcon size="lg" />
            </span>
            <Text as="h3" size="sm" weight="semibold">{t("browser.emptyTitle")}</Text>
            <Text as="p" size="xs" tone="faint" className="leading-relaxed">{t("browser.hint")}</Text>
          </div>
        </div>
      )}
    </div>
  );
}
