// win.ts - masaustu pencere koprusu (Electron preload). Tarayicida yoktur.

export type ShellDef = { id: string; ad: string };

export type Prefs = { startAtLogin: boolean };

export type CaptureState = {
  active: boolean;
  mode: "record" | "stream" | null;
  startedAt: number;
  file: string;
  error: string;
  dir?: string;
};

export type ExtensionInfo = {
  id: string;
  name: string;
  version: string;
  description: string;
  path: string;
  icon?: string;
  popup?: string;
  optionsPage?: string;
};

export type CaptureCfg = {
  mode: "record" | "stream";
  camera?: string;
  mic?: string;
  url?: string;
  key?: string;
  mirror?: boolean;
};

export type WinApi = {
  minimize: () => void;
  toggleMax: () => void;
  close: () => void;
  isMax: () => Promise<boolean>;
  devMode?: boolean;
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
  extensions?: {
    list: () => Promise<ExtensionInfo[]>;
    add: () => Promise<{ ok: boolean; canceled?: boolean; error?: string; items: ExtensionInfo[] }>;
    installStore: (girdi: string) => Promise<{ ok: boolean; error?: string; items: ExtensionInfo[] }>;
    remove: (id: string) => Promise<ExtensionInfo[]>;
    openPopup: (id: string, x: number, y: number, browserId?: string) => Promise<{ ok: boolean; error?: string }>;
    onChanged: (cb: (items: ExtensionInfo[]) => void) => () => void;
  };
  capture?: {
    devices: () => Promise<{ cameras: string[]; mics: string[]; error?: string }>;
    screens: () => Promise<{ id: string; name: string; thumbnail: string }[]>;
    start: (cfg: CaptureCfg) => Promise<{ ok: boolean; error?: string; file?: string }>;
    stop: () => Promise<{ ok: boolean }>;
    state: () => Promise<CaptureState>;
    openFolder: () => Promise<boolean>;
    onState: (cb: (s: CaptureState) => void) => () => void;
  };
  term: {
    shells: () => Promise<ShellDef[]>;
    create: (id: string, cols: number, rows: number, shell: string, cwd?: string) => void;
    input: (id: string, data: string) => void;
    resize: (id: string, cols: number, rows: number) => void;
    kill: (id: string) => void;
    onData: (cb: (id: string, data: string) => void) => () => void;
    onExit: (cb: (id: string, code: number) => void) => () => void;
  };
  graphic?: {
    open: () => Promise<{ path: string; ad: string; icerik: string } | { hata: string } | null>;
    save: (
      yol: string | undefined,
      icerik: string,
      onAd?: string,
    ) => Promise<{ path: string; ad: string } | { hata: string } | null>;
  };
  browser?: {
    ensure: (id: string, url?: string) => Promise<boolean>;
    navigate: (id: string, url: string) => Promise<boolean>;
    back: (id: string) => Promise<boolean>;
    forward: (id: string) => Promise<boolean>;
    reload: (id: string) => Promise<boolean>;
    stop: (id: string) => Promise<boolean>;
    zoom: (id: string, n: number) => Promise<boolean>;
    find: (id: string, text: string, opts?: { forward?: boolean; findNext?: boolean }) => Promise<boolean>;
    stopFind: (id: string, action?: "clearSelection" | "keepSelection") => Promise<boolean>;
    snapshot: (id: string) => Promise<string>;
    state: (id: string) => Promise<{
      url: string;
      ad: string;
      canGoBack: boolean;
      canGoForward: boolean;
      yukleniyor: boolean;
    } | null>;
    bounds: (id: string, b: { x: number; y: number; width: number; height: number }) => void;
    visible: (id: string, v: boolean) => void;
    destroy: (id: string) => Promise<boolean>;
    onEvent: (
      cb: (v: {
        id: string;
        tip: string;
        url?: string;
        ad?: string;
        yukleniyor?: boolean;
        canGoBack?: boolean;
        canGoForward?: boolean;
        aktif?: number;
        toplam?: number;
      }) => void,
    ) => () => void;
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

/** Uygulama gelistirici modunda mi acildi? (--dev veya SAKAI_DEV=1) */
export function gelistiriciModu(): boolean {
  return Boolean(window.sakaiWin?.devMode);
}
