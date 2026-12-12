// win.ts - masaustu pencere koprusu (Electron preload). Tarayicida yoktur.

export type WinApi = {
  minimize: () => void;
  toggleMax: () => void;
  close: () => void;
  isMax: () => Promise<boolean>;
  onState: (cb: (max: boolean) => void) => () => void;
  tray: (state: "idle" | "busy" | "error" | "offline") => void;
  onNewChat: (cb: () => void) => () => void;
};

declare global {
  interface Window {
    sakaiWin?: WinApi;
  }
}

export function winApi(): WinApi | null {
  return window.sakaiWin ?? null;
}
