// purposes.tsx - gorev/amac havuzu. chat coklu, gorevler tek model.
import { useEffect, useMemo, useState } from "react";
import { amacApi, type AmacBilgi, type ModelSatir } from "./api";
import { Search } from "./icons";

const GOREVLER = ["embed", "rerank", "safety", "pii", "translate", "decide"] as const;

function gorunen(ref: string): string {
  const i = ref.indexOf("/");
  return i > 0 ? ref.slice(i + 1) : ref;
}

export function PurposesView(props: {
  gateway: string;
  models: ModelSatir[];
  duzenle: boolean;
  t: (k: string) => string;
}) {
  const { t, gateway, duzenle } = props;
  const [cfg, setCfg] = useState<Record<string, { label: string; models: string[] }>>({});
  const [acik, setAcik] = useState(false);
  const [q, setQ] = useState("");
  const [hata, setHata] = useState("");
  const [kaydediyor, setKaydediyor] = useState(false);

  useEffect(() => {
    let iptal = false;
    amacApi
      .get(gateway)
      .then((d: AmacBilgi) => {
        if (!iptal) setCfg(d.purposes ?? {});
      })
      .catch((e: Error) => {
        if (!iptal) setHata(e.message);
      });
    return () => {
      iptal = true;
    };
  }, [gateway]);

  const chat = cfg.chat?.models ?? [];
  const secili = useMemo(() => new Set(chat), [chat]);

  async function kaydet(next: Record<string, { models: string[] }>) {
    setHata("");
    setKaydediyor(true);
    try {
      const r = await amacApi.kaydet(gateway, next);
      setCfg(r.purposes ?? {});
    } catch (e) {
      setHata(`${t("purposes.error")} ${(e as Error).message}`);
    } finally {
      setKaydediyor(false);
    }
  }

  function chatDegistir(ref: string, sec: boolean) {
    const yeni = sec ? [...chat, ref] : chat.filter((x) => x !== ref);
    void kaydet({ ...cfg, chat: { models: yeni } });
  }

  function gorevSec(ad: string, ref: string) {
    void kaydet({ ...cfg, [ad]: { models: ref ? [ref] : [] } });
  }

  const suzulmus = props.models.filter((m) => {
    const s = q.trim().toLowerCase();
    return !s || m.ref.toLowerCase().includes(s);
  });

  return (
    <div className="amac">
      <p className="amac-hint">{t("purposes.hint")}</p>

      <div className="amac-kart">
        <div className="amac-ust">
          <div>
            <b>{t("purposes.chat")}</b>
            <span className="amac-not">
              {chat.length ? `${chat.length} ${t("purposes.selected")}` : t("purposes.all")}
            </span>
          </div>
          {duzenle && (
            <button type="button" className="sayfa-btn" onClick={() => setAcik((v) => !v)}>
              {acik ? t("action.close") : t("purposes.choose")}
            </button>
          )}
        </div>

        {acik && duzenle && (
          <div className="amac-secim">
            <label className="amac-ara">
              <Search size={13} />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("purposes.search")}
                spellCheck={false}
              />
            </label>

            <div className="amac-liste">
              {suzulmus.length === 0 && <div className="amac-bos">{t("purposes.empty")}</div>}
              {suzulmus.map((m) => (
                <label key={m.ref} className="amac-satir">
                  <input
                    type="checkbox"
                    checked={secili.has(m.ref)}
                    disabled={kaydediyor}
                    onChange={(e) => chatDegistir(m.ref, e.target.checked)}
                  />
                  <span className="mono">{m.ref}</span>
                  <span className="chip">{m.provider}</span>
                </label>
              ))}
            </div>

            <div className="amac-alt">
              <span>
                {chat.length ? `${chat.length} ${t("purposes.selected")}` : t("purposes.all")}
              </span>
              <button
                type="button"
                className="sayfa-btn"
                disabled={kaydediyor || chat.length === 0}
                onClick={() => void kaydet({ ...cfg, chat: { models: [] } })}
              >
                {t("purposes.useAll")}
              </button>
            </div>
          </div>
        )}
      </div>

      <p className="amac-hint dar">{t("purposes.taskHint")}</p>
      <div className="amac-gorevler">
        {GOREVLER.map((ad) => {
          const seciliRef = cfg[ad]?.models?.[0] ?? "";
          const ekstra = seciliRef && !props.models.some((m) => m.ref === seciliRef) ? [seciliRef] : [];
          const secenekler = [...props.models.map((m) => m.ref), ...ekstra];
          return (
            <div key={ad} className="amac-gorev">
              <span>{t(`purposes.${ad}`)}</span>
              {duzenle ? (
                <select
                  value={seciliRef}
                  disabled={kaydediyor}
                  onChange={(e) => gorevSec(ad, e.target.value)}
                >
                  <option value="">{t("purposes.default")}</option>
                  {secenekler.map((ref) => (
                    <option key={ref} value={ref}>
                      {gorunen(ref)}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="mono amac-deger">{seciliRef ? gorunen(seciliRef) : t("purposes.default")}</span>
              )}
            </div>
          );
        })}
      </div>

      {hata && <p className="amac-hata">{hata}</p>}
    </div>
  );
}
