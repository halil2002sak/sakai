// @sakai/registry - havuz -> calistirilabilir kayit + basit secim
// Kural: ag yok, dosya yok.

import type {
  Capability,
  ModelDef,
  ProviderConfig,
  ProviderDef,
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
  for (const p of providers) pmap.set(p.id, { ...p, key: p.keyEnv ? keys[p.keyEnv] : undefined });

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
        limits: m.limits,
      },
    });
  }

  return { items };
}

export function resolve(reg: Registry, ref: string): Resolved | null {
  return reg.items.find((i) => i.alias === ref) ?? null;
}

function needsOf(req: SakaiRequest): Capability[] {
  const need = new Set<Capability>(["text"]);
  if (req.stream) need.add("stream");
  for (const m of req.messages) {
    for (const b of m.content) {
      if (b.type !== "text" && b.type !== "toolCall") need.add(b.type);
    }
  }
  return [...need];
}

/** Basit secim: istenen yetenekleri karsilayan ilk model (models.json sirasi). */
export function pick(reg: Registry, req: SakaiRequest): Resolved | SakaiError {
  const need = needsOf(req);
  const uygun = reg.items.filter((i) => need.every((c) => i.model.capabilities.includes(c)));
  if (!uygun.length) {
    return { code: "unsupported", message: `bu istek icin model yok: ${need.join(", ")}` };
  }
  return uygun[0]!;
}
