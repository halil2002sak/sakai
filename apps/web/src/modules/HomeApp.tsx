import { House } from "lucide-react";
import { useSettings } from "../state/settings";
import { shellStore, useShellState } from "../state/shellStore";
import type { AppProps } from "./types";
import { APP_MODULES } from "./registry";

function greetingKey(): string {
  const hour = new Date().getHours();
  if (hour < 6) return "home.greeting.night";
  if (hour < 12) return "home.greeting.morning";
  if (hour < 18) return "home.greeting.afternoon";
  if (hour < 23) return "home.greeting.evening";
  return "home.greeting.night";
}

export function HomeApp({ workspaceId, tabId, paneId }: AppProps) {
  const { t, info } = useSettings();
  const state = useShellState();
  const workspace = state.workspaces.find((ws) => ws.id === workspaceId);

  const openApp = (appId: string) => {
    shellStore.openApp(workspaceId, tabId, paneId, appId);
  };

  return (
    <div className="scroll">
      <div className="page">
        <header style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div
            style={{
              display: "grid",
              width: 44,
              height: 44,
              placeItems: "center",
              border: "1px solid var(--border)",
              borderRadius: 12,
              background: "var(--surface)",
              color: "var(--text)",
              flexShrink: 0,
            }}
          >
            <House size={22} />
          </div>
          <div style={{ minWidth: 0 }}>
            <h1 className="page__title">{t(greetingKey())}</h1>
            <p className="page__subtitle">{t("home.subtitle")}</p>
          </div>
        </header>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 8 }}>
          <div className="card card__pad">
            <div className="section-label">{t("home.workspace")}</div>
            <div style={{ marginTop: 6, fontSize: 13, fontWeight: 600 }}>{workspace?.name ?? "—"}</div>
            <div style={{ marginTop: 3, color: "var(--faint)", fontSize: 10.5 }}>
              {workspace?.tabs.length ?? 0} tab · {state.workspaces.length} workspace
            </div>
          </div>
          <div className="card card__pad">
            <div className="section-label">{t("home.version")}</div>
            <div style={{ marginTop: 6, fontSize: 13, fontWeight: 600 }}>v{info?.version ?? "2.0.0"}</div>
            <div style={{ marginTop: 3, color: "var(--faint)", fontSize: 10.5 }}>Tauri 2 · Rust · React</div>
          </div>
        </div>

        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="section-label">{t("home.launch")}</div>
          <div className="launcher-grid">
            {APP_MODULES.filter((module) => module.id !== "home").map((module) => {
              const Icon = module.icon;
              return (
                <button key={module.id} type="button" className="launcher-card" onClick={() => openApp(module.id)}>
                  <span className="launcher-card__icon">
                    <Icon size={15} />
                  </span>
                  <span style={{ minWidth: 0 }}>
                    <span className="launcher-card__title" style={{ display: "block" }}>
                      {t(module.titleKey)}
                    </span>
                    <span className="launcher-card__desc" style={{ display: "block" }}>
                      {t(module.descriptionKey)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
