// scripts/connect.ts - baglantilari tara, modelleri havuza dusur
// Kullanim: bun run connect

import type { Capability } from "@sakai/protocol";

const DIR = process.env.SAKAI_POOLS ?? "pools";

type Provider = {
  id: string;
  adapter: string;
  baseUrl: string;
  keyEnv: string;
  headers?: Record<string, string>;
};

type Model = {
  ref: string;
  provider: string;
  native: string;
  caps: Capability[];
  tags?: string[];
};

const ATLA =
  /embed|embedding|decision|rerank|moderation|guard|parse|ocr|asr|tts|transcri|whisper|parakeet|detector|calibration|protein|molecule|fold|pose|segmentation|nmt|translate|tts|safety/i;

// Bilinen modeller icin elle duzeltme.
const EK: Record<string, { caps?: Capability[]; tags?: string[] }> = {
  "go/gemini-4-argon": { caps: ["text", "image", "tools", "stream"], tags: ["strong", "vision"] },
  "go/step-5": { caps: ["text", "image", "tools", "stream"], tags: ["strong", "long", "code"] },
  "go/glm-5.3-flash": { caps: ["text", "image", "tools", "stream"], tags: ["fast", "code"] },
  "go/minimax-m3.1-flash": { caps: ["text", "image", "tools", "stream"], tags: ["fast", "vision"] },
  "go/muse-ember-1.1-free": { caps: ["text", "image", "tools", "stream"], tags: ["fast", "free"] },
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning": {
    caps: ["text", "image", "audio", "video", "tools", "stream"],
    tags: ["strong", "vision", "long"],
  },
  "nvidia/nemotron-3.5-super-vl-120b-a12b": {
    caps: ["text", "image", "tools", "stream"],
    tags: ["strong", "vision"],
  },
  "nvidia/nemotron-3-ultra-550b-a55b": {
    caps: ["text", "tools", "stream"],
    tags: ["strong", "long", "tools"],
  },
  "nvidia/nemotron-3.5-lightning-30b-a3b": {
    caps: ["text", "tools", "stream"],
    tags: ["fast", "tools"],
  },
  "moonshotai/kimi-k3.1-pro": {
    caps: ["text", "tools", "stream"],
    tags: ["strong", "long", "code"],
  },
  "z-ai/glm-5.3-flash": {
    caps: ["text", "image", "tools", "stream"],
    tags: ["fast", "vision", "code"],
  },
  "minimaxai/minimax-m3.1-flash": {
    caps: ["text", "image", "tools", "stream"],
    tags: ["fast", "vision"],
  },
  "mistralai/mistral-large-4-1t-a52b": {
    caps: ["text", "image", "tools", "stream"],
    tags: ["strong", "vision"],
  },
  "stepfun-ai/step-5-preview": {
    caps: ["text", "image", "tools", "stream"],
    tags: ["strong", "vision", "long", "code"],
  },
  "google/gemma-3-12b-it": { caps: ["text", "image", "stream"], tags: ["fast", "vision"] },
  "google/gemma-3-4b-it": { caps: ["text", "image", "stream"], tags: ["fast", "vision"] },
  "thinkingmachines/inkling-2-mini": { caps: ["text", "image", "stream"], tags: ["vision", "fast"] },
  "thinkingmachines/inkling-2-small": { caps: ["text", "image", "stream"], tags: ["vision", "fast"] },
  "poolside/laguna-xs-2.1": { caps: ["text", "tools", "stream"], tags: ["code"] },
};

// NVIDIA: yalniz ise yarar sohbet/gorsel modeller. Gerisi (embed, guard, ocr, tts...) disarida.
const NVIDIA_ALLOW = new Set([
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
  "nvidia/nemotron-3-ultra-550b-a55b",
  "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "nvidia/nemotron-3.5-bolt-e4b",
  "moonshotai/kimi-k3.1-pro",
  "z-ai/glm-5.3-flash",
  "minimaxai/minimax-m3.1-flash",
  "mistralai/mistral-large-4-1t-a52b",
  "stepfun-ai/step-5-preview",
  "google/gemma-3-12b-it",
  "google/gemma-3-4b-it",
  "thinkingmachines/inkling-2-mini",
  "thinkingmachines/inkling-2-small",
  "poolside/laguna-xs-2.1",
]);

