import { Minus, Plus, Square, X } from "lucide-react";
import { bridge } from "../bridge/tauri";
import { getModule } from "../modules/registry";
import { useSettings } from "../state/settings";
import { shellStore, useShellState } from "../state/shellStore";
import type { WorkbenchTab } from "../state/types";

function tabTitle(tab: WorkbenchTab, t: (key: string) => string): string {
  const pane = tab.layout.type === "leaf" ? tab.layout.pane : null;
  const active = pane?.tabs.find((item) => item.id === pane.activeTabId) ?? pane?.tabs[0];
  const module = active ? getModule(active.app) : undefined;
  return module ? t(module.titleKey) : t("shell.newTab");
}

export function TopBar() {
  const { t } = useSettings();
  const state = useShellState();
  const workspace = state.workspaces.find((ws) => ws.id === state.activeWorkspaceId) ?? state.workspaces[0]!;

  return (
    <header className="topbar" data-tauri-drag-region>
      <div className="topbar__drag" data-tauri-drag-region />
      <div className="topbar__tabstrip">
        {workspace.tabs.map((tab) => {
          const active = tab.id === workspace.activeTabId;
          return (
            <div
              key={tab.id}
              role="tab"
              tabIndex={0}
              aria-selected={active}
              className="topbar__tab"
              data-active={active ? "true" : undefined}
              title={tabTitle(tab, t)}
              onClick={() => shellStore.selectTab(workspace.id, tab.id)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") shellStore.selectTab(workspace.id, tab.id);
              }}
            >
              <span className="topbar__tab-label">{tabTitle(tab, t)}</span>
              {workspace.tabs.length > 1 && (
                <button
                  type="button"
                  className="topbar__tab-close"
                  title={t("shell.tab.close")}
                  aria-label={t("shell.tab.close")}
                  onClick={(event) => {
                    event.stopPropagation();
                    shellStore.closeTab(workspace.id, tab.id);
                  }}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          className="topbar__add"
          title={t("shell.newTab")}
          aria-label={t("shell.newTab")}
          onClick={() => shellStore.addTab(workspace.id)}
        >
          <Plus size={14} />
        </button>
      </div>

      <div className="topbar__drag" data-tauri-drag-region />

      <div className="window-controls">
        <button
          type="button"
          className="window-control"
          title={t("shell.window.minimize")}
          aria-label={t("shell.window.minimize")}
          onClick={() => void bridge.minimize()}
        >
          <Minus size={13} />
        </button>
        <button
          type="button"
          className="window-control"
          title={t("shell.window.maximize")}
          aria-label={t("shell.window.maximize")}
          onClick={() => void bridge.toggleMaximize()}
        >
          <Square size={11} />
        </button>
        <button
          type="button"
          className="window-control"
          data-danger="true"
          title={t("shell.window.close")}
          aria-label={t("shell.window.close")}
          onClick={() => void bridge.close()}
        >
          <X size={13} />
        </button>
      </div>
    </header>
  );
}
