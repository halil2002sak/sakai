import { useEffect, useState } from "react";
import { bridge, type CaptureState } from "../bridge/tauri";
import { shellStore, useShellState } from "../state/shellStore";
import { CommandPalette } from "./CommandPalette";
import { PaneTree } from "./PaneTree";
import { Rail } from "./Rail";
import { StatusBar } from "./StatusBar";
import { TopBar } from "./TopBar";

export function AppShell() {
  const state = useShellState();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [capture, setCapture] = useState<CaptureState | null>(null);

  useEffect(() => {
    void shellStore.hydrate();
    void bridge.capture.state().then(setCapture).catch(() => {});
    let dispose: (() => void) | null = null;
    let cancelled = false;
    void bridge.capture.onState(setCapture).then((off) => {
      if (cancelled) off();
      else dispose = off;
    });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      } else if (event.key === "Escape") {
        setPaletteOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const workspace = state.workspaces.find((ws) => ws.id === state.activeWorkspaceId) ?? state.workspaces[0]!;
  const tab = workspace.tabs.find((item) => item.id === workspace.activeTabId) ?? workspace.tabs[0]!;

  return (
    <div className="shell">
      <Rail onOpenPalette={() => setPaletteOpen(true)} />
      <div className="shell__main">
        <TopBar />
        <main className="workspace">
          <div className="pane-tree">
            <PaneTree
              key={`${workspace.id}:${tab.id}`}
              workspaceId={workspace.id}
              tabId={tab.id}
              node={tab.layout}
              canClosePane={false}
            />
          </div>
        </main>
        <StatusBar capture={capture} />
      </div>
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
