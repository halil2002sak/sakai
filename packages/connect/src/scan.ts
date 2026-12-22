// scan.ts - saglayicidan sohbet modellerini okur (ag erisimi burada)
// LM Studio (yerel): /api/v0/models ayrintili listesi (baglam, tip, kuantizasyon) + /v1/models yedegi.
import type { Capability } from "@sakai/protocol";

export type ProviderTarama = {
  id: string;
  adapter: string;
  baseUrl: string;
  keyEnv?: string;
  headers?: Record<string, string>;
  options?: Record<string, unknown>;
};

export type ModelTarama = {
  ref: string;
  provider: string;
  native: string;
  caps: Capability[];
  tags?: string[];
  limits?: { context?: number; output?: number };
};

const ATLA =
  /embed|embedding|decision|decider|rerank|moderation|guard|parse|ocr|asr|tts|transcri|whisper|parakeet|detector|calibration|protein|molecule|fold|pose|segmentation|nmt|translate|safety|pii|gliner|nvclip|clip|starcoder/i;

// Bilinen modeller icin elle duzeltme (saglayici meta vermiyorsa).
const EK: Record<string, { caps?: Capability[]; tags?: string[] }> = {
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning": {
    caps: ["text", "image", "audio", "video", "stream"],
    tags: ["strong", "vision", "long"],
  },
  "nvidia/nemotron-3.5-super-vl-120b-a12b": { caps: ["text", "image", "stream"], tags: ["strong", "vision"] },
  "nvidia/nemotron-3-ultra-550b-a55b": { caps: ["text", "stream"], tags: ["strong", "long"] },
  "nvidia/nemotron-3.5-lightning-30b-a3b": { caps: ["text", "stream"], tags: ["fast"] },
  "moonshotai/kimi-k3.1-pro": { caps: ["text", "stream"], tags: ["strong", "long", "code"] },
  "z-ai/glm-5.3-flash": { caps: ["text", "image", "stream"], tags: ["fast", "vision", "code"] },
  "minimaxai/minimax-m3.1-flash": { caps: ["text", "image", "stream"], tags: ["fast", "vision"] },
  "stepfun-ai/step-5-preview": { caps: ["text", "image", "stream"], tags: ["strong", "vision", "long", "code"] },
  "google/gemma-3-12b-it": { caps: ["text", "image", "stream"], tags: ["fast", "vision"] },
  "google/gemma-3-4b-it": { caps: ["text", "image", "stream"], tags: ["small", "fast", "vision"] },
  "thinkingmachines/inkling-2-mini": { caps: ["text", "image", "stream"], tags: ["small", "fast", "vision"] },
  "thinkingmachines/inkling-2-small": { caps: ["text", "image", "stream"], tags: ["small", "fast", "vision"] },
  "poolside/laguna-xs-2.1": { caps: ["text", "stream"], tags: ["code"] },
};

