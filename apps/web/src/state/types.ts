export type ThemeId = "graphite" | "paper";

export type AppConfig = {
  locale: "tr" | "en";
  theme: ThemeId;
  shell: string;
  gatewayPort: number;
  restoreWindow: boolean;
};

export type AppInfo = {
  version: string;
  dataRoot: string;
};

export type SplitDirection = "row" | "column";

export type PaneTab = {
  id: string;
  app: string;
  payload: Record<string, unknown>;
};

export type Pane = {
  id: string;
  tabs: PaneTab[];
  activeTabId: string;
};

export type PaneNode =
  | { type: "leaf"; pane: Pane }
  | { type: "split"; direction: SplitDirection; ratio: number; a: PaneNode; b: PaneNode };

export type WorkbenchTab = {
  id: string;
  title: string;
  icon: string;
  layout: PaneNode;
};

export type Workspace = {
  id: string;
  name: string;
  tabs: WorkbenchTab[];
  activeTabId: string;
};

export type AppState = {
  version: number;
  activeWorkspaceId: string;
  workspaces: Workspace[];
};
