import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AppConfig, AppInfo, AppState } from "../state/types";

export type FileEntry = { name: string; path: string; isDir: boolean };
export type ShellInfo = { id: string; name: string };
export type TerminalDataEvent = { id: string; data: string };
export type TerminalExitEvent = { id: string };
export type ChatModel = { ref: string; provider: string; native: string; caps: string[]; tags: string[] };
export type ChatMessage = { role: "user" | "assistant"; text: string };
export type ChatStreamEvent = { requestId: string; kind: "delta" | "done" | "error"; text?: string; error?: string };
export type CaptureMode = "record" | "stream";
export type CaptureConfig = { mode: CaptureMode; camera: string; mic: string; url: string; key: string; mirror: boolean };
export type CaptureState = {
  active: boolean;
  mode: CaptureMode | null;
  startedAt: number;
  file: string;
  error: string;
  dir: string;
};
export type DeviceList = { cameras: string[]; mics: string[] };
export type VaultEntry = { id: string; title: string; username: string; password: string; url: string; notes: string };
export type VaultStatus = { exists: boolean; unlocked: boolean };
export type BrowserEvent = { id: string; url: string };

const chatDemoListeners = new Set<(event: ChatStreamEvent) => void>();

const demoVaultKey = "sakai_v2_demo_vault";
let demoVaultUnlocked = false;

function readDemoVault(): VaultEntry[] {
  try {
    return JSON.parse(localStorage.getItem(demoVaultKey) ?? "[]") as VaultEntry[];
  } catch {
    return [];
  }
}

function writeDemoVault(entries: VaultEntry[]): void {
  try {
    localStorage.setItem(demoVaultKey, JSON.stringify(entries));
  } catch {
    /* ignore */
  }
}

function emitChatDemo(event: ChatStreamEvent): void {
  for (const listener of chatDemoListeners) listener(event);
}

export const isTauriRuntime = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const fallback = {
  config: "sakai_v2_config",
  state: "sakai_v2_state",
};

function readLocal<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function writeLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
}

// Browser-preview fallback file system (desktop uses the Rust commands).
const demoFiles = new Map<string, string>([
  ["README.md", "# Sakai v2\n\nDesktop mode uses the Rust file service."],
  ["src/main.ts", "console.log('hello from sakai');\n"],
  ["src/notes.txt", "Clean rewrite in progress.\n"],
]);
let demoRoot = "demo://workspace";

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(command, args);
}

