// api.ts - gateway istemcisi
import { winApi } from "./win";

export const VARSAYILAN = "http://127.0.0.1:8520";

/**
 * Tum gateway istekleri buradan gecer.
 * Electron'da renderer dogrudan HTTP yapmaz: istek IPC ile ana surece, oradan gateway'e gider.
 * (Tarayici yolu kapali; winApi yoksa normal fetch denenir — dev kolayligi.)
 */
export type GwSonuc = { durum: number; metin: string };

function gwHataMesaji(metin: string, durum: number): string {
  const ham = metin.trim();
  if (!ham) return `HTTP ${durum}`;
  try {
    const j = JSON.parse(ham) as { message?: unknown; error?: { message?: unknown } | string };
    const m =
      typeof j.message === "string"
        ? j.message
        : typeof j.error === "string"
          ? j.error
          : typeof j.error?.message === "string"
            ? j.error.message
            : "";
    if (m.trim()) return m;
  } catch {
    /* duz metin */
  }
  return ham.slice(0, 500);
}

export async function gwYap(
  gateway: string,
  yol: string,
  init: { method?: string; body?: string; headers?: Record<string, string> } = {},
): Promise<GwSonuc> {
  const w = winApi();
  if (w?.gateway) {
    const r = await w.gateway({
      method: init.method ?? "GET",
      yol,
      body: init.body,
      headers: { ...(init.headers ?? {}), ...yetkiBasliklari() },
    });
    return { durum: r.durum, metin: r.metin };
  }
  const r = await fetch(`${gateway}${yol}`, {
    method: init.method ?? "GET",
    headers: { ...(init.headers ?? {}), ...yetkiBasliklari() },
    ...(init.body ? { body: init.body } : {}),
  });
  return { durum: r.status, metin: await r.text() };
}

/** Akis (SSE): Electron'da IPC parcalari; tarayicida fetch stream. */
export async function* gwAkisVer(
  gateway: string,
  yol: string,
  body: string,
): AsyncGenerator<string> {
  const w = winApi();
  if (w?.gateway && w.gwAkis) {
    const id = `ak-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const kuyruk: string[] = [];
    let bit = false;
    let hata: Error | null = null;
    let uyandir: (() => void) | null = null;
    const tetik = () => { const u = uyandir; uyandir = null; u?.(); };
    const bekci = () => { bit = true; tetik(); };
    const dinle = w.gwAkis(id, (parca) => { kuyruk.push(parca); tetik(); }, bekci);
    // istegi baslat; bitmesini bekleme — parcalar IPC ile kuyruga akar
    // (eski hata: `await w.gateway(...)` tum akis bitene kadar bekliyordu → streaming calismiyordu)
    void w
      .gateway({
        method: "POST",
        yol,
        body,
        headers: { "content-type": "application/json", ...yetkiBasliklari() },
        akisId: id,
      })
      .then((r) => {
        if (r.durum < 200 || r.durum >= 300) hata = new Error(gwHataMesaji(r.metin, r.durum));
        else if (r.metin) kuyruk.push(r.metin);
        bekci();
      })
      .catch((e: unknown) => {
        hata = e instanceof Error ? e : new Error(String(e));
        bekci();
      });
    try {
      while (true) {
        if (kuyruk.length) { yield kuyruk.shift()!; continue; }
        if (bit) break;
        await new Promise<void>((res) => { uyandir = res; });
      }
      if (hata) throw hata;
    } finally {
      dinle();
    }
    return;
  }
  const r = await fetch(`${gateway}${yol}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...yetkiBasliklari() },
    body,
  });
  if (!r.ok || !r.body) {
    const metin = await r.text().catch(() => "");
    throw new Error(gwHataMesaji(metin, r.status));
  }
  const okuyucu = r.body.getReader();
  const cozucu = new TextDecoder();
  while (true) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    yield cozucu.decode(value, { stream: true });
  }
}

