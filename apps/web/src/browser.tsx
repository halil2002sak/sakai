// browser.tsx - ufak tarayici sekmesi
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, Globe, Lock, RotateCw } from "./icons";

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
  onUrl: (v: string) => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adres, setAdres] = useState(props.url);
  const [gecmis, setGecmis] = useState<string[]>(props.url ? [props.url] : []);
  const [konum, setKonum] = useState(props.url ? 0 : -1);
  const [anahtar, setAnahtar] = useState(0);
  const [yukleniyor, setYukleniyor] = useState(false);

  const girdiRef = useRef<HTMLInputElement | null>(null);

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

  function ac(u: string, kaydet: boolean) {
    if (!u) return;
    setAdres(u);
    setYukleniyor(true);
    setAnahtar((k) => k + 1);
    props.onUrl(u);

    if (!kaydet) return;
    const yeni = [...gecmis.slice(0, konum + 1), u];
    setGecmis(yeni);
    setKonum(yeni.length - 1);
  }

  function git() {
    ac(gez(adres), true);
  }

  function geri() {
    if (konum <= 0) return;
    const i = konum - 1;
    setKonum(i);
    ac(gecmis[i]!, false);
  }

  function ileri() {
    if (konum >= gecmis.length - 1) return;
    const i = konum + 1;
    setKonum(i);
    ac(gecmis[i]!, false);
  }

  function yenile() {
    if (!props.url) return;
    setYukleniyor(true);
    setAnahtar((k) => k + 1);
  }

  const guvenli = props.url.startsWith("https://");

  return (
    <div className="tarayici">
      <form
        className="tarayici-bar"
        onSubmit={(e) => {
          e.preventDefault();
          git();
        }}
      >
        <button
          type="button"
          className="tarayici-btn"
          title={t("browser.back")}
          disabled={konum <= 0}
          onClick={geri}
        >
          <ArrowLeft />
        </button>
        <button
          type="button"
          className="tarayici-btn"
          title={t("browser.forward")}
          disabled={konum >= gecmis.length - 1}
          onClick={ileri}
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
        <iframe
          key={anahtar}
          className="tarayici-cerceve"
          src={props.url}
          title={goster(props.url)}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          referrerPolicy="no-referrer"
          onLoad={() => setYukleniyor(false)}
        />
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
