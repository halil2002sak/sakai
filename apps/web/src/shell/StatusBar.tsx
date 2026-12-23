import { getModule } from "../modules/registry";
import { firstPane, listPanes } from "../state/tree";
import { useSettings } from "../state/settings";
import { useShellState } from "../state/shellStore";

export function StatusBar() {
  const { t, info, config } = useSettings();
  const state = useShellState();
  const workspace = state.workspaces.find((ws) => ws.id === state.activeWorkspaceId) ?? state.workspaces[0]!;
  const tab = workspace.tabs.find((item) => item.id === workspace.activeTabId) ?? workspace.tabs[0]!;
  const pane = firstPane(tab.layout);
  const active = pane.tabs.find((item) => item.id === pane.activeTabId) ?? pane.tabs[0];
  const module = active ? getModule(active.app) : undefined;
  const paneCount = listPanes(tab.layout).length;

  return (
    <footer className="statusbar">
      <span className="statusbar__item">
        <span className="statusbar__dot" />
        {workspace.name}
      </span>
      <span className="statusbar__sep" />
      <span className="statusbar__item" style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>
        {module ? t(module.titleKey) : "—"}
      </span>
      <span className="statusbar__sep" />
      <span className="statusbar__item">
        {paneCount} {t("status.pane")}
      </span>
      <span className="statusbar__spacer" />
      <span className="statusbar__item">{config.theme}</span>
      <span className="statusbar__sep" />
      <span className="statusbar__item">{config.locale.toUpperCase()}</span>
      <span className="statusbar__sep" />
      <span className="statusbar__item">v{info?.version ?? "2.0.0"}</span>
    </footer>
  );
}
