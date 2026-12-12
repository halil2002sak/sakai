// @sakai/pools - havuz dosyalarini okur (yalniz sunucu tarafi)
// Kutuphane saf kalir; dosya okuma burada.

import type {
  AgentDef,
  ModelDef,
  Pools,
  ProviderDef,
  SwarmDef,
  TaskDef,
  TierConfig,
  ToolDef,
  WorkflowDef,
} from "@sakai/protocol";
import {
  AMACLAR,
  AMAC_ETIKET,
  refGecerli,
  varsayilanAmaclar,
  type Amac,
  type PurposeConfig,
} from "./purposes";

export type {
  ProviderDef,
  ModelDef,
  TaskDef,
  Pools,
  TierConfig,
  AgentDef,
  WorkflowDef,
  SwarmDef,
} from "@sakai/protocol";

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
    providers: await liste<ProviderDef>("providers", "providers"),
    models: await liste<ModelDef>("models", "models"),
    tools: await liste<ToolDef>("tools", "tools"),
    tasks: await liste<TaskDef>("tasks", "tasks"),
    workflows: await liste<WorkflowDef>("workflows", "workflows"),
    agents: await liste<AgentDef>("agents", "agents"),
    swarms: await liste<SwarmDef>("swarms", "swarms"),
  };
}

export * from "./purposes";

export async function loadPurposes(): Promise<PurposeConfig> {
  const dosya = Bun.file(`${POOLS_DIR}/purposes.json`);
  if (!(await dosya.exists())) return varsayilanAmaclar();
  try {
    const j = (await dosya.json()) as { purposes?: Record<string, { models?: unknown }> };
    const cfg = varsayilanAmaclar();
    for (const [ad, v] of Object.entries(j.purposes ?? {})) {
      if (!(AMACLAR as readonly string[]).includes(ad)) continue;
      const ham = Array.isArray(v?.models) ? v.models : [];
      const modeller = ham.filter((x): x is string => typeof x === "string" && refGecerli(x));
      cfg.purposes[ad] = {
        label: AMAC_ETIKET[ad as Amac],
        models: ad === "chat" ? modeller : modeller.slice(0, 1),
      };
    }
    return cfg;
  } catch {
    return varsayilanAmaclar();
  }
}