// API anahtari yalniz Electron preload'undan (winApi().api.key()) gelir; bellege alinir.
// Gateway her istekte Bearer anahtari ister (localhost olsa bile).
let API_ANAHTAR = "";
export function anahtarAyarla(anahtar: string) {
  API_ANAHTAR = anahtar.trim();
}
export function anahtarAl(): string {
  return API_ANAHTAR;
}
export function yetkiBasliklari(ek?: Record<string, string>): Record<string, string> {
  const k = anahtarAl();
  return { ...(ek ?? {}), ...(k ? { authorization: `Bearer ${k}` } : {}) };
}

export type ModelSatir = {
  ref: string;
  provider: string;
  native: string;
  tags?: string[];
  caps?: string[];
  limits?: { context?: number; output?: number };
};

export type SaglayiciSatir = { id: string; adapter: string };

export type AracIzi = {
  id: string;
  name: string;
  args?: unknown;
  output?: string;
  isError?: boolean;
  ms?: number;
};

export type Olay =
  | { type: "start"; id: string; provider: string; native: string }
  | { type: "text"; text: string }
  | {
      type: "tool";
      phase: string;
      index: number;
      id?: string;
      name?: string;
      text?: string;
      args?: unknown;
      output?: string;
      isError?: boolean;
      ms?: number;
    }
  | { type: "done"; finish: string; usage: { input: number; output: number }; meta?: CevapMeta }
  | { type: "error"; error: { code: string; message: string } };

export type Blok =
  | { type: "text"; text: string }
  | { type: "image"; url: string }
  | { type: "audio"; url: string }
  | { type: "video"; url: string };

export type CevapMeta = {
  model?: string;
  usage?: { input: number; output: number };
  finish?: string;
  ms?: number;
  tools?: AracIzi[];
};

export type Mesaj = { role: "user" | "assistant"; content: Blok[]; meta?: CevapMeta };

export type ThreadSatir = {
  id: string;
  title: string;
  project: string;
  summary: string;
  createdAt: number;
  updatedAt: number;
  count: number;
  archivedAt: number | null;
};

export type OlaySatir = {
  id: string;
  seq: number;
  role: string;
  kind: string;
  content: Blok[];
  meta?: CevapMeta;
  createdAt: number;
};

export type ThreadDetay = { thread: ThreadSatir; events: OlaySatir[] };

export function urlAyarla(v: string): string {
  const t = v.trim().replace(/\/+$/, "");
  return t || VARSAYILAN;
}

async function al<T>(gateway: string, yol: string): Promise<T> {
  const r = await gwYap(gateway, yol);
  if (r.durum < 200 || r.durum >= 300) throw new Error(`HTTP ${r.durum}`);
  return JSON.parse(r.metin) as T;
}

export async function saglik(gateway: string): Promise<boolean> {
  try {
    const r = await gwYap(gateway, "/health");
    return r.durum >= 200 && r.durum < 300;
  } catch {
    return false;
  }
}

export type ModelYenile = {
  ok: boolean;
  count: number;
  providers: { id: string; count?: number; error?: string }[];
};

export const havuz = {
  modeller: (g: string) => al<{ count: number; items: ModelSatir[] }>(g, "/sakai/v1/pools/models"),
  /** tum saglayicilarin model listesini tazele (LM Studio yerel dahil) */
  yenile: (g: string) => yaz<ModelYenile>(g, "/sakai/v1/models/refresh", {}),
  saglayicilar: (g: string) =>
    al<{ count: number; items: SaglayiciSatir[] }>(g, "/sakai/v1/pools/providers"),
};

// --- saglayicilar ---

export type SaglayiciDetay = {
  id: string;
  adapter: string;
  baseUrl: string;
  keyEnv: string;
  builtin?: boolean;
  hasKey: boolean;
  models: number;
};

export type TestSonuc = {
  ok: boolean;
  count?: number;
  refs?: string[];
  message?: string;
};

export type SaglayiciGirdi = {
  id: string;
  adapter: string;
  baseUrl: string;
  key?: string;
  noKey?: boolean;
};

