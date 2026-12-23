import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";
import type { PaneTab } from "../state/types";

export type AppProps = {
  workspaceId: string;
  tabId: string;
  paneId: string;
  paneTabId: string;
  tab: PaneTab;
  active: boolean;
};

export type AppModuleDef = {
  id: string;
  icon: LucideIcon;
  titleKey: string;
  descriptionKey: string;
  component: ComponentType<AppProps>;
};
