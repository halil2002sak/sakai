// shell/CommandCenter.tsx - basligin ortasinda Ctrl+K komut merkezi (monocolor Button + Kbd)
import { Button, Kbd, SearchIcon } from "monocolor/react";

export function CommandCenter({ onOpen, label, hint }: { onOpen: () => void; label: string; hint: string }) {
  return (
    <Button
      variant="outline"
      size="md"
      className="h-8 w-full max-w-[460px] justify-start gap-2 border-border bg-surface-2 px-3 text-xs font-normal text-muted hover:bg-surface-2 hover:text-text"
      onClick={onOpen}
      title={`${label} (${hint})`}
      aria-label={label}
    >
      <SearchIcon size="sm" />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <Kbd className="h-5">{hint}</Kbd>
    </Button>
  );
}