async function yaz<T>(
  gateway: string,
  yol: string,
  govde?: unknown,
  method: "POST" | "DELETE" = "POST",
): Promise<T> {
  const r = await gwYap(gateway, yol, {
    method,
    headers: { "content-type": "application/json" },
    ...(govde === undefined ? {} : { body: JSON.stringify(govde) }),
  });
  const j = (() => { try { return JSON.parse(r.metin) as Record<string, unknown>; } catch { return {}; } })();
  if (r.durum < 200 || r.durum >= 300) throw new Error(String(j.message ?? `HTTP ${r.durum}`));
  return j as T;
}

export const saglayiciApi = {
  liste: (g: string) =>
    al<{ count: number; items: SaglayiciDetay[] }>(g, "/sakai/v1/providers"),
  kaydet: (g: string, body: SaglayiciGirdi) =>
    yaz<{ provider: SaglayiciDetay; models: number; scanError?: string }>(
      g,
      "/sakai/v1/providers",
      body,
    ),
  sil: (g: string, id: string) =>
    yaz<{ ok: boolean }>(g, `/sakai/v1/providers/${encodeURIComponent(id)}`, undefined, "DELETE"),
  test: (g: string, body: Partial<SaglayiciGirdi>) =>
    yaz<TestSonuc>(g, "/sakai/v1/providers/test", body),
  testId: (g: string, id: string) =>
    yaz<TestSonuc>(g, `/sakai/v1/providers/${encodeURIComponent(id)}/test`, {}),
};

// --- persona profilleri ---

export type ProfilSatir = { id: string; ad: string; not: string; updatedAt: number };

export const profilApi = {
  liste: (g: string) =>
    al<{ count: number; items: ProfilSatir[] }>(g, "/sakai/v1/profiles"),
  kaydet: (g: string, p: { id?: string; ad: string; not: string }) =>
    yaz<ProfilSatir>(g, "/sakai/v1/profiles", p),
  sil: (g: string, id: string) =>
    yaz<{ ok: boolean }>(g, `/sakai/v1/profiles/${encodeURIComponent(id)}`, undefined, "DELETE"),
};

// --- yerel stud yo motoru (llama.cpp) ---

export type EngineStatus = {
  config: { model: string; ctx: number; gpuLayers: number; port: number; autoLoad: boolean; variant: "vulkan" | "cpu" };
  runtime: { variant: string; tag: string; installed: boolean } | null;
  server: {
    state: "stopped" | "starting" | "running" | "error";
    port: number;
    model?: string;
    alias?: string;
    ctx?: number;
    gpuLayers?: number;
    pid?: number;
    hata?: string;
  };
  kurulum: { aktif: boolean; bytes: number; total: number; hata?: string } | null;
  indirme: {
    aktif: boolean;
    repo: string;
    dosya: string;
    bytes: number;
    total: number;
    hiz: number;
    durum: "bos" | "indiriliyor" | "bitti" | "hata" | "iptal";
    hata?: string;
    yol?: string;
  } | null;
  modeller: { id: string; ad: string; boyut: number; repo: string }[];
  loglar: string[];
};

export const engineApi = {
  durum: (g: string) => al<EngineStatus>(g, "/sakai/v1/engine"),
  runtime: (g: string, variant: "vulkan" | "cpu") => yaz<EngineStatus>(g, "/sakai/v1/engine/runtime", { variant }),
  yukle: (g: string, body: { model?: string; ctx?: number; gpuLayers?: number; port?: number }) =>
    yaz<EngineStatus & { ok: boolean }>(g, "/sakai/v1/engine/load", body),
  bosalt: (g: string) => yaz<EngineStatus>(g, "/sakai/v1/engine/unload", {}),
  ayar: (g: string, body: Partial<EngineStatus["config"]>) => yaz<EngineStatus>(g, "/sakai/v1/engine/config", body),
  hfDosyalar: (g: string, repo: string) =>
    al<{ repo: string; files: { path: string; size: number }[] }>(g, `/sakai/v1/hf/files?repo=${encodeURIComponent(repo)}`),
  hfAra: (g: string, q: string) =>
    al<{ items: { id: string; downloads: number; likes: number }[] }>(g, `/sakai/v1/hf/search?q=${encodeURIComponent(q)}`),
  indir: (g: string, repo: string, file?: string) =>
    yaz<EngineStatus>(g, "/sakai/v1/hf/download", { repo, ...(file ? { file } : {}) }),
  indirIptal: (g: string) => yaz<EngineStatus>(g, "/sakai/v1/hf/download", undefined, "DELETE"),
};

