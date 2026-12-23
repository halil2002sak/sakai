import { Page, Segmented } from "../design/primitives";
import { LOCALES } from "../i18n";
import { useSettings } from "../state/settings";
import type { Locale } from "../i18n";
import type { ThemeId } from "../state/types";
import type { AppProps } from "./types";

export function SettingsApp(_props: AppProps) {
  const { t, config, info, setLocale, setTheme, updateConfig } = useSettings();

  return (
    <Page narrow>
      <header>
        <h1 className="page__title">{t("settings.title")}</h1>
        <p className="page__subtitle">{t("settings.subtitle")}</p>
      </header>

      <section className="settings-grid">
        <div className="section-label">{t("settings.appearance")}</div>
        <div className="card">
          <div className="setting-row">
            <div>
              <div className="setting-row__label">{t("settings.theme")}</div>
              <div className="setting-row__hint">Graphite / Paper</div>
            </div>
            <Segmented<ThemeId>
              value={config.theme}
              options={[
                { value: "graphite", label: t("settings.theme.graphite") },
                { value: "paper", label: t("settings.theme.paper") },
              ]}
              onChange={setTheme}
            />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-row__label">{t("settings.language")}</div>
              <div className="setting-row__hint">Türkçe / English</div>
            </div>
            <Segmented<Locale>
              value={config.locale}
              options={LOCALES.map((locale) => ({ value: locale.value, label: t(locale.labelKey) }))}
              onChange={setLocale}
            />
          </div>
        </div>
      </section>

      <section className="settings-grid">
        <div className="section-label">{t("settings.data")}</div>
        <div className="card">
          <div className="setting-row">
            <div>
              <div className="setting-row__label">{t("settings.dataRoot")}</div>
              <div className="setting-row__hint" style={{ fontFamily: "var(--font-mono)" }}>
                {info?.dataRoot ?? "~/.sakai"}
              </div>
            </div>
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-row__label">{t("settings.shell")}</div>
              <div className="setting-row__hint">pwsh / powershell / cmd / bash</div>
            </div>
            <input
              className="input"
              style={{ width: 160 }}
              value={config.shell}
              onChange={(event) => updateConfig({ shell: event.target.value })}
            />
          </div>
          <div className="setting-row">
            <div>
              <div className="setting-row__label">{t("settings.gatewayPort")}</div>
              <div className="setting-row__hint">127.0.0.1</div>
            </div>
            <input
              className="input"
              type="number"
              style={{ width: 110 }}
              min={1024}
              max={65535}
              value={config.gatewayPort}
              onChange={(event) => {
                const port = Number(event.target.value);
                if (Number.isFinite(port) && port >= 1024 && port <= 65535) updateConfig({ gatewayPort: port });
              }}
            />
          </div>
        </div>
      </section>

      <section className="settings-grid">
        <div className="section-label">{t("settings.about")}</div>
        <div className="card card__pad">
          <div style={{ fontSize: 11.5, color: "var(--muted)", lineHeight: 1.6 }}>{t("settings.aboutText")}</div>
          <div style={{ marginTop: 8, display: "flex", gap: 12, color: "var(--faint)", fontSize: 10.5 }}>
            <span>{t("settings.version")} v{info?.version ?? "2.0.0"}</span>
            <span>MIT License</span>
          </div>
        </div>
      </section>
    </Page>
  );
}
