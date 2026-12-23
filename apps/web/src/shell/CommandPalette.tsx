import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Command, Search } from "lucide-react";
import { APP_MODULES } from "../modules/registry";
import { useSettings } from "../state/settings";
import { useOverlayLayer } from "../state/overlay";
import { shellStore, useShellState } from "../state/shellStore";

type Item =
  | { kind: "app"; id: string; label: string; hint: string; icon: ComponentType<{ size?: number }> }
  | { kind: "workspace"; id: string; label: string; hint: string }
  | { kind: "action"; id: string; label: string; hint: string };

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { t, toggleTheme } = useSettings();
  const state = useShellState();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useOverlayLayer(true);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const items = useMemo<Item[]>(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    const match = (text: string) => !q || text.toLocaleLowerCase("tr-TR").includes(q);

    const apps: Item[] = APP_MODULES.filter((module) => match(t(module.titleKey)) || match(t(module.descriptionKey))).map(
      (module) => ({
        kind: "app",
        id: module.id,
        label: t(module.titleKey),
        hint: t("shell.palette.apps"),
        icon: module.icon,
      }),
    );

    const workspaces: Item[] = state.workspaces
      .filter((workspace) => match(workspace.name))
      .map((workspace) => ({
        kind: "workspace",
        id: workspace.id,
        label: workspace.name,
        hint: t("shell.palette.workspaces"),
      }));

    const actions: { id: string; label: string; run: () => void }[] = [
      { id: "new-tab", label: t("shell.palette.action.newTab"), run: () => shellStore.addTab(shellStore.activeWorkspace().id) },
      { id: "new-workspace", label: t("shell.palette.action.newWorkspace"), run: () => shellStore.addWorkspace() },
      { id: "toggle-theme", label: t("shell.palette.action.toggleTheme"), run: toggleTheme },
    ];
    const actionItems: Item[] = actions
      .filter((action) => match(action.label))
      .map((action) => ({ kind: "action", id: action.id, label: action.label, hint: t("shell.palette.actions") }));

    return [...apps, ...workspaces, ...actionItems];
  }, [query, state.workspaces, t, toggleTheme]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const run = (item: Item) => {
    if (item.kind === "app") {
      shellStore.openAppInActivePane(item.id);
    } else if (item.kind === "workspace") {
      shellStore.selectWorkspace(item.id);
    } else if (item.id === "new-tab") {
      shellStore.addTab(shellStore.activeWorkspace().id);
    } else if (item.id === "new-workspace") {
      shellStore.addWorkspace();
    } else if (item.id === "toggle-theme") {
      toggleTheme();
    }
    onClose();
  };

  return (
    <div className="palette-backdrop" onPointerDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true">
        <div className="palette__input-wrap">
          <Search size={14} />
          <input
            ref={inputRef}
            className="palette__input"
            value={query}
            placeholder={t("shell.palette.placeholder")}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                onClose();
                return;
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((index) => Math.min(items.length - 1, index + 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((index) => Math.max(0, index - 1));
              } else if (event.key === "Enter") {
                event.preventDefault();
                const item = items[activeIndex];
                if (item) run(item);
              }
            }}
          />
          <Command size={13} />
        </div>
        <div className="palette__list">
          {items.length === 0 ? (
            <div style={{ padding: "18px 10px", textAlign: "center", color: "var(--faint)", fontSize: 11 }}>
              {t("shell.palette.empty")}
            </div>
          ) : (
            items.map((item, index) => {
              const Icon = item.kind === "app" ? item.icon : undefined;
              return (
                <button
                  key={`${item.kind}-${item.id}`}
                  type="button"
                  className="palette__item"
                  data-active={index === activeIndex ? "true" : undefined}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => run(item)}
                >
                  {Icon && <Icon size={13} />}
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{item.label}</span>
                  <span className="palette__hint">{item.hint}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
