// out/google.ts - v1 -> Gemini
// Yol: POST {baseUrl}/models/{native}:generateContent
// Akis: ...:streamGenerateContent?alt=sse
// Kural: ag yok, log yok.

import type { Block, Finish, SakaiEvent, SakaiRequest, Tool } from "@sakai/protocol";
import type { Adapter, Capability, ModelEntry, StreamState } from "@sakai/protocol";
import { joinUrl } from "@sakai/util";
import {
  arr,
  concatText,
  dataUrl,
  inlineBytes,
  json,
  MAX_INLINE_BYTES,
  num,
  rec,
  text,
  toolCallsOf,
} from "@sakai/util";

const DROP = new Set([
  "$schema",
  "$id",
  "additionalProperties",
  "definitions",
  "$defs",
  "examples",
  "default",
]);

export function cleanSchema(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(cleanSchema);
  if (typeof v !== "object" || v === null) return v;

  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (k === "$ref") return { type: "object" };
    if (DROP.has(k)) continue;
    out[k] = cleanSchema(val);
  }
  return out;
}

function mapFinish(v: unknown): Finish {
  if (v === "MAX_TOKENS") return "length";
  if (v === "SAFETY" || v === "RECITATION" || v === "BLOCKLIST") return "content_filter";
  return "stop";
}

function partsOf(blocks: Block[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const b of blocks) {
    if (b.type === "text") {
      out.push({ text: b.text });
      continue;
    }
    if (b.type === "toolCall") continue;
    const d = dataUrl(b.url);
    if (!d) continue; // supports() reddeder
    const mime =
      b.type === "image" ? d.mediaType || "image/jpeg" : d.mediaType;
    out.push({ inline_data: { mime_type: mime, data: d.data } });
  }
  return out;
}

type GContent = { role: "user" | "model"; parts: Record<string, unknown>[] };

function push(list: GContent[], role: "user" | "model", parts: Record<string, unknown>[]): void {
  if (!parts.length) return;
  const last = list[list.length - 1];
  if (last && last.role === role) last.parts.push(...parts);
  else list.push({ role, parts });
}

function nameMap(req: SakaiRequest): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of req.messages) {
    if (m.role !== "assistant") continue;
    for (const c of toolCallsOf(m.content)) map.set(c.id, c.name);
  }
  return map;
}

