// shell/CommandCenter.tsx - basligin ortasinda sade komut arama dugmesi
import { Kbd, SearchIcon } from "monocolor/react";

export function CommandCenter({ onOpen, label, hint }: { onOpen: () => void; label: string; hint: string }) {
  return (
    <button
      type="button"
      className="flex h-6 w-full max-w-[320px] items-center gap-2 rounded-md border border-border bg-bg-2 px-2 text-[11.5px] text-muted transition-colors hover:border-border-strong hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
      onClick={onOpen}
      title={`${label} (${hint})`}
      aria-label={label}
    >
      <SearchIcon size="xs" />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <Kbd className="h-4 border-transparent bg-transparent px-0.5 text-[9px]">{hint}</Kbd>
    </button>
  );
}
