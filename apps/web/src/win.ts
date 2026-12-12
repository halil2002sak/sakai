// win.ts - masaustu pencere koprusu (Electron preload). Tarayicida yoktur.

export type ShellDef = { id: string; ad: string };

export type WinApi = {
  minimize: () => void;
  toggleMax: () => void;
  close: () => void;
  isMax: () => Promise<boolean>;
  onState: (cb: (max: boolean) => void) => () => void;
  tray: (state: "idle" | "busy" | "error" | "offline") => void;
  onNewChat: (cb: () => void) => () => void;
  term: {
    shells: () => Promise<ShellDef[]>;
    create: (id: string, cols: number, rows: number, shell: string) => void;
    input: (id: string, data: string) => void;
    resize: (id: string, cols: number, rows: number) => void;
    kill: (id: string) => void;
    onData: (cb: (id: string, data: string) => void) => () => void;
    onExit: (cb: (id: string, code: number) => void) => () => void;
  };
};

declare global {
  interface Window {
    sakaiWin?: WinApi;
  }
}

export function winApi(): WinApi | null {
  return window.sakaiWin ?? null;
}
