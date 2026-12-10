// index.ts - kutuphanenin tek girisi
//   const sakai = new Sakai({ providers, models, keys });
//   const cevap = await sakai.run(istek);

import type { ModelDef, ProviderDef } from "@sakai/pools";
import type { Resolved } from "@sakai/protocol";
import { buildRegistry, resolve } from "@sakai/registry";
import type { Deps } from "@sakai/pipeline";
import { runOnce, runStream } from "@sakai/pipeline";
import type { SakaiEvent, SakaiRequest, SakaiResponse, ToolDef } from "@sakai/protocol";

export type SakaiOptions = {
  providers: ProviderDef[];
  models: ModelDef[];
  tools?: ToolDef[];
  runTask?: (name: string, args: unknown) => Promise<unknown>;
  stopTool?: string;
  keys: Record<string, string>;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

export class Sakai {
  private deps: Deps;

  constructor(opts: SakaiOptions) {
    this.deps = {
      registry: buildRegistry(opts.providers, opts.models, opts.keys),
      fetch: opts.fetch ?? globalThis.fetch,
      timeoutMs: opts.timeoutMs ?? 300000,
      tools: opts.tools ?? [],
      runTask: opts.runTask,
      stopTool: opts.stopTool,
    };
  }

  run(req: SakaiRequest): Promise<SakaiResponse> {
    return runOnce(this.deps, req);
  }

  stream(req: SakaiRequest): AsyncGenerator<SakaiEvent> {
    return runStream(this.deps, req);
  }

  resolve(ref: string): Resolved | null {
    return resolve(this.deps.registry, ref);
  }

  models(): { ref: string; provider: string; native: string }[] {
    return this.deps.registry.items.map((i) => ({
      ref: i.alias,
      provider: i.cfg.id,
      native: i.model.native,
    }));
  }
}

// --- tipler ---

export type {
  ProviderConfig,
  ModelEntry,
  Capability,
  Adapter,
  NativeCall,
  StreamState,
  Resolved,
  Registry,
} from "@sakai/protocol";

export type { ProviderDef, ModelDef, Pools } from "@sakai/pools";

export type {
  SakaiRequest,
  SakaiResponse,
  SakaiEvent,
  SakaiError,
  Finish,
  ErrorCode,
} from "@sakai/protocol";

export type {
  Block as SakaiBlock,
  Message as SakaiMessage,
  Tool as SakaiTool,
  Usage as SakaiUsage,
} from "@sakai/protocol";

export { VERSION } from "@sakai/protocol";
