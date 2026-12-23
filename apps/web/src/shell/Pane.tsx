import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Columns2, Plus, Rows2, X } from "lucide-react";
import { IconButton } from "../design/primitives";
import { APP_MODULES, getModule } from "../modules/registry";
import { PlaceholderApp } from "../modules/PlaceholderApp";
import { useSettings } from "../state/settings";
import { useOverlayLayer } from "../state/overlay";
import { shellStore } from "../state/shellStore";
import type { Pane as PaneModel, SplitDirection } from "../state/types";

type MenuState = { x: number; y: number } | null;

export function PaneView(props: {
  workspaceId: string;
  tabId: string;
  pane: PaneModel;
  canClosePane: boolean;
}) {
  const { workspaceId, tabId, pane, canClosePane } = props;
  const { t } = useSettings();
  const [menu, setMenu] = useState<MenuState>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useOverlayLayer(Boolean(menu));

  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return;
      setMenu(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", key);
    };
  }, [menu]);

  const split = (direction: SplitDirection) => {
    shellStore.splitPane(workspaceId, tabId, pane.id, direction);
  };

  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setMenu({ x: rect.left, y: rect.bottom + 4 });
  };

  return (
    <div className="pane">
      <div className="pane__header">
        <div className="pane__tabs">
          {pane.tabs.map((paneTab) => {
            const module = getModule(paneTab.app);
            const Icon = module?.icon;
            const active = paneTab.id === pane.activeTabId;
            return (
              <div
                key={paneTab.id}
                className="pane-tab"
                data-active={active ? "true" : undefined}
                role="tab"
                aria-selected={active}
                tabIndex={0}
                title={module ? t(module.titleKey) : paneTab.app}
                onClick={() => shellStore.selectPaneTab(workspaceId, tabId, pane.id, paneTab.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ")
                    shellStore.selectPaneTab(workspaceId, tabId, pane.id, paneTab.id);
                }}
              >
                {Icon && <Icon size={12} style={{ flexShrink: 0, color: "var(--faint)" }} />}
                <span className="pane-tab__label">{module ? t(module.titleKey) : paneTab.app}</span>
                {pane.tabs.length > 1 && (
                  <button
                    type="button"
                    className="pane-tab__close"
                    title={t("shell.tab.close")}
                    aria-label={t("shell.tab.close")}
                    onClick={(event) => {
                      event.stopPropagation();
                      shellStore.closePaneTab(workspaceId, tabId, pane.id, paneTab.id);
                    }}
                  >
                    <X size={10} />
                  </button>
                )}
              </div>
            );
          })}
          <IconButton label={t("shell.pane.addApp")} onClick={openMenu}>
            <Plus size={13} />
          </IconButton>
        </div>

        <div className="pane__actions">
          <IconButton label={t("shell.pane.splitRow")} onClick={() => split("row")}>
            <Columns2 size={13} />
          </IconButton>
          <IconButton label={t("shell.pane.splitColumn")} onClick={() => split("column")}>
            <Rows2 size={13} />
          </IconButton>
          {canClosePane && (
            <IconButton
              label={t("shell.pane.close")}
              onClick={() => shellStore.closePane(workspaceId, tabId, pane.id)}
            >
              <X size={13} />
            </IconButton>
          )}
        </div>
      </div>

      <div className="pane__body">
        {pane.tabs.map((paneTab) => {
          const module = getModule(paneTab.app);
          const active = paneTab.id === pane.activeTabId;
          const Component = module?.component;
          return (
            <div
              key={paneTab.id}
              style={{
                display: active ? "flex" : "none",
                minHeight: 0,
                minWidth: 0,
                flex: 1,
                flexDirection: "column",
                overflow: "hidden",
              }}
            >
              {module && Component ? (
                <Component
                  workspaceId={workspaceId}
                  tabId={tabId}
                  paneId={pane.id}
                  paneTabId={paneTab.id}
                  tab={paneTab}
                  active={active}
                />
              ) : (
                <PlaceholderApp
                  workspaceId={workspaceId}
                  tabId={tabId}
                  paneId={pane.id}
                  paneTabId={paneTab.id}
                  tab={paneTab}
                  active={active}
                  module={{
                    id: paneTab.app,
                    icon: getModule("home")!.icon,
                    titleKey: paneTab.app,
                    descriptionKey: paneTab.app,
                    component: () => null,
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      {menu && (
        <div className="menu" ref={menuRef} style={{ left: menu.x, top: menu.y }} data-app-picker>
          <div className="menu__header">{t("shell.pane.addApp")}</div>
          {APP_MODULES.map((module) => {
            const Icon = module.icon;
            return (
              <button
                key={module.id}
                type="button"
                className="menu__item"
                data-active={pane.tabs.some((tab) => tab.app === module.id) ? "true" : undefined}
                onClick={() => {
                  shellStore.openApp(workspaceId, tabId, pane.id, module.id);
                  setMenu(null);
                }}
              >
                <span className="menu__item-icon">
                  <Icon size={12} />
                </span>
                {t(module.titleKey)}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
