// @sakai/tools - havuzdaki araclari gercekten calistirir
// Kural: sadece bildirilen araclar. Rastgele kod yok.

import type { ToolDef } from "@sakai/protocol";
import { json, rec, text } from "@sakai/util";

export type ToolSonuc = { content: string; isError?: boolean };

const MAKS_BAYT = 100_000;
const SURE_MS = 15_000;

function doldur(sablon: string, args: Record<string, unknown>): string {
  return sablon.replace(/\{(\w+)\}/g, (_, k: string) =>
    encodeURIComponent(String(args[k] ?? "")),
  );
}

function izinli(url: URL, allow?: string[]): boolean {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (!allow?.length) return false;
  return allow.includes(url.hostname);
}

export async function runTool(
  def: ToolDef,
  argsRaw: unknown,
  fetchFn: typeof fetch = fetch,
): Promise<ToolSonuc> {
  const args = rec(argsRaw);

  if (def.kind === "builtin") {
    if (def.builtin === "time") {
      return { content: new Date().toISOString() };
    }
    if (def.builtin === "echo") {
      return { content: json(args) };
    }
    return { content: `bilinmeyen yerlesik arac: ${def.builtin}`, isError: true };
  }

  if (def.kind !== "http" || !def.request) {
    return { content: `desteklenmeyen arac turu: ${def.kind}`, isError: true };
  }

  let url: URL;
  try {
    url = new URL(doldur(def.request.url, args));
  } catch {
    return { content: "gecersiz url", isError: true };
  }

  if (!izinli(url, def.request.allowHosts)) {
    return {
      content: `izin yok: ${url.hostname}. allowHosts listesine ekle.`,
      isError: true,
    };
  }

  const method = def.request.method ?? "GET";
  const init: RequestInit = {
    method,
    headers: { ...(def.request.headers ?? {}) },
    signal: AbortSignal.timeout(SURE_MS),
  };

  if (method === "POST") {
    init.headers = { "content-type": "application/json", ...(def.request.headers ?? {}) };
    init.body = json(args);
  }

  try {
    const r = await fetchFn(url, init);
    const govde = (await r.text()).slice(0, MAKS_BAYT);
    if (!r.ok) {
      return { content: `HTTP ${r.status}: ${govde}`, isError: true };
    }
    return { content: govde };
  } catch (e) {
    return { content: `arac hatasi: ${(e as Error).message}`, isError: true };
  }
}

export function toolAdlari(liste: ToolDef[]): string[] {
  return liste.map((t) => t.name);
}

export function toolBul(liste: ToolDef[], ad: string): ToolDef | null {
  return liste.find((t) => t.name === text(ad)) ?? null;
}