function etiketler(id: string): string[] {
  const k = id.toLowerCase();
  const t = new Set<string>();
  if (k.includes("free")) t.add("free");
  if (/flash|mini|nano|light|lite|e4b|e5|small|haiku|fast/.test(k)) t.add("fast");
  if (/ultra|max|large|pro|strong|spark|kimi|glm-5\.4|minimax-m4/.test(k)) t.add("strong");
  if (/code|coder|laguna/.test(k)) t.add("code");
  if (/omni|vision|vl|gemini/.test(k)) t.add("vision");
  if (!t.size) t.add("tools");
  return [...t];
}

function yetenekler(id: string, tags: string[]): Capability[] {
  const caps = new Set<Capability>(["text", "tools", "stream"]);
  if (tags.includes("vision")) caps.add("image");
  if (id.toLowerCase().includes("omni")) {
    caps.add("audio");
    caps.add("video");
  }
  return [...caps];
}

// Saglayicinin verdigi modalities alanindan gercek yetenekler.
function modYetenek(mod: string[] | undefined, arac: boolean): Capability[] | null {
  if (!mod?.length) return null;
  const caps = new Set<Capability>(["text", "stream"]);
  if (arac) caps.add("tools");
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

const pf = Bun.file(`${DIR}/providers.json`);
if (!(await pf.exists())) {
  console.error(`provider havuzu yok: ${DIR}/providers.json`);
  process.exit(1);
}

const pj = (await pf.json()) as { providers?: Provider[] };
const providers = pj.providers ?? [];

const models: Model[] = [];

for (const p of providers) {
  const anahtar = process.env[p.keyEnv] ?? "";
  if (!anahtar) {
    console.log(`atlandi (anahtar yok): ${p.id} [${p.keyEnv}]`);
    continue;
  }

  const url = `${p.baseUrl.replace(/\/+$/, "")}/models`;
  let cevap: Response;
  try {
    cevap = await fetch(url, {
      headers: { Authorization: `Bearer ${anahtar}`, ...(p.headers ?? {}) },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (e) {
    console.log(`baglanti hatasi: ${p.id} ${(e as Error).message}`);
    continue;
  }

  if (!cevap.ok) {
    console.log(`liste alinamadi: ${p.id} HTTP ${cevap.status}`);
    continue;
  }

  const veri = (await cevap.json()) as {
    data?: {
      id?: string;
      type?: string;
      modalities?: { input?: string[] };
      capabilities?: { tools?: { supported?: boolean } };
    }[];
  };

  const kayit = new Map<string, { mod?: string[]; arac?: boolean }>();
  for (const d of veri.data ?? []) {
    if (!d.id) continue;
    kayit.set(d.id, {
      mod: d.modalities?.input,
      arac: d.capabilities?.tools?.supported,
    });
  }

  const ids = (veri.data ?? [])
    .filter((d) => !d.type || d.type === "chat")
    .map((d) => d.id ?? "")
    .filter(Boolean);

  let sayi = 0;
  for (const id of ids) {
    if (ATLA.test(id)) continue;
    // "nvidia/nemotron-x" gibi tekrar eden oneki ref'ten at, native tam kalsin
    const kisa = id.startsWith(`${p.id}/`) ? id.slice(p.id.length + 1) : id;
    // NVIDIA kimlikleri satirci onekli gelir: nvidia/..., moonshotai/..., google/...
    const ref = p.id === "nvidia" && id.includes("/") ? id : `${p.id}/${kisa}`;

    // NVIDIA: yalniz izinli sohbet/gorsel modeller
    if (p.id === "nvidia" && !NVIDIA_ALLOW.has(ref)) continue;

    const ek = EK[ref];
    const tags = ek?.tags ?? etiketler(id);
    const k = kayit.get(id);
    // gercek modalities varsa o kazanir; yoksa elle duzeltme / tahmin
    const caps = modYetenek(k?.mod, k?.arac !== false) ?? ek?.caps ?? yetenekler(id, tags);
    models.push({ ref, provider: p.id, native: id, caps, tags });
    sayi++;
  }

  console.log(`${p.id}: ${sayi} model`);
}

models.sort((a, b) => a.ref.localeCompare(b.ref));

await Bun.write(
  `${DIR}/models.json`,
  JSON.stringify({ format: "sakai/pools/models/1", models }, null, 2) + "\n",
);

console.log(`yazildi: ${DIR}/models.json (${models.length} model)`);
