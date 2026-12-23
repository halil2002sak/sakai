import { useSyncExternalStore } from "react";

export type LogLevel = "info" | "warn" | "error";

export type LogEntry = {
  id: number;
  at: number;
  level: LogLevel;
  message: string;
};

let nextId = 1;
let entries: LogEntry[] = [
  { id: nextId++, at: Date.now(), level: "info", message: "Sakai v2 shell initialized" },
];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function logEvent(level: LogLevel, message: string): void {
  entries = [{ id: nextId++, at: Date.now(), level, message }, ...entries].slice(0, 500);
  emit();
}

export function clearLogs(): void {
  entries = [];
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLogs(): LogEntry[] {
  return useSyncExternalStore(
    subscribe,
    () => entries,
    () => entries,
  );
}
