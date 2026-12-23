import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AppConfig, AppInfo, AppState } from "../state/types";

export type FileEntry = { name: string; path: string; isDir: boolean };
export type ShellInfo = { id: string; name: string };
export type TerminalDataEvent = { id: string; data: string };
export type TerminalExitEvent = { id: string };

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
