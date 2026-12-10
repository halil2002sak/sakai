// out/anthropic.ts - v1 -> Anthropic Messages
// Yol: POST {baseUrl}/messages
// Kural: ag yok, log yok.

import type { Block, Finish, SakaiEvent, SakaiRequest, Tool } from "@sakai/protocol";
import type { Adapter, Capability, ModelEntry, StreamState } from "@sakai/protocol";
import { joinUrl } from "@sakai/util";
import { arr, concatText, num, rec, text, toolCallsOf } from "@sakai/util";

const VERSION = "2023-06-01";
const DEFAULT_MAX = 4096;

function mapStop(v: unknown): Finish {
  if (v === "max_tokens") return "length";
  if (v === "tool_use") return "tool";
  return "stop";
}

function blocksOf(blocks: Block[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const b of blocks) {
    if (b.type === "text") out.push({ type: "text", text: b.text });
    else if (b.type === "image") {
      const [head, data] = b.url.split(",", 2);
      if (b.url.startsWith("data:") && data) {
        const mediaType = head?.split(";")[0]?.split(":")[1] ?? "image/jpeg";
        out.push({ type: "image", source: { type: "base64", media_type: mediaType, data } });
      } else {
        out.push({ type: "image", source: { type: "url", url: b.url } });
      }
    }
    // audio/video/file: supports() reddeder
  }
  return out;
}

function assistantBlocks(blocks: Block[]): Record<string, unknown>[] {
  const out = blocksOf(blocks);
  for (const c of toolCallsOf(blocks)) {
    out.push({ type: "tool_use", id: c.id, name: c.name, input: c.args ?? {} });
  }
  return out;
}

type AMsg = { role: "user" | "assistant"; content: Record<string, unknown>[] };

function push(list: AMsg[], role: "user" | "assistant", blocks: Record<string, unknown>[]): void {
  if (!blocks.length) return;
  const last = list[list.length - 1];
  if (last && last.role === role) last.content.push(...blocks);
  else list.push({ role, content: blocks });
}

function toolsOf(tools: Tool[] | undefined): Record<string, unknown>[] | undefined {
  if (!tools?.length) return undefined;
  return tools.map((t) => ({
    name: t.name,
    description: t.description ?? "",
    input_schema: t.parameters,
  }));
}

function choiceOf(c: SakaiRequest["toolChoice"]): Record<string, unknown> | undefined {
  if (c === undefined) return undefined;
  if (c === "auto") return { type: "auto" };
  if (c === "none") return { type: "none" };
  return { type: "tool", name: c.name };
}

