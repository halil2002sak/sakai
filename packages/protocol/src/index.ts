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

export type SakaiRequest = {
  version: typeof VERSION;
  target?: string;
  instructions?: string;
  session?: string;
  stream?: boolean;
  messages: Message[];
  /** adaptor uyumu icin opsiyonel; basit akis kullanmaz */
  tools?: Tool[];
  toolChoice?: "auto" | "none" | { name: string };
  /** true/false ise modelin dusunme modunu ac/kapat (destekleyen modellerde) */
  thinking?: boolean;
  /** istek basina arac turu siniri (yoksa varsayilan 6) */
  maxToolRounds?: number;
  params?: Params;
  regen?: boolean;
};

export type Finish = "stop" | "length" | "tool" | "content_filter";
export type Usage = { input: number; output: number };

export type ToolTrace = {
  id: string;
  name: string;
  args: unknown;
  output: string;
  isError?: boolean;
  ms?: number;
};

export type SakaiResponse = {
  id: string;
  provider: string;
  native: string;
  content: Block[];
  finish: Finish;
  usage: Usage;
  /** Arac turu olduysa cagri/sonuc izleri */
  tools?: ToolTrace[];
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
  | {
      type: "tool";
      phase: "result";
      index: number;
      id: string;
      name: string;
      args: unknown;
      output: string;
      isError?: boolean;
      ms?: number;
    }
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
  /** bos ise anahtar gerekmez (orn. yerel LM Studio) */
  keyEnv?: string;
  headers?: Record<string, string>;
  options?: Record<string, unknown>;
};

export type ModelDef = {
  ref: string;
  provider: string;
  native: string;
  caps: Capability[];
  tags?: string[];
  limits?: { context?: number; output?: number };
};

export type Pools = {
  providers: ProviderDef[];
  models: ModelDef[];
};

// --- adaptor sozlesmesi ---

export type ModelEntry = {
  native: string;
  capabilities: Capability[];
  tags?: string[];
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
