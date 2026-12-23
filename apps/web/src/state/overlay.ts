import { useEffect, useSyncExternalStore } from "react";

let depth = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function pushOverlay(): () => void {
  depth += 1;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    depth = Math.max(0, depth - 1);
    emit();
  };
}

export function useOverlayOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => depth > 0,
    () => depth > 0,
  );
}

/** Use inside components that render a floating layer (menu, palette, dialog). */
export function useOverlayLayer(open: boolean): void {
  useEffect(() => {
    if (!open) return;
    return pushOverlay();
  }, [open]);
}