// --- uygulama araclari (calisma alani + tarayici komut kutusu) ---

export type AppInboxItem = {
  id: string;
  action: string;
  url?: string;
  path?: string;
  app?: string;
  command?: string;
  line?: number;
  data?: unknown;
  at: number;
};

export const appsApi = {
  workspace: (g: string, root: string) => yaz<{ ok: boolean; root: string }>(g, "/sakai/v1/apps/workspace", { root }),
  workspaceAl: (g: string) => al<{ root: string }>(g, "/sakai/v1/apps/workspace"),
  inbox: (g: string) => al<{ count: number; items: AppInboxItem[] }>(g, "/sakai/v1/apps/inbox"),
  stateAl: <T = unknown>(g: string, key: string) =>
    al<{ key: string; value: T | null }>(g, `/sakai/v1/apps/state?key=${encodeURIComponent(key)}`),
  stateYaz: (g: string, key: string, value: unknown) =>
    yaz<{ ok: boolean; key: string }>(g, "/sakai/v1/apps/state", { key, value }),
};

// --- thread kaydi ---

export const threadApi = {
  liste: (g: string, arsiv = false) =>
    al<{ count: number; items: ThreadSatir[] }>(
      g,
      `/sakai/v1/threads${arsiv ? "?archived=1" : ""}`,
    ),
  get: (g: string, id: string) =>
    al<ThreadDetay>(g, `/sakai/v1/threads/${encodeURIComponent(id)}`),
  olustur: (g: string, body: { title?: string; project?: string } = {}) =>
    yaz<ThreadSatir>(g, "/sakai/v1/threads", body),
  sil: (g: string, id: string, kalici = false) =>
    yaz<{ ok: boolean }>(
      g,
      `/sakai/v1/threads/${encodeURIComponent(id)}${kalici ? "?kalici=1" : ""}`,
      undefined,
      "DELETE",
    ),
  geriAl: (g: string, id: string) =>
    yaz<{ ok: boolean }>(g, `/sakai/v1/threads/${encodeURIComponent(id)}/restore`, {}),
  iceAktar: (
    g: string,
    items: { title?: string; messages: { role: string; content: Blok[] }[] }[],
  ) => yaz<{ ok: boolean; threads: number; events: number }>(g, "/sakai/v1/threads/import", { items }),
};

export async function* akis(
  gateway: string,
  govde: unknown,
): AsyncGenerator<Olay> {
  let tampon = "";
  for await (const parca of gwAkisVer(gateway, "/sakai/v1/calls", JSON.stringify(govde))) {
    tampon += parca;
    const parcalar = tampon.split("\n\n");
    tampon = parcalar.pop() ?? "";

    for (const p of parcalar) {
      const satir = p.split("\n").find((s) => s.startsWith("data:"));
      if (!satir) continue;
      try {
        yield JSON.parse(satir.slice(5).trim()) as Olay;
      } catch {
        /* atla */
      }
    }
  }
}

// --- dis kapi (opsiyonel HTTP) ---

export type ApiDurum = { acik: boolean; koruma: boolean; anahtar: string };

export async function apiDurum(g: string): Promise<ApiDurum> {
  return al<ApiDurum>(g, "/sakai/v1/api");
}

export async function apiAc(g: string, acik: boolean): Promise<ApiDurum> {
  return yaz<ApiDurum>(g, "/sakai/v1/api", { acik }, "POST");
}

export async function apiRevoke(g: string): Promise<ApiDurum> {
  return yaz<ApiDurum>(g, "/sakai/v1/api", { revoke: true }, "POST");
}

