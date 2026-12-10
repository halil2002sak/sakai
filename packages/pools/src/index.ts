// @sakai/pools - havuz dosyalarini okur (yalniz sunucu tarafi)
// Kutuphane saf kalir; dosya okuma burada.

import type { Pools, TierConfig } from "@sakai/protocol";

export type { ProviderDef, ModelDef, TaskDef, Pools, TierConfig } from "@sakai/protocol";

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

export async function loadTiers(): Promise<TierConfig | null> {
  const dosya = Bun.file(`${POOLS_DIR}/tiers.json`);
  if (!(await dosya.exists())) return null;
  try {
    return (await dosya.json()) as TierConfig;
  } catch {
    return null;
  }
}

export async function loadPools(): Promise<Pools> {
  return {
    providers: await liste("providers", "providers"),
    models: await liste("models", "models"),
    tools: await liste("tools", "tools"),
    tasks: await liste("tasks", "tasks"),
    workflows: await liste("workflows", "workflows"),
    agents: await liste("agents", "agents"),
    swarms: await liste("swarms", "swarms"),
  };
}
