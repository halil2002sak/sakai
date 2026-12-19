// @sakai/registry - havuz -> calistirilabilir kayit + secim
// Kural: ag yok, dosya yok.

import type {
  Capability,
  ModelDef,
  ProviderDef,
  ProviderConfig,
  Registry,
  Resolved,
  SakaiError,
  SakaiRequest,
  StreamState,
} from "@sakai/protocol";

export function newStreamState(id: string): StreamState {
  return {
    id,
    finish: null,
    usage: { input: 0, output: 0 },
    tools: new Map(),
    blocks: new Map(),
    ended: false,
  };
}

export function buildRegistry(
  providers: ProviderDef[],
  models: ModelDef[],
  keys: Record<string, string>,
): Registry {
  const pmap = new Map<string, ProviderConfig>();
  for (const p of providers) pmap.set(p.id, { ...p, key: keys[p.keyEnv] });

  const items: Resolved[] = [];
  for (const m of models) {
    const cfg = pmap.get(m.provider);
    if (!cfg) continue;
    items.push({
      cfg,
      alias: m.ref,
      model: {
        native: m.native,
        capabilities: m.caps,
        tags: m.tags,
        tier: m.tier,
        limits: m.limits,
      },
    });
  }

  return { items };
}

export function resolve(reg: Registry, ref: string): Resolved | null {
  return reg.items.find((i) => i.alias === ref) ?? null;
}

// --- secim ---

function needsOf(req: SakaiRequest): Capability[] {
  const need = new Set<Capability>(["text"]);
  if (req.stream) need.add("stream");
  if (req.tools?.length) need.add("tools");
  for (const m of req.messages) {
    for (const b of m.content) {
      if (b.type !== "text" && b.type !== "toolCall") need.add(b.type);
    }
  }
  return [...need];
}

const CODE_WORDS = ["```", " kod", "fonksiyon", "function", "script", "hata", "bug", "class"];
const HEAVY_WORDS = ["mimari", "analiz", "refactor", "plan", "tasarim", "optimiz"];

function tagOf(req: SakaiRequest): string {
  // Etiket yalniz SON kullanici mesajina gore belirlenir (eski "kod" kelimesi butun sohbeti koddan cikarmasin)
  let metin = "";
  for (let i = req.messages.length - 1; i >= 0; i--) {
    const m = req.messages[i]!;
    if (m.role !== "user") continue;
    for (const b of m.content) {
      if (b.type === "text") metin += b.text + "\n";
      else if (b.type !== "toolCall") return "vision";
    }
    break;
  }
  if (req.tools?.length) return "tools";

  const kucuk = metin.toLowerCase();
  if (CODE_WORDS.some((w) => kucuk.includes(w))) return "code";
  if (metin.length > 6000) return "long";
  if (HEAVY_WORDS.some((w) => kucuk.includes(w))) return "strong";
  return "fast";
}

export function pickSirali(reg: Registry, req: SakaiRequest): Resolved[] | SakaiError {
  const need = needsOf(req);
  const enabled = req.reasoning?.enabled;
  const tier = req.reasoning?.tier;

  let uygun = reg.items.filter(
    (i) =>
      need.every((c) => i.model.capabilities.includes(c)) &&
      (!enabled?.length || enabled.includes(i.alias)),
  );

  if (!uygun.length) {
    return { code: "unsupported", message: `bu istek icin model yok: ${need.join(", ")}` };
  }

  // siklet: istenen grup zorunlu. auto ise serbest.
  if (tier && tier !== "auto") {
    const grup = uygun.filter((i) => i.model.tier === tier);
    if (grup.length) uygun = grup;
    else if (uygun.some((i) => i.model.tier)) {
      return { code: "unsupported", message: `bu siklette acik model yok: ${tier}` };
    }
  }

  const sirali: Resolved[] = [];
  const ekle = (i: Resolved) => { if (!sirali.includes(i)) sirali.push(i); };
  for (const t of [tagOf(req), "strong", "long", "fast"]) {
    for (const i of uygun) if (i.model.tags?.includes(t)) ekle(i);
  }
  for (const i of uygun) ekle(i);
  return sirali;
}

export function pick(reg: Registry, req: SakaiRequest): Resolved | SakaiError {
  const s = pickSirali(reg, req);
  return Array.isArray(s) ? s[0]! : s;
}

/** Siklet icindeki aday model listesi (karar vericiye gosterilir). */
export function candidates(reg: Registry, tier?: string, enabled?: string[]): string[] {
  return reg.items
    .filter(
      (i) =>
        (!tier || i.model.tier === tier) && (!enabled?.length || enabled.includes(i.alias)),
    )
    .map((i) => i.alias);
}
