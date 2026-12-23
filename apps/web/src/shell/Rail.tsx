import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { Button, Input } from "../design/primitives";
import { useOverlayLayer } from "../state/overlay";
import { useSettings } from "../state/settings";
import { shellStore, useShellState } from "../state/shellStore";

function initial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0]!.toLocaleUpperCase("tr-TR") : "?";
}

export function Rail({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t } = useSettings();
  const state = useShellState();
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  useOverlayLayer(Boolean(menu || renameId || deleteId));

  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (menuRef.current && event.target instanceof Node && menuRef.current.contains(event.target)) return;
      setMenu(null);
    };
    const key = (event: KeyboardEvent) => event.key === "Escape" && setMenu(null);
    window.addEventListener("pointerdown", close, true);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", close, true);
      window.removeEventListener("keydown", key);
    };
  }, [menu]);

  return (
    <nav className="rail" aria-label="Workspaces">
      <button type="button" className="rail__logo" title={t("shell.commands")} onClick={onOpenPalette}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M17.5 7.5C16.4 5.4 14.1 4 11.5 4 7.4 4 4.2 7.3 4.2 11.4c0 4.1 3.2 7.4 7.3 7.4 2.2 0 4.2-.9 5.5-2.4"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <circle cx="17" cy="16" r="1.7" fill="currentColor" />
        </svg>
      </button>

      <div className="rail__list">
        {state.workspaces.map((workspace) => (
          <button
            key={workspace.id}
            type="button"
            className="rail__item"
            title={workspace.name}
            aria-label={workspace.name}
            aria-pressed={workspace.id === state.activeWorkspaceId}
            data-active={workspace.id === state.activeWorkspaceId ? "true" : undefined}
            onClick={() => shellStore.selectWorkspace(workspace.id)}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenu({ x: event.clientX, y: event.clientY, id: workspace.id });
            }}
          >
            {initial(workspace.name)}
          </button>
        ))}
        <button
          type="button"
          className="rail__add"
          title={t("shell.newWorkspace")}
          aria-label={t("shell.newWorkspace")}
          onClick={() => shellStore.addWorkspace()}
        >
          <Plus size={15} />
        </button>
      </div>

      {menu && (
        <div className="menu" ref={menuRef} style={{ left: Math.min(menu.x, window.innerWidth - 210), top: menu.y }}>
          <button
            type="button"
            className="menu__item"
            onClick={() => {
              const workspace = state.workspaces.find((item) => item.id === menu.id);
              if (workspace) {
                setRenameId(workspace.id);
                setRenameValue(workspace.name);
              }
              setMenu(null);
            }}
          >
            {t("shell.workspace.rename")}
          </button>
          <button
            type="button"
            className="menu__item"
            disabled={state.workspaces.length <= 1}
            onClick={() => {
              setDeleteId(menu.id);
              setMenu(null);
            }}
          >
            {t("shell.workspace.delete")}
          </button>
        </div>
      )}

      {renameId && (
        <div className="palette-backdrop" onPointerDown={(event) => event.target === event.currentTarget && setRenameId(null)}>
          <div className="card card__pad" style={{ width: 340, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontWeight: 600 }}>{t("shell.workspace.rename")}</div>
            <Input
              autoFocus
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  shellStore.renameWorkspace(renameId, renameValue);
                  setRenameId(null);
                }
                if (event.key === "Escape") setRenameId(null);
              }}
            />
            <div style={{ display: "flex", gap: 8 }}>
              <Button
                variant="primary"
                disabled={!renameValue.trim()}
                onClick={() => {
                  shellStore.renameWorkspace(renameId, renameValue);
                  setRenameId(null);
                }}
              >
                {t("common.save")}
              </Button>
              <Button variant="ghost" onClick={() => setRenameId(null)}>
                {t("common.cancel")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="palette-backdrop" onPointerDown={(event) => event.target === event.currentTarget && setDeleteId(null)}>
          <div className="card card__pad" style={{ width: 340, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontWeight: 600 }}>{t("shell.workspace.delete")}</div>
            <div style={{ color: "var(--muted)", fontSize: 11.5 }}>{t("shell.workspace.deleteHint")}</div>
            <div style={{ display: "flex", gap: 8 }}>
              <Button
                variant="primary"
                onClick={() => {
                  shellStore.removeWorkspace(deleteId);
                  setDeleteId(null);
                }}
              >
                {t("common.delete")}
              </Button>
              <Button variant="ghost" onClick={() => setDeleteId(null)}>
                {t("common.cancel")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
