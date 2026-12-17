// themes.tsx - tema secimi ve renk duzenleyici.
import { useState } from "react";
import { Switch } from "./ui";
import { TEMA_RENKLERI, temaUret, griPalet, tonPaleti, type Tema } from "./theme";

function onizleme(t: Tema) {
  return (
    <span className="tema-onizleme" style={{ background: t.colors.bg, borderColor: t.colors.line }}>
      <span className="t-panel" style={{ background: t.colors.panel }} />
      <span className="t-text" style={{ background: t.colors.text }} />
      <span className="t-muted" style={{ background: t.colors.muted }} />
      <span className="t-accent" style={{ background: t.colors.accent }} />
    </span>
  );
}

function Uretici({ onKaydet, t }: { onKaydet: (t: Tema) => void; t: (k: string) => string }) {
  const [taban, setTaban] = useState("#c8443c");
  const [koyu, setKoyu] = useState(true);
  const ton = tonPaleti(taban, 8), gri = griPalet(8);
  return (
    <div className="tema-uretici">
      <div className="tema-uretici-ust">
        <span className="tema-uretici-ad">{t("theme.generate")}</span>
        <input type="color" value={taban} onChange={(e) => setTaban(e.target.value)} title={t("theme.baseColor")} />
        <label className="tema-koyu"><Switch checked={koyu} onChange={setKoyu} />{t("theme.dark")}</label>
        <button type="button" className="sayfa-btn" onClick={() => onKaydet(temaUret(`${t("theme.custom")} ${taban.slice(1)}`, taban, koyu))}>
          {t("theme.generateAction")}
        </button>
      </div>
      <div className="tema-ton-seridi" title="8 ton (koyu → açık)">
        {ton.map((c, i) => <span key={i} style={{ background: c }} title={c} />)}
        {gri.map((c, i) => <span key={`g${i}`} style={{ background: c }} title={c} />)}
      </div>
    </div>
  );
}

export function ThemesView(props: {
  temalar: Tema[];
  aktifId: string;
  duzenle: boolean;
  onSec: (id: string) => void;
  onKaydet: (t: Tema) => void;
  onSil: (id: string) => void;
  t: (k: string) => string;
}) {
  const { t, duzenle, aktifId } = props;
  const [duzenlenen, setDuzenlenen] = useState<string | null>(null);

  const secili = duzenlenen ? props.temalar.find((x) => x.id === duzenlenen) : undefined;

  function yeni() {
    const kaynak = props.temalar.find((x) => x.id === aktifId) ?? props.temalar[0]!;
    const n = props.temalar.filter((x) => x.id.startsWith("t-")).length + 1;
    const tema: Tema = {
      id: `t-${Date.now().toString(36)}`,
      ad: `Custom ${n}`,
      dark: kaynak.dark,
      colors: { ...kaynak.colors },
    };
    props.onKaydet(tema);
    setDuzenlenen(tema.id);
  }

  return (
    <div className="tema">
      <div className="tema-izgara">
        {props.temalar.map((tema) => (
          <div key={tema.id} className={`tema-kart ${tema.id === aktifId ? "on" : ""}`}>
            <button type="button" className="tema-sec" onClick={() => props.onSec(tema.id)}>
              {onizleme(tema)}
              <span className="tema-ad">{tema.ad}</span>
              <span className="tema-tur">{tema.dark ? t("theme.dark") : t("theme.light")}</span>
            </button>
            {duzenle && tema.id.startsWith("t-") && (
              <div className="tema-eylem">
                <button type="button" onClick={() => setDuzenlenen(tema.id)}>
                  {t("theme.edit")}
                </button>
                <button type="button" className="tehlike" onClick={() => props.onSil(tema.id)}>
                  {t("theme.delete")}
                </button>
              </div>
            )}
          </div>
        ))}

        {duzenle && (
          <button type="button" className="tema-yeni" onClick={yeni}>
            + {t("theme.new")}
          </button>
        )}
      </div>

      <Uretici onKaydet={props.onKaydet} t={t} />

      {secili && (
        <div className="tema-editor">
          <div className="tema-editor-ust">
            <input
              className="girdi"
              value={secili.ad}
              spellCheck={false}
              onChange={(e) => props.onKaydet({ ...secili, ad: e.target.value })}
            />
            <span className="tema-koyu">
              <Switch
                checked={secili.dark}
                onChange={(v) => props.onKaydet({ ...secili, dark: v })}
              />
              {t("theme.dark")}
            </span>
            <button type="button" className="sayfa-btn" onClick={() => setDuzenlenen(null)}>
              {t("action.close")}
            </button>
          </div>

          <div className="tema-renkler">
            {TEMA_RENKLERI.map((k) => (
              <label key={k} className="tema-renk">
                <input
                  type="color"
                  value={secili.colors[k]}
                  onChange={(e) =>
                    props.onKaydet({
                      ...secili,
                      colors: { ...secili.colors, [k]: e.target.value },
                    })
                  }
                />
                <span>{k}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
