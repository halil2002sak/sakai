// browser.tsx - gercek chromium gorunumu (Electron webview), tarayicida iframe yedegi
import { createElement, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Globe, Lock, RotateCw } from "./icons";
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
}) {
  const { t } = props;
  const chromium = Boolean(winApi());

  const [adres, setAdres] = useState(props.url);
  const [geri, setGeri] = useState(false);
  const [ileri, setIleri] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(false);
  const [anahtar, setAnahtar] = useState(0);

  const girdiRef = useRef<HTMLInputElement | null>(null);
  const cerceveRef = useRef<WebviewEl | null>(null);
  const ilkUrl = useRef(props.url);

  if (!props.url) ilkUrl.current = "";
  else if (!ilkUrl.current) ilkUrl.current = props.url;

  useEffect(() => {
    const dinle = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        e.preventDefault();
        girdiRef.current?.focus();
        girdiRef.current?.select();
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
  }, []);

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

  return (
    <div className="tarayici">
      <form
        className="tarayici-bar"
        onSubmit={(e) => {
          e.preventDefault();
          git(adres);
        }}
      >
        <button
          type="button"
          className="tarayici-btn"
          title={t("browser.back")}
          disabled={!chromium || !geri}
          onClick={geriGit}
        >
          <ArrowLeft />
        </button>
        <button
          type="button"
          className="tarayici-btn"
          title={t("browser.forward")}
          disabled={!chromium || !ileri}
          onClick={ileriGit}
        >
          <ArrowRight />
        </button>
        <button
          type="button"
          className="tarayici-btn"
          title={t("browser.reload")}
          disabled={!props.url}
          onClick={yenile}
        >
          <RotateCw size={14} />
        </button>

        <div className="tarayici-adres">
          {props.url && guvenli ? <Lock size={12} /> : <Globe size={12} />}
          <input
            ref={girdiRef}
            value={adres}
            spellCheck={false}
            placeholder={t("browser.address")}
            aria-label={t("browser.address")}
            onChange={(e) => setAdres(e.target.value)}
            onBlur={() => setAdres(props.url || adres)}
          />
        </div>

        <a
          className="tarayici-btn"
          href={props.url || undefined}
          target="_blank"
          rel="noreferrer"
          title={t("browser.external")}
          aria-label={t("browser.external")}
          onClick={(e) => {
            if (!props.url) e.preventDefault();
          }}
        >
          <ExternalLink size={14} />
        </a>
      </form>

      <div className={`tarayici-yuk ${yukleniyor && props.url ? "acik" : ""}`} />

      {props.url ? (
        chromium ? (
          createElement("webview", {
            key: `${anahtar}-${ilkUrl.current}`,
            ref: (el: unknown) => {
              cerceveRef.current = el as WebviewEl | null;
            },
            src: ilkUrl.current,
            allowpopups: "true",
            className: "tarayici-cerceve",
          })
        ) : (
          <iframe
            key={anahtar}
            className="tarayici-cerceve"
            src={props.url}
            title={goster(props.url)}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
            onLoad={() => setYukleniyor(false)}
          />
        )
      ) : (
        <div className="tarayici-bos">
          <div className="tarayici-bos-kart">
            <span className="tarayici-bos-ikon">
              <Globe size={22} />
            </span>
            <h3>{t("browser.emptyTitle")}</h3>
            <p>{t("browser.hint")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
