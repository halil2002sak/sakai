// shell/CommandCenter.tsx - basligin ortasinda Ctrl+K komut merkezi (monocolor)
import { Kbd, SearchIcon } from "monocolor/react";

export function CommandCenter({ onOpen, label, hint }: { onOpen: () => void; label: string; hint: string }) {
  return (
    <button
      type="button"
      className="flex h-7 w-full max-w-[400px] items-center gap-2 rounded-lg border border-border bg-bg-2 px-2.5 text-xs text-muted transition-colors hover:border-border-strong hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
      onClick={onOpen}
      title={`${label} (${hint})`}
      aria-label={label}
    >
      <SearchIcon size="xs" />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <Kbd className="h-4.5 border-border bg-surface px-1 text-[9px]">{hint}</Kbd>
    </button>
  );
}
