// @sakai/protocol - v1 dili + cekirdek sozlesmeleri
// Kural: bu paket hicbir sey import etmez.

export const VERSION = "v1" as const;

// --- icerik ---

export type Block =
  | { type: "text"; text: string }
  | { type: "image"; url: string }
  | { type: "audio"; url: string }
  | { type: "video"; url: string }
  | { type: "file"; url: string; name?: string }
  | { type: "toolCall"; id: string; name: string; args: unknown };

export type Message =
  | { role: "user"; content: Block[] }
  | { role: "assistant"; content: Block[] }
  | { role: "tool"; callId: string; content: Block[] };

export type Tool = {
  name: string;
  description?: string;
  parameters: Record<string, unknown>;
};

export type Params = {
  temperature?: number;
  topP?: number;
  maxOutput?: number;
  stop?: string[];
  seed?: number;
};

// --- zeka ayarlari (3 kayar) ---

export type Level = "low" | "medium" | "high";

/** zeka secimi: auto ise sistem karar verir */
export type Tier = Level | "auto";

export type Reasoning = {
  /** model sikleti: hangi gruptan secilecek; auto = serbest */
  tier?: Tier;
  /** native muhakeme token butcesi: 3k / 5k / 8k */
  effort?: Level;
  /** modele ozel butce; secilen ref varsa bu kazanir */
  perModel?: Record<string, Level>;
  /** yapay muhakeme turu: 2 / 4 / 6 */
  rounds?: Level;
  /** medya yardimcilari kullanilsin mi (varsayilan acik) */
  modality?: boolean;
  /** yalniz bu modeller arasindan sec */
  enabled?: string[];
  /** secimi bolt + decider yapsin */
  judge?: boolean;
};

export type SakaiRequest = {
  version: typeof VERSION;
  target?: string;
  instructions?: string;
  session?: string;
  stream?: boolean;
  messages: Message[];
  tools?: Tool[];
  toolChoice?: "auto" | "none" | { name: string };
  params?: Params;
  reasoning?: Reasoning;
  regen?: boolean;
};

export type Finish = "stop" | "length" | "tool" | "content_filter";
export type Usage = { input: number; output: number };

export type SakaiResponse = {
  id: string;
  provider: string;
  native: string;
  content: Block[];
  finish: Finish;
  usage: Usage;
};

export type ErrorCode =
  | "bad_request"
  | "auth"
  | "not_found"
  | "unsupported"
  | "rate"
  | "timeout"
  | "upstream"
  | "internal";

export type SakaiError = { code: ErrorCode; message: string; provider?: string };

export type SakaiEvent =
  | { type: "start"; id: string; provider: string; native: string }
  | { type: "text"; text: string }
  | { type: "tool"; phase: "start"; index: number; id: string; name: string }
  | { type: "tool"; phase: "args"; index: number; text: string }
  | { type: "tool"; phase: "end"; index: number }
  | { type: "done"; finish: Finish; usage: Usage }
  | { type: "error"; error: SakaiError };

// --- havuz verisi ---

export type Capability =
  | "text"
  | "image"
  | "audio"
  | "video"
  | "file"
  | "tools"
  | "stream"
  | "json";

export type ProviderDef = {
  id: string;
  adapter: string;
  baseUrl: string;
  keyEnv: string;
  headers?: Record<string, string>;
  options?: Record<string, unknown>;
};

export type ModelDef = {
  ref: string;
  provider: string;
  native: string;
  caps: Capability[];
  tags?: string[];
  tier?: Level;
  limits?: { context?: number; output?: number };
};

export type Pools = {
  providers: ProviderDef[];
  models: ModelDef[];
  tools: ToolDef[];
  tasks: TaskDef[];
  workflows: WorkflowDef[];
  agents: AgentDef[];
  swarms: SwarmDef[];
};

// --- siklet havuzu (model guruplari) ---

export type TierConfig = {
  format?: string;
  tiers: Record<Level, { label?: string; desc?: string; models: string[] }>;
  modality?: {
    read?: Partial<Record<"image" | "audio" | "video", { low?: string; high?: string }>>;
    write?: string;
  };
};

// --- etken / is akisi / suru ---

export type AgentDef = {
  id: string;
  name: string;
  description?: string;
  instructions: string;
  /** acik model ref'i; bos ise siklet ile secilir */
  model?: string;
  tier?: Level;
  tools?: string[];
  params?: Params;
};

export type WorkflowStep = {
  id: string;
  agent?: string;
  task?: string;
  /** {{soru}} ve {{adimCikti}} yer tutuculari */
  input?: string;
  /** bu adimin ciktisi hangi adla saklanacak */
  output?: string;
};

export type WorkflowDef = {
  id: string;
  name: string;
  description?: string;
  steps: WorkflowStep[];
};

export type SwarmDef = {
  id: string;
  name: string;
  description?: string;
  agents: string[];
  strategy: "sequential" | "parallel" | "consensus";
  /** sonucu toplayan ajan */
  judge?: string;
  rounds?: number;
};

// --- gorev havuzu (sohbet olmayan modeller) ---

export type TaskKind = "decisions" | "pii" | "safety" | "translate" | "embed" | "rerank";

export type TaskDef = {
  name: string;
  kind: TaskKind;
  provider: string;
  model: string;
  options?: Record<string, unknown>;
};

// --- arac havuzu ---

export type ToolDef = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  kind: "builtin" | "http" | "task";
  task?: string;
  builtin?: string;
  request?: {
    method?: "GET" | "POST";
    url: string;
    headers?: Record<string, string>;
    allowHosts?: string[];
  };
};

// --- adaptor sozlesmesi ---

export type ModelEntry = {
  native: string;
  capabilities: Capability[];
  tags?: string[];
  tier?: Level;
  limits?: { context?: number; output?: number };
};

export type ProviderConfig = ProviderDef & { key?: string };

export type NativeCall = {
  url: string;
  method: "POST";
  headers: Record<string, string>;
  body: unknown;
};

export type StreamState = {
  id: string;
  finish: Finish | null;
  usage: Usage;
  tools: Map<number, { id: string; name: string; args: string }>;
  blocks: Map<number, "text" | "tool">;
  ended: boolean;
};

export interface Adapter {
  name: string;
  build(req: SakaiRequest, model: ModelEntry, cfg: ProviderConfig, session: string): NativeCall;
  parse(json: unknown, model: ModelEntry, meta: { provider: string; alias: string }): SakaiResponse;
  parseEvent(line: string, state: StreamState): SakaiEvent[];
  error(status: number, body: unknown, provider: string): SakaiError;
  supports(req: SakaiRequest, model: ModelEntry, cfg?: ProviderConfig): SakaiError | null;
}

export type Resolved = { cfg: ProviderConfig; alias: string; model: ModelEntry };
export type Registry = { items: Resolved[] };
