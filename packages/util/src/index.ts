// @sakai/util - kucuk ortak yardimcilar
// Kural: is mantigi yok.

import type { Block, SakaiError } from "@sakai/protocol";

export function rec(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

export function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

export function text(v: unknown): string {
  return typeof v === "string" ? v : "";
}

export function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

export function json(v: unknown): string {
  return JSON.stringify(v);
}

export function concatText(blocks: Block[]): string {
  return blocks
    .filter((b): b is Extract<Block, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
}

export function toolCallsOf(blocks: Block[]): Extract<Block, { type: "toolCall" }>[] {
  return blocks.filter(
    (b): b is Extract<Block, { type: "toolCall" }> => b.type === "toolCall",
  );
}

export function dataUrl(url: string): { mediaType: string; data: string } | null {
  if (!url.startsWith("data:")) return null;
  const comma = url.indexOf(",");
  if (comma < 0) return null;
  const head = url.slice(0, comma);
  const data = url.slice(comma + 1);
  if (!data) return null;
  const mediaType = head.split(";")[0]?.split(":")[1] ?? "application/octet-stream";
  return { mediaType, data };
}

export const MAX_INLINE_BYTES = 20 * 1024 * 1024;

export function inlineBytes(url: string): number {
  const d = dataUrl(url);
  if (!d) return 0;
  return Math.floor((d.data.length * 3) / 4);
}

export function audioFormat(mediaType: string): string {
  const alt = mediaType.split("/")[1] ?? "wav";
  return alt.replace(/^x-/, "");
}

export function parseObject(t: string): Record<string, unknown> | null {
  if (!t) return null;
  try {
    const v: unknown = JSON.parse(t);
    return typeof v === "object" && v !== null && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function parseArgs(t: string): unknown {
  if (!t) return {};
  try {
    return JSON.parse(t);
  } catch {
    return {};
  }
}

export function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, "");
  const p = path.startsWith("/") ? path : "/" + path;
  return b + p;
}

export function isSakaiError(e: unknown): e is SakaiError {
  return typeof e === "object" && e !== null && "code" in e && "message" in e;
}
