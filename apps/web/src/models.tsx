// models.tsx - sade model listesi: tek aktif model (veya auto) + saglayicidan yenile
import { useMemo, useState } from "react";
import { havuz, type ModelSatir } from "./api";
import { Check, Search } from "./icons";
import { Btn } from "./ui";

export function ModelsPanel(props: {
  gateway: string;
  onChanged?: () => void;
  models: ModelSatir[];
  model: string;
  onModel: (ref: string) => void;
  duzenle: boolean;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [ara, setAra] = useState("");
  const [taraniyor, setTaraniyor] = useState(false);
  const [taramaNot, setTaramaNot] = useState("");

  async function yenile() {
    if (taraniyor) return;
    setTaraniyor(true);
    setTaramaNot("");
    try {
      const r = await havuz.yenile(props.gateway);
      const hatalar = (r.providers ?? []).filter((p) => p.error).map((p) => `${p.id}: ${p.error}`);
      setTaramaNot(
        `${r.count} ${t("models.refreshed")}` +
          (hatalar.length ? ` · ${t("models.refreshErrors")}: ${hatalar.join("; ")}` : ""),
      );
      props.onChanged?.();
    } catch (e) {
      setTaramaNot(`${t("msg.error")}: ${(e as Error).message}`);
    }
    setTaraniyor(false);
  }

  const gorunen = useMemo(() => {
    const q = ara.trim().toLowerCase();
    if (!q) return props.models;
    return props.models.filter(
      (m) =>
        m.ref.toLowerCase().includes(q) ||
        (m.tags ?? []).some((x) => x.includes(q)) ||
        (m.caps ?? []).some((x) => x.includes(q)),
    );
  }, [props.models, ara]);

  return (
    <div className="modeller">
      <div className="ara-kutu">
        <Search />
        <input
          value={ara}
          onChange={(e) => setAra(e.target.value)}
          placeholder={t("models.search")}
          spellCheck={false}
        />
        <span className="ara-sayi">
          {props.models.length} {t("models.total")}
        </span>
      </div>

      <div className="model-ust">
        <p className="grup-not">{t("models.hint")}</p>
        <Btn variant="default" size="sm" onClick={() => void yenile()} disabled={taraniyor}>
          {taraniyor ? t("models.refreshing") : t("models.refresh")}
        </Btn>
      </div>
      {taramaNot && <p className="grup-not">{taramaNot}</p>}

      <div className="model-liste">
        <button
          type="button"
          className={`model-satir ${props.model === "auto" ? "on" : ""}`}
          onClick={() => props.onModel("auto")}
        >
          <span className="model-sec">{props.model === "auto" && <Check size={12} />}</span>
          <span className="model-ad">
            <b>{t("models.auto")}</b>
            <small>{t("models.autoHint")}</small>
          </span>
        </button>

        {gorunen.map((m) => {
          const secili = props.model === m.ref;
          const etiketler = [
            ...new Set([
              m.provider,
              ...(m.tags ?? []),
              ...(m.caps ?? []).filter((c) => c !== "text" && c !== "stream"),
              ...(m.limits?.context ? [`${Math.round(m.limits.context / 1024)}k ctx`] : []),
            ]),
          ];
          return (
            <button
              key={m.ref}
              type="button"
              className={`model-satir ${secili ? "on" : ""}`}
              onClick={() => props.onModel(m.ref)}
              title={m.ref}
            >
              <span className="model-sec">{secili && <Check size={12} />}</span>
              <span className="model-ad">
                <b>{m.ref}</b>
                <small>{etiketler.join(" · ")}</small>
              </span>
            </button>
          );
        })}
      </div>

      {!gorunen.length && <div className="bos-mod">{t("models.empty")}</div>}
    </div>
  );
}
