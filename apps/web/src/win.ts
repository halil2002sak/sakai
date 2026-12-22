// win.ts - masaustu pencere koprusu (Electron preload). Tarayicida yoktur.

export type ShellDef = { id: string; ad: string };

export type Prefs = { startAtLogin: boolean };

export type WinApi = {
  minimize: () => void;
  toggleMax: () => void;
  close: () => void;
  isMax: () => Promise<boolean>;
  onState: (cb: (max: boolean) => void) => () => void;
  prefs: {
    get: () => Promise<Prefs>;
    set: (next: Partial<Prefs>) => Promise<Prefs>;
  };
  api?: {
    key: () => Promise<string>;
  };
  /** gateway'e uygulama ici (IPC) istek; renderer dogrudan HTTP yapmaz. */
  gateway?: (istek: {
    method: string;
    yol: string;
    body?: string;
    headers?: Record<string, string>;
    akisId?: string;
  }) => Promise<{ durum: number; metin: string; akisId?: string }>;
  /** akis (SSE) parcalari: id ile dinlenir */
  gwAkis?: (id: string, onParca: (parca: string) => void, onBitti: () => void) => () => void;
  term: {
    shells: () => Promise<ShellDef[]>;
    create: (id: string, cols: number, rows: number, shell: string, cwd?: string) => void;
    input: (id: string, data: string) => void;
    resize: (id: string, cols: number, rows: number) => void;
    kill: (id: string) => void;
    onData: (cb: (id: string, data: string) => void) => () => void;
    onExit: (cb: (id: string, code: number) => void) => () => void;
  };
  files: {
    choose: () => Promise<string | null>;
    setRoot: (p: string) => Promise<string>;
    list: (rel: string) => Promise<{ ad: string; yol: string; klasor: boolean }[]>;
    read: (rel: string) => Promise<string>;
    write: (rel: string, icerik: string) => Promise<boolean>;
    yeni: (rel: string) => Promise<boolean>;
    mkdir: (rel: string) => Promise<boolean>;
    rename: (rel: string, yeniAd: string) => Promise<string>;
    delete: (rel: string) => Promise<boolean>;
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
