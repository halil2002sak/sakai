import { useSyncExternalStore } from "react";
import { bridge } from "../bridge/tauri";
import { clampRatio, firstPane, listPanes, mapPane, removePaneNode, splitPaneNode } from "./tree";
import type { AppState, Pane, PaneNode, PaneTab, SplitDirection, WorkbenchTab, Workspace } from "./types";

const STORAGE_VERSION = 1;

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function createPaneTab(app = "home", payload: Record<string, unknown> = {}): PaneTab {
  return { id: newId("pt"), app, payload };
}

function createPane(app = "home"): Pane {
  const tab = createPaneTab(app);
  return { id: newId("pane"), tabs: [tab], activeTabId: tab.id };
}

function createWorkbenchTab(app = "home"): WorkbenchTab {
  return {
    id: newId("tab"),
    title: app,
    icon: app,
    layout: { type: "leaf", pane: createPane(app) },
  };
}

export function createDefaultState(): AppState {
  const tab = createWorkbenchTab("home");
  const workspace: Workspace = {
    id: newId("ws"),
    name: "Genel",
    tabs: [tab],
    activeTabId: tab.id,
  };
  return { version: STORAGE_VERSION, activeWorkspaceId: workspace.id, workspaces: [workspace] };
}

function isValidState(value: unknown): value is AppState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<AppState>;
  return Array.isArray(state.workspaces) && state.workspaces.length > 0;
}

class ShellStore {
  private state: AppState = createDefaultState();
  private listeners = new Set<() => void>();
  private hydrated = false;
  private saveTimer: number | null = null;

