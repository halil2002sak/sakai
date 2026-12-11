// models.tsx - tum modeller tek panelde
import { useMemo, useState } from "react";
import type { Level, ModelSatir, TiersInfo } from "./api";
import { Search } from "./icons";
import { Segmented, Switch } from "./ui";

const SIRA: { id: Level; key: string }[] = [
  { id: "low", key: "tier.low" },
  { id: "medium", key: "tier.medium" },
  { id: "high", key: "tier.high" },
];

function kisa(ref: string): string {
  return ref.replace(/^[^/]+\//, "");
}

function providerOf(ref: string): string {
  return ref.split("/")[0] ?? "";
}

export function ModelsPanel(props: {
  models: ModelSatir[];
  off: Record<string, boolean>;
  onOff: (ref: string, off: boolean) => void;
  perModel: Record<string, Level>;
  onEffort: (ref: string, v: Level | "default") => void;
  tiers: TiersInfo | null;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [ara, setAra] = useState("");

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
      </div>

      {!ara && (
        <section className="grup">
          <div className="grup-ust">
            <h3>{t("models.modality")}</h3>
            <span className="chip">auto</span>
          </div>
          <p className="grup-not">{t("models.modalityHint")}</p>
          <div className="mizgara mizgara-mod">
            {modKartlar.map((k) => (
              <div key={k.ad} className={`mcard mod ${k.ref ? "" : "yok"}`}>
                <div className="mcard-ust">
                  <span className="mcard-ad">{k.ad}</span>
                </div>
                <div className="mcard-alt">
                  <span className="mono kucuk">{k.ref ? kisa(k.ref) : "—"}</span>
                  <span className="chip">{k.ref ? providerOf(k.ref) : "none"}</span>
                </div>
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
                const secili = props.perModel[m.ref] ?? "default";
                return (
                  <div key={m.ref} className={`mcard ${kapali ? "kapali" : ""}`}>
                    <div className="mcard-ust">
                      <span className="mcard-ad" title={m.ref}>
                        {kisa(m.ref)}
                      </span>
                      <Switch
                        checked={!kapali}
                        onChange={(v) => props.onOff(m.ref, !v)}
                        title={m.ref}
                      />
                    </div>
                    <div className="mcard-alt">
                      <span className="chip">{m.provider}</span>
                      {(m.tags ?? []).slice(0, 2).map((x) => (
                        <span key={x} className="chip soluk">
                          {x}
                        </span>
                      ))}
                    </div>
                    <div className="mcard-butce">
                      <span className="etiket">{t("effort")}</span>
                      <Segmented
                        size="sm"
                        value={secili === "default" ? "default" : (secili as Level)}
                        options={[
                          { value: "default" as const, label: t("default") },
                          { value: "low" as const, label: "3k" },
                          { value: "medium" as const, label: "5k" },
                          { value: "high" as const, label: "8k" },
                        ]}
                        onChange={(v) => props.onEffort(m.ref, v)}
                      />
                    </div>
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
