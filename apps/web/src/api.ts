// api.ts - gateway istemcisi
export const VARSAYILAN = "http://127.0.0.1:8520";

// API anahtari: Electron preload'undan (winApi().api.key()) veya localStorage'dan gelir.
// Gateway her istekte Bearer anahtari ister (localhost olsa bile).
let API_ANAHTAR = "";
export function anahtarAyarla(anahtar: string) {
  API_ANAHTAR = anahtar.trim();
  try {
    if (API_ANAHTAR) localStorage.setItem("sakai_api_key", API_ANAHTAR);
    else localStorage.removeItem("sakai_api_key");
  } catch { /* yok */ }
}
export function anahtarAl(): string {
  if (API_ANAHTAR) return API_ANAHTAR;
  try { API_ANAHTAR = localStorage.getItem("sakai_api_key") ?? ""; } catch { /* yok */ }
  return API_ANAHTAR;
}
export function yetkiBasliklari(ek?: Record<string, string>): Record<string, string> {
  const k = anahtarAl();
  return { ...(ek ?? {}), ...(k ? { authorization: `Bearer ${k}` } : {}) };
}

export type Level = "low" | "medium" | "high";
export type Secim = Level | "auto";
export type Tier = Level | "auto";

export type TiersInfo = {
  tiers?: Record<string, { label?: string; desc?: string; models: string[] }>;
  modality?: {
    read?: Partial<Record<"image" | "audio" | "video", { low?: string; high?: string }>>;
    write?: string;
  };
  counts?: Record<string, number>;
};

export type ModelSatir = {
  ref: string;
  provider: string;
  native: string;
  tier?: Level;
  tags?: string[];
  caps?: string[];
};

export type SaglayiciSatir = { id: string; adapter: string };

export type Olay =
  | { type: "start"; id: string; provider: string; native: string }
  | { type: "text"; text: string }
  | { type: "tool"; phase: string; index: number; id?: string; name?: string; text?: string }
  | { type: "done"; finish: string; usage: { input: number; output: number }; meta?: CevapMeta }
  | { type: "error"; error: { code: string; message: string } };

export type Blok =
  | { type: "text"; text: string }
  | { type: "image"; url: string }
  | { type: "audio"; url: string }
  | { type: "video"; url: string };

export type CevapMeta = {
  model?: string;
  tier?: string | null;
  effort?: string | null;
  passes?: string | null;
  judge?: boolean;
  tools?: string[];
  usage?: { input: number; output: number };
  finish?: string;
  ms?: number;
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
  const r = await fetch(`${gateway}${yol}`, { headers: yetkiBasliklari() });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as T;
}

export async function saglik(gateway: string): Promise<boolean> {
  try {
    const r = await fetch(`${gateway}/health`, { signal: AbortSignal.timeout(2500) });
    return r.ok;
  } catch {
    return false;
  }
}

export const havuz = {
  modeller: (g: string) => al<{ count: number; items: ModelSatir[] }>(g, "/sakai/v1/pools/models"),
  saglayicilar: (g: string) =>
    al<{ count: number; items: SaglayiciSatir[] }>(g, "/sakai/v1/pools/providers"),
  sayi: (g: string, tur: string) => al<{ count: number }>(g, `/sakai/v1/pools/${tur}`),
};

export function tiers(g: string) {
  return al<TiersInfo>(g, "/sakai/v1/tiers");
}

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
};

async function yaz<T>(
  gateway: string,
  yol: string,
  govde?: unknown,
  method: "POST" | "DELETE" = "POST",
): Promise<T> {
  const r = await fetch(`${gateway}${yol}`, {
    method,
    headers: yetkiBasliklari({ "content-type": "application/json" }),
    ...(govde === undefined ? {} : { body: JSON.stringify(govde) }),
  });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(String(j.message ?? `HTTP ${r.status}`));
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

// --- amac havuzu ---

export type AmacSatir = { label: string; models: string[] };
export type AmacBilgi = { format: string; purposes: Record<string, AmacSatir>; available?: string[] };

export const amacApi = {
  get: (g: string) => al<AmacBilgi>(g, "/sakai/v1/purposes"),
  kaydet: (g: string, purposes: Record<string, { models: string[] }>) =>
    yaz<{ ok: boolean } & AmacBilgi>(g, "/sakai/v1/purposes", { purposes }),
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
  const r = await fetch(`${gateway}/sakai/v1/calls`, {
    method: "POST",
    headers: yetkiBasliklari({ "content-type": "application/json" }),
    body: JSON.stringify(govde),
  });

  if (!r.ok || !r.body) {
    const h = (await r.json().catch(() => ({}))) as { message?: string };
    throw new Error(h.message || `HTTP ${r.status}`);
  }

  const okuyucu = r.body.getReader();
  const cozucu = new TextDecoder();
  let tampon = "";

  while (true) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    tampon += cozucu.decode(value, { stream: true });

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

