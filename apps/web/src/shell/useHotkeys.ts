// shell/useHotkeys.ts - global klavye kısayolları (Ctrl+K, Ctrl+,, Ctrl+T/W, Ctrl+Shift+S/E/A)
import { useEffect } from "react";

export type HotkeyCtx = {
  togglePalette: () => void;
  openSettings: () => void;
  newChat: () => void;
  closeActiveTab: () => void;
  openSessions: () => void;
  openLogs: () => void;
  openApi: () => void;
};

export function useHotkeys(c: HotkeyCtx) {
  useEffect(() => {
    const dinle = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      if (k === "k") { e.preventDefault(); c.togglePalette(); return; }
      if (k === ",") { e.preventDefault(); c.openSettings(); return; }
      if (k === "t") { e.preventDefault(); c.newChat(); return; }
      if (k === "w") { e.preventDefault(); c.closeActiveTab(); return; }
      if (e.shiftKey) {
        if (k === "s") { e.preventDefault(); c.openSessions(); }
        else if (k === "e") { e.preventDefault(); c.openLogs(); }
        else if (k === "a") { e.preventDefault(); c.openApi(); }
      }
    };
    window.addEventListener("keydown", dinle);
    return () => window.removeEventListener("keydown", dinle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.togglePalette, c.openSettings, c.newChat, c.closeActiveTab, c.openSessions, c.openLogs, c.openApi]);
}
