// @sakai/pools - havuz dosyalarini okur (yalniz sunucu tarafi)
// Sade model: providers.json + models.json

import type { ModelDef, Pools, ProviderDef } from "@sakai/protocol";

export type { ProviderDef, ModelDef, Pools } from "@sakai/protocol";

export const POOLS_DIR = process.env.SAKAI_POOLS ?? "pools";

async function liste<T>(ad: string, anahtar: string): Promise<T[]> {
  const dosya = Bun.file(`${POOLS_DIR}/${ad}.json`);
  if (!(await dosya.exists())) return [];
  try {
    const j = (await dosya.json()) as Record<string, unknown>;
    const v = j[anahtar];
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
}

export async function loadPools(): Promise<Pools> {
  return {
    providers: await liste<ProviderDef>("providers", "providers"),
    models: await liste<ModelDef>("models", "models"),
  };
}
