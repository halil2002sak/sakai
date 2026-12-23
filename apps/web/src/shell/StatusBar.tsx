import { useEffect, useState } from "react";
import type { CaptureState } from "../bridge/tauri";
import { getModule } from "../modules/registry";
import { firstPane, listPanes } from "../state/tree";
import { useSettings } from "../state/settings";
import { useShellState } from "../state/shellStore";

function CaptureTimer({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);
  const total = Math.max(0, Math.floor((now - startedAt) / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return (
    <span style={{ fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" }}>
      {mm}:{ss}
    </span>
  );
}

export function StatusBar({ capture }: { capture: CaptureState | null }) {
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
      {capture?.active && (
        <>
          <span className="statusbar__item">
            <span
              className="statusbar__dot"
              style={{ background: capture.mode === "stream" ? "var(--bad)" : "var(--accent)" }}
            />
            {capture.mode === "stream" ? t("capture.live") : t("capture.recording")}
            <CaptureTimer startedAt={capture.startedAt} />
          </span>
          <span className="statusbar__sep" />
        </>
      )}
      <span className="statusbar__item">{config.theme}</span>
      <span className="statusbar__sep" />
      <span className="statusbar__item">{config.locale.toUpperCase()}</span>
      <span className="statusbar__sep" />
      <span className="statusbar__item">v{info?.version ?? "2.0.0"}</span>
    </footer>
  );
}