export const anthropic: Adapter = {
  name: "anthropic",

  build(req, model, cfg) {
    const messages: AMsg[] = [];

    for (const m of req.messages) {
      if (m.role === "tool") {
        push(messages, "user", [
          { type: "tool_result", tool_use_id: m.callId, content: concatText(m.content) },
        ]);
      } else if (m.role === "assistant") {
        push(messages, "assistant", assistantBlocks(m.content));
      } else {
        push(messages, "user", blocksOf(m.content));
      }
    }

    const body: Record<string, unknown> = {
      model: model.native,
      max_tokens: req.params?.maxOutput ?? model.limits?.output ?? DEFAULT_MAX,
      messages,
    };
    if (req.instructions) body.system = req.instructions;
    if (req.stream) body.stream = true;

    const tools = toolsOf(req.tools);
    if (tools) body.tools = tools;

    const choice = choiceOf(req.toolChoice);
    if (choice) body.tool_choice = choice;

    if (req.params?.temperature !== undefined) body.temperature = req.params.temperature;
    if (req.params?.topP !== undefined) body.top_p = req.params.topP;
    if (req.params?.stop?.length) body.stop_sequences = req.params.stop;

    return {
      url: joinUrl(cfg.baseUrl, "/messages"),
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.key ?? "",
        "anthropic-version": VERSION,
        ...(cfg.headers ?? {}),
      },
      body,
    };
  },

  parse(raw, model, meta) {
    const root = rec(raw);
    const content: Block[] = [];

    for (const item of arr(root.content)) {
      const b = rec(item);
      if (b.type === "text" && typeof b.text === "string" && b.text) {
        content.push({ type: "text", text: b.text });
      } else if (b.type === "tool_use") {
        content.push({ type: "toolCall", id: text(b.id), name: text(b.name), args: rec(b.input) });
      }
    }

    const usage = rec(root.usage);
    return {
      id: text(root.id),
      provider: meta.provider,
      native: model.native,
      content,
      finish: mapStop(root.stop_reason),
      usage: { input: num(usage.input_tokens), output: num(usage.output_tokens) },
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

    const ev = rec(raw);
    const type = text(ev.type);
    const out: SakaiEvent[] = [];

    if (type === "message_start") {
      const usage = rec(rec(ev.message).usage);
      state.usage = { input: num(usage.input_tokens), output: num(usage.output_tokens) };
      return out;
    }

    if (type === "content_block_start") {
      const index = num(ev.index);
      const block = rec(ev.content_block);
      if (text(block.type) === "tool_use") {
        const id = text(block.id);
        const name = text(block.name);
        state.blocks.set(index, "tool");
        state.tools.set(index, { id, name, args: "" });
        out.push({ type: "tool", phase: "start", index, id, name });
      } else {
        state.blocks.set(index, "text");
      }
      return out;
    }

    if (type === "content_block_delta") {
      const index = num(ev.index);
      const delta = rec(ev.delta);
      if (text(delta.type) === "text_delta") {
        out.push({ type: "text", text: text(delta.text) });
      } else if (text(delta.type) === "input_json_delta") {
        const chunk = text(delta.partial_json);
        const slot = state.tools.get(index);
        if (slot) slot.args += chunk;
        out.push({ type: "tool", phase: "args", index, text: chunk });
      }
      return out;
    }

    if (type === "content_block_stop") {
      const index = num(ev.index);
      if (state.blocks.get(index) === "tool") {
        out.push({ type: "tool", phase: "end", index });
      }
      return out;
    }

    if (type === "message_delta") {
      const delta = rec(ev.delta);
      if (typeof delta.stop_reason === "string") state.finish = mapStop(delta.stop_reason);
      const usage = rec(ev.usage);
      if (usage.output_tokens !== undefined) state.usage.output = num(usage.output_tokens);
      return out;
    }

    if (type === "message_stop") {
      if (!state.ended) {
        state.ended = true;
        out.push({ type: "done", finish: state.finish ?? "stop", usage: state.usage });
      }
      return out;
    }

    if (type === "error") {
      const err = rec(ev.error);
      state.ended = true;
      out.push({
        type: "error",
        error: { code: "upstream", message: text(err.message) || "anthropic error" },
      });
    }

    return out;
  },

  error(status, body, provider) {
    const root = rec(body);
    const err = rec(root.error);
    const message = text(err.message) || `HTTP ${status}`;

    let code: "bad_request" | "auth" | "not_found" | "rate" | "timeout" | "upstream" =
      "upstream";
    if (status === 400 || status === 413) code = "bad_request";
    else if (status === 401 || status === 403) code = "auth";
    else if (status === 404) code = "not_found";
    else if (status === 429 || status === 529) code = "rate";
    else if (status === 504) code = "timeout";

    return { code, message, provider };
  },

  supports(req, model) {
    const need: Capability[] = ["text"];
    if (req.stream) need.push("stream");
    if (req.tools?.length) need.push("tools");

    for (const m of req.messages) {
      for (const b of m.content) {
        if (b.type === "audio" || b.type === "video" || b.type === "file") {
          return { code: "unsupported", message: "anthropic ses/video/dosya almaz" };
        }
        if (b.type === "image") need.push("image");
      }
    }

    const missing = need.find((c) => !model.capabilities.includes(c));
    if (!missing) return null;
    return { code: "unsupported", message: `model yetmez: ${missing}` };
  },
};