/** Model adindan parametre sayisi (B): "gemma-3-2b-it" -> 2, "qwen2.5-1.5b" -> 1.5 */
export function parametreB(id: string): number | null {
  const m = id.toLowerCase().match(/(?:^|[^a-z0-9])e?(\d+(?:\.\d+)?)\s*b(?:\b|[^a-z0-9])/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function etiketler(id: string): string[] {
  const k = id.toLowerCase();
  const t = new Set<string>();
  const b = parametreB(id);
  if (b !== null && b <= 4) {
    t.add("small");
    t.add("fast");
  } else if (b !== null && b <= 9) {
    t.add("fast");
  }
  if (k.includes("free")) t.add("free");
  if (/flash|mini|nano|light|lite|e4b|e5|small|haiku|fast/.test(k)) t.add("fast");
  if (/ultra|max|large|pro|strong|spark|kimi|glm-5\.4|minimax-m4/.test(k)) t.add("strong");
  if (/code|coder|laguna/.test(k)) t.add("code");
  if (/omni|vision|vl|gemini|vlm/.test(k)) t.add("vision");
  return [...t];
}

function yetenekler(id: string, tags: string[]): Capability[] {
  const caps = new Set<Capability>(["text", "stream"]);
  if (tags.includes("vision")) caps.add("image");
  if (id.toLowerCase().includes("omni")) {
    caps.add("audio");
    caps.add("video");
  }
  return [...caps];
}

function modYetenek(mod: string[] | undefined): Capability[] | null {
  if (!mod?.length) return null;
  const caps = new Set<Capability>(["text", "stream"]);
  for (const m of mod) {
    const t = m.toLowerCase();
    if (t === "text") continue;
    if (t.startsWith("image/")) caps.add("image");
    else if (t.startsWith("audio/")) caps.add("audio");
    else if (t.startsWith("video/")) caps.add("video");
    else if (t === "application/pdf") caps.add("file");
  }
  return [...caps];
}

function authBaslik(p: ProviderTarama, key: string): Record<string, string> {
  if (p.adapter === "anthropic") {
    return {
      ...(key ? { "x-api-key": key, "anthropic-version": "2023-06-01" } : {}),
      ...(p.headers ?? {}),
    };
  }
  if (p.adapter === "google") {
    return { ...(key ? { "x-goog-api-key": key } : {}), ...(p.headers ?? {}) };
  }
  return { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(p.headers ?? {}) };
}

function yerelMi(p: ProviderTarama): boolean {
  return p.options?.local === true || p.id === "local";
}

/** Yerel llama-server: /props (alias, n_ctx, tool destegi) + /v1/models. */
async function yerelTara(p: ProviderTarama): Promise<ModelTarama[]> {
  const kok = p.baseUrl.replace(/\/+$/, "").replace(/\/v1$/, "");
  const props = await fetch(`${kok}/props`, { signal: AbortSignal.timeout(10_000) });
  if (!props.ok) throw new Error(`HTTP ${props.status} ${props.statusText}`);
  const d = (await props.json()) as {
    model_alias?: string;
    default_generation_settings?: { n_ctx?: number };
    chat_template_caps?: { supports_tools?: boolean };
  };
  const alias = d.model_alias?.trim();
  if (!alias) throw new Error("yerel model alias bulunamadı");
  const tags = new Set(etiketler(alias));
  tags.add("local");
  const caps = new Set<Capability>(["text", "stream"]);
  if (d.chat_template_caps?.supports_tools) caps.add("tools");
  const context = d.default_generation_settings?.n_ctx || undefined;
  return [
    {
      ref: `${p.id}/${alias}`,
      provider: p.id,
      native: alias,
      caps: [...caps],
      tags: [...tags],
      ...(context ? { limits: { context } } : {}),
    },
  ];
}

/** Anthropic: GET {baseUrl}/models -> { data: [{ id, display_name }] } */
async function anthropicTara(p: ProviderTarama, key: string): Promise<ModelTarama[]> {
  const url = `${p.baseUrl.replace(/\/+$/, "")}/models?limit=100`;
  const cevap = await fetch(url, { headers: authBaslik(p, key), signal: AbortSignal.timeout(30_000) });
  if (!cevap.ok) throw new Error(`HTTP ${cevap.status} ${cevap.statusText}`);
  const veri = (await cevap.json()) as { data?: { id?: string }[] };
  const out: ModelTarama[] = [];
  for (const d of veri.data ?? []) {
    const id = d.id?.trim();
    if (!id || ATLA.test(id)) continue;
    const ref = `${p.id}/${id}`;
    const tags = [...new Set([...etiketler(id), "vision"])];
    const ek = EK[ref]?.caps;
    const caps = new Set<Capability>(ek ?? ["text", "stream", "image", "tools"]);
    out.push({ ref, provider: p.id, native: id, caps: [...caps], tags });
  }
  return out;
}

/** Google Gemini: GET {baseUrl}/models -> { models: [{ name, supportedGenerationMethods }] } */
async function googleTara(p: ProviderTarama, key: string): Promise<ModelTarama[]> {
  const url = `${p.baseUrl.replace(/\/+$/, "")}/models?pageSize=1000`;
  const cevap = await fetch(url, { headers: authBaslik(p, key), signal: AbortSignal.timeout(30_000) });
  if (!cevap.ok) throw new Error(`HTTP ${cevap.status} ${cevap.statusText}`);
  const veri = (await cevap.json()) as {
    models?: { name?: string; supportedGenerationMethods?: string[] }[];
  };
  const out: ModelTarama[] = [];
  for (const m of veri.models ?? []) {
    const id = (m.name ?? "").replace(/^models\//, "").trim();
    if (!id || ATLA.test(id)) continue;
    const yontemler = m.supportedGenerationMethods;
    if (yontemler?.length && !yontemler.includes("generateContent")) continue;
    const tags = etiketler(id);
    const caps = new Set<Capability>(["text", "stream", "tools"]);
    if (/gemini|vision|vl/i.test(id)) caps.add("image");
    out.push({ ref: `${p.id}/${id}`, provider: p.id, native: id, caps: [...caps], tags });
  }
  return out;
}

/** Saglayicidan sohbet modellerini okur. Ag hatasinda firlatir. */
export async function tara(p: ProviderTarama, key: string): Promise<ModelTarama[]> {
  if (yerelMi(p)) return yerelTara(p);
  if (p.adapter === "anthropic") return anthropicTara(p, key);
  if (p.adapter === "google") return googleTara(p, key);

  const url = `${p.baseUrl.replace(/\/+$/, "")}/models`;
  const cevap = await fetch(url, {
    headers: authBaslik(p, key),
    signal: AbortSignal.timeout(30_000),
  });
  if (!cevap.ok) throw new Error(`HTTP ${cevap.status} ${cevap.statusText}`);

  const veri = (await cevap.json()) as {
    data?: {
      id?: string;
      type?: string;
      model_type?: string;
      modalities?: { input?: string[] };
      capabilities?: { tools?: { supported?: boolean } };
      supports_tools?: boolean;
      context_length?: number;
      max_context_length?: number;
      context_window?: number;
    }[];
  };

  const kayit = new Map<string, { mod?: string[]; ctx?: number; arac?: boolean; tip?: string }>();
  for (const d of veri.data ?? []) {
    if (!d.id) continue;
    kayit.set(d.id, {
      mod: d.modalities?.input,
      ctx: d.context_window || d.max_context_length || d.context_length,
      arac:
        d.capabilities?.tools?.supported ??
        (typeof d.supports_tools === "boolean" ? d.supports_tools : undefined),
      tip: d.model_type,
    });
  }

  const ids = (veri.data ?? [])
    .filter((d) => !d.type || d.type === "chat" || d.type === "llm" || d.type === "vlm")
    .map((d) => d.id ?? "")
    .filter(Boolean);

  const out: ModelTarama[] = [];
  for (const id of ids) {
    if (ATLA.test(id)) continue;
    const kisa = id.startsWith(`${p.id}/`) ? id.slice(p.id.length + 1) : id;
    const ref = p.id === "nvidia" && id.includes("/") ? id : `${p.id}/${kisa}`;
    const ek = EK[ref];
    const tags = [...(ek?.tags ?? etiketler(id))];
    const k = kayit.get(id);
    if ((k?.tip === "vlm" || k?.tip === "vision") && !tags.includes("vision")) tags.push("vision");
    const caps = [...(modYetenek(k?.mod) ?? ek?.caps ?? yetenekler(id, tags))];
    if ((k?.tip === "vlm" || k?.tip === "vision") && !caps.includes("image")) caps.push("image");
    if (k?.arac === true && !caps.includes("tools")) caps.push("tools");
    const context = k?.ctx || undefined;
    out.push({
      ref,
      provider: p.id,
      native: id,
      caps,
      tags,
      ...(context ? { limits: { context } } : {}),
    });
  }
  return out;
}
