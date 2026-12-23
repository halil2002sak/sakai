import { Plus } from "lucide-react";
import { useSettings } from "../state/settings";
import { shellStore, useShellState } from "../state/shellStore";

function initial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed[0]!.toLocaleUpperCase("tr-TR") : "?";
}

export function Rail({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t } = useSettings();
  const state = useShellState();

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
    </nav>
  );
}
