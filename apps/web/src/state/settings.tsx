import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { bridge } from "../bridge/tauri";
import { createTranslator, type Locale, type Translator } from "../i18n";
import type { AppConfig, AppInfo, ThemeId } from "./types";

const DEFAULT_CONFIG: AppConfig = {
  locale: "tr",
  theme: "graphite",
  shell: "pwsh",
  gatewayPort: 8520,
  restoreWindow: true,
};

type SettingsContextValue = {
  config: AppConfig;
  info: AppInfo | null;
  t: Translator;
  setLocale: (locale: Locale) => void;
  setTheme: (theme: ThemeId) => void;
  toggleTheme: () => void;
  updateConfig: (patch: Partial<AppConfig>) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [savedConfig, appInfo] = await Promise.all([bridge.loadConfig(), bridge.appInfo()]);
        if (cancelled) return;
        if (savedConfig) setConfig({ ...DEFAULT_CONFIG, ...savedConfig });
        setInfo(appInfo);
      } catch {
        /* fallback defaults */
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = config.theme;
    document.documentElement.lang = config.locale;
  }, [config.theme, config.locale]);

  useEffect(() => {
    if (!loaded) return;
    void bridge.saveConfig(config).catch(() => {});
  }, [config, loaded]);

  const updateConfig = useCallback((patch: Partial<AppConfig>) => {
    setConfig((current) => ({ ...current, ...patch }));
  }, []);

  const value = useMemo<SettingsContextValue>(() => {
    const t = createTranslator(config.locale);
    return {
      config,
      info,
      t,
      setLocale: (locale) => updateConfig({ locale }),
      setTheme: (theme) => updateConfig({ theme }),
      toggleTheme: () => updateConfig({ theme: config.theme === "graphite" ? "paper" : "graphite" }),
      updateConfig,
    };
  }, [config, info, updateConfig]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside SettingsProvider");
  return ctx;
}
