// index.ts - kutuphanenin tek girisi
//   const sakai = new Sakai({ providers, models, keys });
//   const cevap = await sakai.run(istek);

import type { ModelDef, ProviderDef } from "@sakai/pools";
import type { Resolved } from "@sakai/protocol";
import { buildRegistry, resolve } from "@sakai/registry";
import type { Deps } from "@sakai/pipeline";
import { runOnce, runStream } from "@sakai/pipeline";
import type { SakaiEvent, SakaiRequest, SakaiResponse, Tool } from "@sakai/protocol";

export type SakaiOptions = {
  providers: ProviderDef[];
  models: ModelDef[];
  keys: Record<string, string>;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** uygulama araclari (model "tools" yetenegine sahipse LLM'e sunulur) */
  tools?: Tool[];
  runTool?: (name: string, args: unknown) => Promise<string>;
  maxToolRounds?: number;
};

export class Sakai {
  private deps: Deps;

  constructor(opts: SakaiOptions) {
    this.deps = {
      registry: buildRegistry(opts.providers, opts.models, opts.keys),
      fetch: opts.fetch ?? globalThis.fetch,
      timeoutMs: opts.timeoutMs ?? 300000,
      tools: opts.tools,
      runTool: opts.runTool,
      maxToolRounds: opts.maxToolRounds,
    };
  }

  run(req: SakaiRequest): Promise<SakaiResponse> {
    return runOnce(this.deps, req);
  }

  stream(req: SakaiRequest): AsyncIterable<SakaiEvent> {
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
  ToolTrace,
} from "@sakai/protocol";

export type {
  Block as SakaiBlock,
  Message as SakaiMessage,
  Usage as SakaiUsage,
} from "@sakai/protocol";

export { VERSION } from "@sakai/protocol";
