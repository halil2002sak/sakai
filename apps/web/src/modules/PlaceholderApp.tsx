import type { AppProps } from "./types";
import type { AppModuleDef } from "./types";
import { useSettings } from "../state/settings";

export function PlaceholderApp({ module }: AppProps & { module: AppModuleDef }) {
  const { t } = useSettings();
  const Icon = module.icon;
  return (
    <div className="placeholder">
      <span className="placeholder__icon">
        <Icon size={19} />
      </span>
      <div className="placeholder__title">{t("placeholder.title")}</div>
      <div className="placeholder__text">
        <strong style={{ color: "var(--muted)", fontWeight: 500 }}>{t(module.titleKey)}</strong> — {t(module.descriptionKey)}
        <br />
        {t("placeholder.text")}
      </div>
    </div>
  );
}