  getState = (): AppState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  private setState(next: AppState): void {
    this.state = next;
    this.emit();
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (!this.hydrated) return;
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void bridge.saveState(this.state).catch(() => {});
    }, 250);
  }

  async hydrate(): Promise<void> {
    try {
      const saved = await bridge.loadState();
      if (isValidState(saved)) {
        this.state = saved;
        this.emit();
      }
    } finally {
      this.hydrated = true;
    }
  }

  private updateWorkspace(workspaceId: string, update: (workspace: Workspace) => Workspace): void {
    const workspaces = this.state.workspaces.map((ws) => (ws.id === workspaceId ? update(ws) : ws));
    this.setState({ ...this.state, workspaces });
  }

  private updateTab(workspaceId: string, tabId: string, update: (tab: WorkbenchTab) => WorkbenchTab): void {
    this.updateWorkspace(workspaceId, (ws) => ({
      ...ws,
      tabs: ws.tabs.map((tab) => (tab.id === tabId ? update(tab) : tab)),
    }));
  }

  private updateLayout(
    workspaceId: string,
    tabId: string,
    update: (layout: PaneNode) => PaneNode,
  ): void {
    this.updateTab(workspaceId, tabId, (tab) => ({ ...tab, layout: update(tab.layout) }));
  }

  // ----- workspaces -----

  selectWorkspace(id: string): void {
    if (!this.state.workspaces.some((ws) => ws.id === id)) return;
    this.setState({ ...this.state, activeWorkspaceId: id });
  }

  addWorkspace(name?: string): string {
    const index = this.state.workspaces.length + 1;
    const tab = createWorkbenchTab("home");
    const workspace: Workspace = {
      id: newId("ws"),
      name: name?.trim() || `Workspace ${index}`,
      tabs: [tab],
      activeTabId: tab.id,
    };
    this.setState({
      ...this.state,
      activeWorkspaceId: workspace.id,
      workspaces: [...this.state.workspaces, workspace],
    });
    return workspace.id;
  }

  renameWorkspace(id: string, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    this.updateWorkspace(id, (ws) => ({ ...ws, name: trimmed }));
  }

  removeWorkspace(id: string): void {
    if (this.state.workspaces.length <= 1) return;
    const remaining = this.state.workspaces.filter((ws) => ws.id !== id);
    const activeWorkspaceId =
      this.state.activeWorkspaceId === id
        ? remaining[remaining.length - 1]!.id
        : this.state.activeWorkspaceId;
    this.setState({ ...this.state, activeWorkspaceId, workspaces: remaining });
  }

  // ----- workbench tabs -----

  selectTab(workspaceId: string, tabId: string): void {
    this.updateWorkspace(workspaceId, (ws) => {
      if (!ws.tabs.some((tab) => tab.id === tabId)) return ws;
      return { ...ws, activeTabId: tabId };
    });
  }

  addTab(workspaceId: string, app = "home"): string {
    const tab = createWorkbenchTab(app);
    this.updateWorkspace(workspaceId, (ws) => ({
      ...ws,
      tabs: [...ws.tabs, tab],
      activeTabId: tab.id,
    }));
    return tab.id;
  }

  closeTab(workspaceId: string, tabId: string): void {
    this.updateWorkspace(workspaceId, (ws) => {
      if (ws.tabs.length <= 1) return ws;
      const index = ws.tabs.findIndex((tab) => tab.id === tabId);
      if (index < 0) return ws;
      const tabs = ws.tabs.filter((tab) => tab.id !== tabId);
      const activeTabId =
        ws.activeTabId === tabId ? tabs[Math.min(index, tabs.length - 1)]!.id : ws.activeTabId;
      return { ...ws, tabs, activeTabId };
    });
  }

  // ----- pane tree & inner app tabs -----

  splitPane(workspaceId: string, tabId: string, paneId: string, direction: SplitDirection): void {
    const newPane = createPane("home");
    this.updateLayout(workspaceId, tabId, (layout) => splitPaneNode(layout, paneId, direction, newPane));
  }

  closePane(workspaceId: string, tabId: string, paneId: string): void {
    this.updateLayout(workspaceId, tabId, (layout) => {
      if (layout.type === "leaf") return layout;
      const next = removePaneNode(layout, paneId);
      return next ?? layout;
    });
  }

  setRatio(workspaceId: string, tabId: string, path: number[], ratio: number): void {
    this.updateLayout(workspaceId, tabId, (layout) => {
      if (layout.type === "leaf") return layout;
      if (path.length === 0) return { ...layout, ratio: clampRatio(ratio) };
      return this.setRatioNode(layout, path, ratio);
    });
  }

  private setRatioNode(node: PaneNode, path: number[], ratio: number): PaneNode {
    if (node.type === "leaf" || path.length === 0) return node;
    const [head, ...rest] = path;
    if (rest.length === 0) return { ...node, ratio: clampRatio(ratio) };
    if (head === 0) return { ...node, a: this.setRatioNode(node.a, rest, ratio) };
    return { ...node, b: this.setRatioNode(node.b, rest, ratio) };
  }

  selectPaneTab(workspaceId: string, tabId: string, paneId: string, paneTabId: string): void {
    this.updateLayout(workspaceId, tabId, (layout) =>
      mapPane(layout, paneId, (pane) =>
        pane.tabs.some((tab) => tab.id === paneTabId) ? { ...pane, activeTabId: paneTabId } : pane,
      ),
    );
  }

  openApp(workspaceId: string, tabId: string, paneId: string, appId: string): string {
    const paneTab = createPaneTab(appId);
    this.updateLayout(workspaceId, tabId, (layout) =>
      mapPane(layout, paneId, (pane) => ({
        ...pane,
        tabs: [...pane.tabs, paneTab],
        activeTabId: paneTab.id,
      })),
    );
    return paneTab.id;
  }

  closePaneTab(workspaceId: string, tabId: string, paneId: string, paneTabId: string): void {
    this.updateLayout(workspaceId, tabId, (layout) =>
      mapPane(layout, paneId, (pane) => {
        if (pane.tabs.length <= 1) return pane;
        const index = pane.tabs.findIndex((tab) => tab.id === paneTabId);
        if (index < 0) return pane;
        const tabs = pane.tabs.filter((tab) => tab.id !== paneTabId);
        const activeTabId =
          pane.activeTabId === paneTabId ? tabs[Math.min(index, tabs.length - 1)]!.id : pane.activeTabId;
        return { ...pane, tabs, activeTabId };
      }),
    );
  }

  updateTabPayload(
    workspaceId: string,
    tabId: string,
    paneId: string,
    paneTabId: string,
    payload: Record<string, unknown>,
  ): void {
    this.updateLayout(workspaceId, tabId, (layout) =>
      mapPane(layout, paneId, (pane) => ({
        ...pane,
        tabs: pane.tabs.map((tab) => (tab.id === paneTabId ? { ...tab, payload } : tab)),
      })),
    );
  }

  openAppInActivePane(appId: string): void {
    const workspace = this.activeWorkspace();
    const tab = this.activeTab(workspace);
    const pane = firstPane(tab.layout);
    this.openApp(workspace.id, tab.id, pane.id, appId);
  }

  activeWorkspace(): Workspace {
    return (
      this.state.workspaces.find((ws) => ws.id === this.state.activeWorkspaceId) ?? this.state.workspaces[0]!
    );
  }

  activeTab(workspace: Workspace = this.activeWorkspace()): WorkbenchTab {
    return workspace.tabs.find((tab) => tab.id === workspace.activeTabId) ?? workspace.tabs[0]!;
  }
}

export const shellStore = new ShellStore();

export function useShellState(): AppState {
  return useSyncExternalStore(shellStore.subscribe, shellStore.getState, shellStore.getState);
}

export function paneTabCount(layout: PaneNode): number {
  return listPanes(layout).reduce((total, pane) => total + pane.tabs.length, 0);
}