export const google: Adapter = {
  name: "google",

  build(req, model, cfg) {
    const contents: GContent[] = [];
    const names = nameMap(req);

    for (const m of req.messages) {
      if (m.role === "tool") {
        const name = names.get(m.callId) ?? "function";
        push(contents, "user", [
          { functionResponse: { name, response: { result: concatText(m.content) } } },
        ]);
      } else if (m.role === "assistant") {
        const parts = partsOf(m.content);
        for (const c of toolCallsOf(m.content)) {
          parts.push({ functionCall: { name: c.name, args: c.args ?? {} } });
        }
        push(contents, "model", parts);
      } else {
        push(contents, "user", partsOf(m.content));
      }
    }

    const suffix = req.stream
      ? "streamGenerateContent?alt=sse"
      : "generateContent";

    const body: Record<string, unknown> = { contents };
    if (req.instructions) body.systemInstruction = { parts: [{ text: req.instructions }] };

    const declarations = (req.tools ?? []).map((t: Tool) => ({
      name: t.name,
      description: t.description ?? "",
      parameters: cleanSchema(t.parameters),
    }));
    if (declarations.length) body.tools = [{ functionDeclarations: declarations }];

    const choice = req.toolChoice;
    if (choice !== undefined) {
      if (choice === "none") {
        body.toolConfig = { functionCallingConfig: { mode: "NONE" } };
      } else if (choice === "auto") {
        body.toolConfig = { functionCallingConfig: { mode: "AUTO" } };
      } else {
        body.toolConfig = {
          functionCallingConfig: { mode: "ANY", allowedFunctionNames: [choice.name] },
        };
      }
    }

    const gen: Record<string, unknown> = {};
    if (req.params?.temperature !== undefined) gen.temperature = req.params.temperature;
    if (req.params?.topP !== undefined) gen.topP = req.params.topP;
    const maxOut = req.params?.maxOutput ?? model.limits?.output;
    if (maxOut !== undefined) gen.maxOutputTokens = maxOut;
    if (req.params?.stop?.length) gen.stopSequences = req.params.stop;
    if (req.params?.seed !== undefined) gen.seed = req.params.seed;
    if (Object.keys(gen).length) body.generationConfig = gen;

    return {
      url: joinUrl(cfg.baseUrl, `/models/${encodeURIComponent(model.native)}:${suffix}`),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": cfg.key ?? "",
        ...(cfg.headers ?? {}),
      },
      body,
    };
  },

  parse(raw, model, meta) {
    const root = rec(raw);
    const cand = rec(arr(root.candidates)[0]);
    const content: Block[] = [];
    let index = 0;

    for (const item of arr(rec(cand.content).parts)) {
      const p = rec(item);
      if (typeof p.text === "string" && p.text) {
        content.push({ type: "text", text: p.text });
      } else if (p.functionCall) {
        const fc = rec(p.functionCall);
        content.push({
          type: "toolCall",
          id: `call_${index++}`,
          name: text(fc.name),
          args: rec(fc.args),
        });
      }
    }

    const usage = rec(root.usageMetadata);
    return {
      id: text(root.responseId),
      provider: meta.provider,
      native: model.native,
      content,
      finish: mapFinish(cand.finishReason),
      usage: {
        input: num(usage.promptTokenCount),
        output: num(usage.candidatesTokenCount),
      },
    };
  },

  parseEvent(line, state) {
    const t = line.trim();
    if (!t.startsWith("data:")) return [];

    const data = t.slice(5).trim();
    if (!data || data === "[DONE]") return [];

    let raw: unknown;
    try {
      raw = JSON.parse(data);
    } catch {
      return [];
    }

    const root = rec(raw);
    const cand = rec(arr(root.candidates)[0]);
    const out: SakaiEvent[] = [];

    for (const item of arr(rec(cand.content).parts)) {
      const p = rec(item);
      if (typeof p.text === "string" && p.text) {
        out.push({ type: "text", text: p.text });
      } else if (p.functionCall) {
        const fc = rec(p.functionCall);
        const index = state.tools.size;
        const id = `call_${index}`;
        const name = text(fc.name);
        state.tools.set(index, { id, name, args: "" });
        out.push({ type: "tool", phase: "start", index, id, name });
        out.push({ type: "tool", phase: "args", index, text: json(rec(fc.args)) });
        out.push({ type: "tool", phase: "end", index });
      }
    }

    if (typeof cand.finishReason === "string" && cand.finishReason) {
      state.finish = mapFinish(cand.finishReason);
    }

    const usage = rec(root.usageMetadata);
    if (usage.promptTokenCount !== undefined) {
      state.usage = {
        input: num(usage.promptTokenCount),
        output: num(usage.candidatesTokenCount),
      };
    }

    return out;
  },

  error(status, body, provider) {
    const root = rec(body);
    const err = rec(root.error);
    const message = text(err.message) || `HTTP ${status}`;

    let code: "bad_request" | "auth" | "not_found" | "rate" | "timeout" | "upstream" =
      "upstream";
    if (status === 400 || status === 422) code = "bad_request";
    else if (status === 401 || status === 403) code = "auth";
    else if (status === 404) code = "not_found";
    else if (status === 429) code = "rate";
    else if (status === 504) code = "timeout";

    return { code, message, provider };
  },

  supports(req, model) {
    const need: Capability[] = ["text"];
    if (req.stream) need.push("stream");
    if (req.tools?.length) need.push("tools");

    for (const m of req.messages) {
      for (const b of m.content) {
        if (b.type === "text" || b.type === "toolCall") continue;
        if (!dataUrl(b.url)) {
          return {
            code: "unsupported",
            message: `google url ${b.type} almaz, base64 gerekir`,
          };
        }
        if (inlineBytes(b.url) > MAX_INLINE_BYTES) {
          return {
            code: "unsupported",
            message: `medya cok buyuk: ${b.type} ${MAX_INLINE_BYTES} bayt siniri`,
          };
        }
        need.push(b.type);
      }
    }

    const missing = need.find((c) => !model.capabilities.includes(c));
    if (!missing) return null;
    return { code: "unsupported", message: `model yetmez: ${missing}` };
  },
};

// Google akista [DONE] gondermez. Akis bitince bunu cagir.
export function closeGoogle(state: StreamState): SakaiEvent[] {
  if (state.ended) return [];
  state.ended = true;
  return [{ type: "done", finish: state.finish ?? "stop", usage: state.usage }];
}