export const bridge = {
  async appInfo(): Promise<AppInfo> {
    if (isTauriRuntime) return call<AppInfo>("app_info");
    return { version: "2.0.0-dev", dataRoot: "~/.sakai" };
  },

  async loadConfig(): Promise<AppConfig | null> {
    if (isTauriRuntime) return call<AppConfig>("load_config");
    return readLocal<AppConfig | null>(fallback.config, null);
  },

  async saveConfig(config: AppConfig): Promise<void> {
    if (isTauriRuntime) {
      await call<void>("save_config", { config });
      return;
    }
    writeLocal(fallback.config, config);
  },

  async loadState(): Promise<AppState | null> {
    if (isTauriRuntime) return call<AppState>("load_state");
    return readLocal<AppState | null>(fallback.state, null);
  },

  async saveState(state: AppState): Promise<void> {
    if (isTauriRuntime) {
      await call<void>("save_state", { state });
      return;
    }
    writeLocal(fallback.state, state);
  },

  files: {
    async root(): Promise<string> {
      if (isTauriRuntime) return call<string>("files_root");
      return demoRoot;
    },
    async setRoot(path: string): Promise<string> {
      if (isTauriRuntime) return call<string>("files_set_root", { path });
      demoRoot = path.trim() || demoRoot;
      return demoRoot;
    },
    async list(relative: string): Promise<FileEntry[]> {
      if (isTauriRuntime) return call<FileEntry[]>("files_list", { relative });
      const prefix = relative ? `${relative.replace(/\/+$/, "")}/` : "";
      const seen = new Map<string, FileEntry>();
      for (const path of demoFiles.keys()) {
        if (!path.startsWith(prefix)) continue;
        const rest = path.slice(prefix.length);
        if (!rest) continue;
        const slash = rest.indexOf("/");
        if (slash >= 0) {
          const name = rest.slice(0, slash);
          seen.set(name, { name, path: `${prefix}${name}`, isDir: true });
        } else {
          seen.set(rest, { name: rest, path, isDir: false });
        }
      }
      return [...seen.values()].sort(
        (a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name),
      );
    },
    async read(relative: string): Promise<string> {
      if (isTauriRuntime) return call<string>("files_read", { relative });
      return demoFiles.get(relative) ?? "";
    },
    async write(relative: string, content: string): Promise<void> {
      if (isTauriRuntime) {
        await call<void>("files_write", { relative, content });
        return;
      }
      demoFiles.set(relative, content);
    },
    async createFile(relative: string): Promise<void> {
      if (isTauriRuntime) {
        await call<void>("files_create_file", { relative });
        return;
      }
      demoFiles.set(relative, "");
    },
    async createDir(_relative: string): Promise<void> {
      if (isTauriRuntime) await call<void>("files_create_dir", { relative: _relative });
    },
    async rename(relative: string, newName: string): Promise<string> {
      if (isTauriRuntime) return call<string>("files_rename", { relative, newName });
      const content = demoFiles.get(relative) ?? "";
      demoFiles.delete(relative);
      const next = relative.includes("/") ? `${relative.slice(0, relative.lastIndexOf("/"))}/${newName}` : newName;
      demoFiles.set(next, content);
      return next;
    },
    async remove(relative: string): Promise<void> {
      if (isTauriRuntime) {
        await call<void>("files_delete", { relative });
        return;
      }
      for (const key of [...demoFiles.keys()]) {
        if (key === relative || key.startsWith(`${relative}/`)) demoFiles.delete(key);
      }
    },
  },

  term: {
    async shells(): Promise<ShellInfo[]> {
      if (isTauriRuntime) return call<ShellInfo[]>("term_shells");
      return [
        { id: "pwsh", name: "PowerShell 7" },
        { id: "cmd", name: "Command Prompt" },
      ];
    },
    async create(id: string, shell: string, cols: number, rows: number, cwd?: string): Promise<void> {
      if (isTauriRuntime) await call<void>("term_create", { id, shell, cols, rows, cwd: cwd ?? null });
    },
    async write(id: string, data: string): Promise<void> {
      if (isTauriRuntime) await call<void>("term_write", { id, data });
    },
    async resize(id: string, cols: number, rows: number): Promise<void> {
      if (isTauriRuntime) await call<void>("term_resize", { id, cols, rows });
    },
    async close(id: string): Promise<void> {
      if (isTauriRuntime) await call<void>("term_close", { id });
    },
    async onData(handler: (event: TerminalDataEvent) => void): Promise<UnlistenFn> {
      if (!isTauriRuntime) return () => {};
      return listen<TerminalDataEvent>("terminal:data", (event) => handler(event.payload));
    },
    async onExit(handler: (event: TerminalExitEvent) => void): Promise<UnlistenFn> {
      if (!isTauriRuntime) return () => {};
      return listen<TerminalExitEvent>("terminal:exit", (event) => handler(event.payload));
    },
  },

  capture: {
    async state(): Promise<CaptureState> {
      if (isTauriRuntime) return call<CaptureState>("capture_state");
      return { active: false, mode: null, startedAt: 0, file: "", error: "", dir: "~/.sakai/recordings" };
    },
    async devices(): Promise<DeviceList> {
      if (isTauriRuntime) return call<DeviceList>("capture_devices");
      return { cameras: [], mics: [] };
    },
    async start(config: CaptureConfig): Promise<CaptureState> {
      if (isTauriRuntime) return call<CaptureState>("capture_start", { config });
      throw new Error("Capture runs only in the desktop app.");
    },
    async stop(): Promise<CaptureState> {
      if (isTauriRuntime) return call<CaptureState>("capture_stop");
      return { active: false, mode: null, startedAt: 0, file: "", error: "", dir: "~/.sakai/recordings" };
    },
    async onState(handler: (state: CaptureState) => void): Promise<UnlistenFn> {
      if (!isTauriRuntime) return () => {};
      return listen<CaptureState>("capture:state", (event) => handler(event.payload));
    },
  },

  chat: {
    async models(): Promise<ChatModel[]> {
      if (isTauriRuntime) return call<ChatModel[]>("chat_models");
      return [{ ref: "demo/local", provider: "demo", native: "demo", caps: ["text", "stream"], tags: ["demo"] }];
    },
    async stream(
      requestId: string,
      modelRef: string,
      messages: ChatMessage[],
      system?: string,
    ): Promise<void> {
      if (isTauriRuntime) {
        await call<void>("chat_stream", { requestId, modelRef, messages, system: system ?? null });
        return;
      }
      const last = messages[messages.length - 1]?.text ?? "";
      const reply = `Sakai v2 demo yanıtı: "${last.slice(0, 80)}" — masaüstü uygulamasında gerçek model kullanılır.`;
      const words = reply.split(" ");
      let index = 0;
      const tick = () => {
        if (index >= words.length) {
          emitChatDemo({ requestId, kind: "done" });
          return;
        }
        emitChatDemo({ requestId, kind: "delta", text: `${index === 0 ? "" : " "}${words[index++]}` });
        window.setTimeout(tick, 35);
      };
      window.setTimeout(tick, 160);
    },
    async onEvent(handler: (event: ChatStreamEvent) => void): Promise<UnlistenFn> {
      if (!isTauriRuntime) {
        chatDemoListeners.add(handler);
        return () => chatDemoListeners.delete(handler);
      }
      return listen<ChatStreamEvent>("chat:event", (event) => handler(event.payload));
    },
  },

  browser: {
    async create(id: string, url: string, x: number, y: number, width: number, height: number): Promise<void> {
      if (isTauriRuntime) await call<void>("browser_create", { id, url, x, y, width, height });
    },
    async setBounds(id: string, x: number, y: number, width: number, height: number): Promise<void> {
      if (isTauriRuntime) await call<void>("browser_set_bounds", { id, x, y, width, height });
    },
    async visible(id: string, visible: boolean): Promise<void> {
      if (isTauriRuntime) await call<void>("browser_visible", { id, visible });
    },
    async navigate(id: string, url: string): Promise<void> {
      if (isTauriRuntime) await call<void>("browser_navigate", { id, url });
    },
    async eval(id: string, script: string): Promise<void> {
      if (isTauriRuntime) await call<void>("browser_eval", { id, script });
    },
    async url(id: string): Promise<string> {
      if (isTauriRuntime) return call<string>("browser_url", { id });
      return "";
    },
    async close(id: string): Promise<void> {
      if (isTauriRuntime) await call<void>("browser_close", { id });
    },
    async onEvent(handler: (event: BrowserEvent) => void): Promise<UnlistenFn> {
      if (!isTauriRuntime) return () => {};
      return listen<BrowserEvent>("browser:event", (event) => handler(event.payload));
    },
  },

  vault: {
    async status(): Promise<VaultStatus> {
      if (isTauriRuntime) return call<VaultStatus>("vault_status");
      const exists = localStorage.getItem(demoVaultKey) !== null;
      return { exists, unlocked: demoVaultUnlocked };
    },
    async setup(password: string): Promise<VaultEntry[]> {
      if (isTauriRuntime) return call<VaultEntry[]>("vault_setup", { password });
      demoVaultUnlocked = true;
      writeDemoVault([]);
      return [];
    },
    async unlock(password: string): Promise<VaultEntry[]> {
      if (isTauriRuntime) return call<VaultEntry[]>("vault_unlock", { password });
      demoVaultUnlocked = true;
      return readDemoVault();
    },
    async lock(): Promise<void> {
      if (isTauriRuntime) {
        await call<void>("vault_lock");
        return;
      }
      demoVaultUnlocked = false;
    },
    async entries(): Promise<VaultEntry[]> {
      if (isTauriRuntime) return call<VaultEntry[]>("vault_entries");
      return readDemoVault();
    },
    async saveEntries(entries: VaultEntry[]): Promise<void> {
      if (isTauriRuntime) {
        await call<void>("vault_save_entries", { entries });
        return;
      }
      writeDemoVault(entries);
    },
  },

  async minimize(): Promise<void> {
    if (isTauriRuntime) await getCurrentWindow().minimize();
  },

  async toggleMaximize(): Promise<void> {
    if (isTauriRuntime) await getCurrentWindow().toggleMaximize();
  },

  async close(): Promise<void> {
    if (isTauriRuntime) await getCurrentWindow().close();
  },
};
