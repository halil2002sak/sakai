// browser.tsx - ufak tarayici sekmesi
import { useEffect, useState } from "react";

export function BrowserView(props: {
  url: string;
  onUrl: (v: string) => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [adres, setAdres] = useState(props.url);

  useEffect(() => setAdres(props.url), [props.url]);

  function git() {
    const v = adres.trim();
    if (!v) return;
    const u = /^https?:\/\//.test(v) ? v : `https://${v}`;
    setAdres(u);
    props.onUrl(u);
  }

  return (
    <div className="tarayici">
      <form
        className="tarayici-bar"
        onSubmit={(e) => {
          e.preventDefault();
          git();
        }}
      >
        <input
          value={adres}
          spellCheck={false}
          placeholder="https://example.com"
          onChange={(e) => setAdres(e.target.value)}
        />
        <button type="submit">{t("browser.go")}</button>
        {props.url && (
          <a className="tarayici-dis" href={props.url} target="_blank" rel="noreferrer">
            {t("browser.external")}
          </a>
        )}
      </form>

      {props.url ? (
        <iframe
          className="tarayici-cerceve"
          src={props.url}
          title="browser"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
          referrerPolicy="no-referrer"
        />
      ) : (
        <div className="tarayici-bos">{t("browser.hint")}</div>
      )}
    </div>
  );
}
