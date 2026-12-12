// purposes.ts - gorev/amac havuzu. modeller yuklenir, isi yalniz atanan model yapar.

import type { ProviderDef, TaskDef } from "@sakai/protocol";

export type PurposeDef = { label: string; models: string[] };
export type PurposeConfig = { format: string; purposes: Record<string, PurposeDef> };

/** gorev amaclari: tek model secer. chat birden fazla alabilir. */
export const AMACLAR = ["chat", "embed", "rerank", "safety", "pii", "translate", "decide"] as const;
export type Amac = (typeof AMACLAR)[number];

export const AMAC_ETIKET: Record<Amac, string> = {
  chat: "Text to text",
  embed: "Embedding",
  rerank: "Rerank",
  safety: "Safety",
  pii: "PII",
  translate: "Translate",
  decide: "Decide",
};

export function varsayilanAmaclar(): PurposeConfig {
  const purposes: Record<string, PurposeDef> = {};
  for (const a of AMACLAR) purposes[a] = { label: AMAC_ETIKET[a], models: [] };
  return { format: "sakai/pools/purposes/1", purposes };
}

/** "provider/model" ayirir. model kismi egik cizgi icerebilir. */
export function refAyir(ref: string): { provider: string; model: string } | null {
  const i = ref.indexOf("/");
  if (i <= 0 || i === ref.length - 1) return null;
  return { provider: ref.slice(0, i), model: ref.slice(i + 1) };
}

/** chat icin gecerli atanmis modeller. bos liste = kisit yok. */
export function sohbetAdaylari(cfg: PurposeConfig, mevcut: string[]): string[] {
  const istenen = cfg.purposes.chat?.models ?? [];
  if (!istenen.length) return [];
  const kume = new Set(mevcut);
  return istenen.filter((r) => kume.has(r));
}

/**
 * istekteki enabled listesini amac listesiyle kesistirir.
 * null = kisit yok; bos dizi = amac disi model istendi (hata).
 */
export function chatSinirla(
  cfg: PurposeConfig,
  mevcut: string[],
  enabled?: string[],
): string[] | null {
  const aday = sohbetAdaylari(cfg, mevcut);
  if (!aday.length) return null;
  if (!enabled?.length) return aday;
  return enabled.filter((r) => aday.includes(r));
}

/** gorev icin atanmis model. yoksa null (tasks.json varsayilani kullanilir). */
export function gorevModeli(
  cfg: PurposeConfig,
  ad: string,
  providers: ProviderDef[],
): { providerId: string; model: string } | null {
  const ref = cfg.purposes[ad]?.models?.[0];
  if (!ref) return null;
  const p = refAyir(ref);
  if (!p) return null;
  if (!providers.some((x) => x.id === p.provider)) return null;
  return { providerId: p.provider, model: p.model };
}

const REF_KURAL = /^[a-z0-9][a-z0-9._-]*\/[^\s/]+(\/[^\s/]+)*$/i;
const AMAC_KURAL = /^[a-z][a-z0-9_-]*$/;

export function refGecerli(ref: string): boolean {
  return REF_KURAL.test(ref);
}

/** govdeyi dogrular; bilinmeyen amac ve bozuk ref kabul edilmez. taban verilirse digerleri korunur. */
export function amaclariDogrula(
  govde: unknown,
  taban?: PurposeConfig,
): { ok: true; cfg: PurposeConfig } | { ok: false; message: string } {
  if (typeof govde !== "object" || govde === null) {
    return { ok: false, message: "govde nesne degil" };
  }
  const v = govde as Record<string, unknown>;
  const ham = v.purposes;
  if (typeof ham !== "object" || ham === null) {
    return { ok: false, message: "purposes alani yok" };
  }

  const cfg: PurposeConfig = { format: "sakai/pools/purposes/1", purposes: {} };
  for (const a of AMACLAR) {
    cfg.purposes[a] = {
      label: AMAC_ETIKET[a],
      models: [...(taban?.purposes[a]?.models ?? [])],
    };
  }

  for (const [ad, deger] of Object.entries(ham as Record<string, unknown>)) {
    if (!AMAC_KURAL.test(ad)) return { ok: false, message: `gecersiz amac: ${ad}` };
    if (!(AMACLAR as readonly string[]).includes(ad)) {
      return { ok: false, message: `bilinmeyen amac: ${ad}` };
    }
    if (typeof deger !== "object" || deger === null) {
      return { ok: false, message: `amac nesne degil: ${ad}` };
    }
    const modeller = (deger as Record<string, unknown>).models;
    if (!Array.isArray(modeller)) {
      return { ok: false, message: `models dizisi yok: ${ad}` };
    }
    if (modeller.length > 64) return { ok: false, message: `cok fazla model: ${ad}` };

    const temiz: string[] = [];
    for (const m of modeller) {
      if (typeof m !== "string" || !REF_KURAL.test(m)) {
        return { ok: false, message: `gecersiz model: ${String(m)}` };
      }
      if (!temiz.includes(m)) temiz.push(m);
    }
    if (ad !== "chat" && temiz.length > 1) temiz.length = 1;
    cfg.purposes[ad] = { label: AMAC_ETIKET[ad as Amac] ?? ad, models: temiz };
  }

  return { ok: true, cfg };
}

/** tasks.json varsayilan modeli (amac bos ise). */
export function gorevVarsayilani(def: TaskDef): { providerId: string; model: string } {
  return { providerId: def.provider, model: def.model };
}
