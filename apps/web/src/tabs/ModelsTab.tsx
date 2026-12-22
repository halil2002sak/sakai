// tabs/ModelsTab.tsx - model yonetimi: baglantilar, modeller, yerel motor.
import { useState } from "react";
import type { ModelSatir } from "../api";
import { ConnectionsView } from "../connections";
import { EnginePanel } from "../engine";
import { ModelsPanel } from "../models";
import { Bolum, Sayfa } from "../layout";
import { Segmented } from "../ui";

type Alt = "connections" | "models" | "engine";

export function ModelsTab(props: {
  gateway: string;
  modeller: ModelSatir[];
  model: string;
  onModel: (ref: string) => void;
  onChanged: () => void;
  t: (k: string) => string;
}) {
  const { t } = props;
  const [alt, setAlt] = useState<Alt>("models");
  return (
    <Sayfa genis>
      <Bolum
        baslik={t("modelsTab.title")}
        aciklama={t("modelsTab.hint")}
        sag={
          <Segmented
            size="sm"
            value={alt}
            options={[
              { value: "models", label: t("models.title") },
              { value: "connections", label: t("connections.title") },
              { value: "engine", label: t("engine.title") },
            ]}
            onChange={setAlt}
          />
        }
      >
        {alt === "models" && (
          <ModelsPanel
            gateway={props.gateway}
            onChanged={props.onChanged}
            models={props.modeller}
            model={props.model}
            onModel={props.onModel}
            duzenle
            t={t}
          />
        )}
        {alt === "connections" && (
          <ConnectionsView gateway={props.gateway} onChanged={props.onChanged} duzenle t={t} />
        )}
        {alt === "engine" && <EnginePanel gateway={props.gateway} onChanged={props.onChanged} t={t} />}
      </Bolum>
    </Sayfa>
  );
}
