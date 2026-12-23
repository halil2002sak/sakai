import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AppConfig, AppInfo, AppState } from "../state/types";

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
