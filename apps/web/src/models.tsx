// models.tsx - tum modeller tek panelde
import { useMemo, useState } from "react";
import { havuz, type Level, type ModelSatir, type TiersInfo } from "./api";
import { Check, Search } from "./icons";
import { Btn, Segmented, Switch } from "./ui";
const SIRA: { id: Level; key: string }[] = [
  { id: "low", key: "tier.low" },
  { id: "medium", key: "tier.medium" },
  { id: "high", key: "tier.high" },
];

const BUTCE: { value: "default" | Level; label: string }[] = [
  { value: "default", label: "—" },
  { value: "low", label: "3k" },
  { value: "medium", label: "5k" },
  { value: "high", label: "8k" },
];

function kisa(ref: string): string {
  return ref.replace(/^[^/]+\//, "");
}

function providerOf(ref: string): string {
  return ref.split("/")[0] ?? "";
}

export function ModelsPanel(props: {
  gateway: string;
  onChanged?: () => void;
  models: ModelSatir[];
  off: Record<string, boolean>;
  onOff: (ref: string, off: boolean) => void;
  perModel: Record<string, Level>;
  onEffort: (ref: string, v: Level | "default") => void;
  tiers: TiersInfo | null;
  duzenle: boolean;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [ara, setAra] = useState("");
  const [secili, setSecili] = useState<Set<string>>(new Set());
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
      (m) => m.ref.toLowerCase().includes(q) || (m.tags ?? []).some((x) => x.includes(q)),
    );
  }, [props.models, ara]);

  const mod = props.tiers?.modality;
  const modKartlar: { ad: string; ref?: string }[] = [
    { ad: "image · low", ref: mod?.read?.image?.low },
    { ad: "image · high", ref: mod?.read?.image?.high },
    { ad: "video · low", ref: mod?.read?.video?.low },
    { ad: "video · high", ref: mod?.read?.video?.high },
    { ad: "audio · low", ref: mod?.read?.audio?.low },
    { ad: "audio · high", ref: mod?.read?.audio?.high },
    { ad: "writer", ref: mod?.write },
  ];

  const toplam = props.models.length;
  const acik = props.models.filter((m) => !props.off[m.ref]).length;
  const seciliAdet = secili.size;
  const hepsiSecili = gorunen.length > 0 && gorunen.every((m) => secili.has(m.ref));

  function secim(ref: string) {
    setSecili((s) => {
      const y = new Set(s);
      if (y.has(ref)) y.delete(ref);
      else y.add(ref);
      return y;
    });
  }

  function hepsi() {
    setSecili(hepsiSecili ? new Set() : new Set(gorunen.map((m) => m.ref)));
  }

  function topluKapat(kapali: boolean) {
    for (const r of secili) props.onOff(r, kapali);
  }

  function topluButce(v: Level | "default") {
    for (const r of secili) props.onEffort(r, v);
    setSecili(new Set());
  }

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
          {acik}/{toplam} {t("models.enabled")}
        </span>
        <Btn size="sm" disabled={taraniyor} onClick={() => void yenile()}>
          {taraniyor ? t("models.refreshing") : t("models.refresh")}
        </Btn>
      </div>
      <p className="grup-not">{t("models.autoHint")}</p>
      {taramaNot && <p className="grup-not">{taramaNot}</p>}

      {props.duzenle && (
        <div className="model-arac">
          <label className="model-hepsi">
            <input type="checkbox" checked={hepsiSecili} onChange={hepsi} />
            <span>{t("models.selectAll")}</span>
          </label>

          <span className="esnek" />

          <span className="mono model-secili">
            {seciliAdet} {t("models.selected")}
          </span>

          <Btn
 size="sm"
 disabled={!seciliAdet}
 onClick={() => topluKapat(false)}
          >
            {t("models.turnOn")}
          </Btn>
          <Btn
 size="sm"
 disabled={!seciliAdet}
 onClick={() => topluKapat(true)}
          >
            {t("models.turnOff")}
          </Btn>

          <span className="model-butce-etiket">{t("effort")}</span>
          <Segmented
            size="sm"
            value={"default" as "default" | Level}
            options={BUTCE.map((b) => ({ value: b.value, label: b.label }))}
            onChange={(v) => {
              if (!seciliAdet) return;
              topluButce(v);
            }}
            disabled={!seciliAdet}
          />
          <Btn
 variant="ghost" size="sm"
 disabled={!seciliAdet}
 onClick={() => setSecili(new Set())}
          >
            {t("action.clear")}
          </Btn>
        </div>
      )}

      {!ara && (
        <section className="grup">
          <div className="grup-ust">
            <h3>{t("models.modality")}</h3>
            <span className="chip">auto</span>
          </div>
          <p className="grup-not">{t("models.modalityHint")}</p>
          <div className="mod-izgara">
            {modKartlar.map((k) => (
              <div key={k.ad} className={`mod-satir ${k.ref ? "" : "yok"}`}>
                <span className="mod-ad">{k.ad}</span>
                <span className="mono mod-ref">{k.ref ? kisa(k.ref) : "—"}</span>
                <span className="chip">{k.ref ? providerOf(k.ref) : "none"}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {SIRA.map((g) => {
        const liste = gorunen.filter((m) => m.tier === g.id);
        if (!liste.length) return null;
        const gAcik = liste.filter((m) => !props.off[m.ref]).length;

        return (
          <section key={g.id} className="grup">
            <div className="grup-ust">
              <h3>{t(g.key)}</h3>
              <span className="chip">
                {gAcik}/{liste.length}
              </span>
            </div>
            <div className="mizgara">
              {liste.map((m) => {
                const kapali = !!props.off[m.ref];
                const seciliMi = secili.has(m.ref);
                const butce = props.perModel[m.ref] ?? "default";
                return (
                  <div
                    key={m.ref}
                    className={`mcard ${kapali ? "kapali" : ""} ${
                      props.duzenle ? "secilebilir" : ""
                    } ${seciliMi ? "secili" : ""}`}
                    onClick={props.duzenle ? () => secim(m.ref) : undefined}
                  >
                    <div className="mcard-ust">
                      {props.duzenle && (
                        <span className={`mcard-sec ${seciliMi ? "on" : ""}`}>
                          {seciliMi && <Check size={9} />}
                        </span>
                      )}
                      <span className="mcard-ad" title={m.ref}>
                        {kisa(m.ref)}
                      </span>
                      {props.duzenle && (
                        <span onClick={(e) => e.stopPropagation()}>
                          <Switch
                            checked={!kapali}
                            onChange={(v) => props.onOff(m.ref, !v)}
                            title={m.ref}
                          />
                        </span>
                      )}
                    </div>
                    <div className="mcard-alt">
                      <span className="chip">{m.provider}</span>
                      {(m.tags ?? []).slice(0, 2).map((x) => (
                        <span key={x} className="chip soluk">
                          {x}
                        </span>
                      ))}
                    </div>
                    {props.duzenle && (
                      <div className="mcard-butce" onClick={(e) => e.stopPropagation()}>
                        <span className="etiket">{t("effort")}</span>
                        <Segmented
                          size="sm"
                          value={butce === "default" ? "default" : (butce as Level)}
                          options={[
                            { value: "default" as const, label: t("default") },
                            { value: "low" as const, label: "3k" },
                            { value: "medium" as const, label: "5k" },
                            { value: "high" as const, label: "8k" },
                          ]}
                          onChange={(v) => props.onEffort(m.ref, v)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}

      {!gorunen.length && <div className="bos-mod">{t("models.empty")}</div>}
    </div>
  );
}
