// out/openai.ts - v1 -> OpenAI uyumlu saglayici
// Yol: POST {baseUrl}/chat/completions
// Kural: ag yok, log yok.

import type {
  Block,
  Finish,
  SakaiEvent,
  SakaiRequest,
  SakaiResponse,
  Tool,
} from "@sakai/protocol";
import type {
  Adapter,
  Capability,
  ModelEntry,
  NativeCall,
  ProviderConfig,
  StreamState,
} from "@sakai/protocol";
import { joinUrl } from "@sakai/util";
import {
  arr,
  audioFormat,
  concatText,
  dataUrl,
  json,
  num,
  parseArgs,
  rec,
  text,
  toolCallsOf,
} from "@sakai/util";

export type MediaStyle = { audio?: string; video?: string };

export function mediaStyle(cfg?: ProviderConfig): MediaStyle {
  const media = rec(rec(cfg?.options).media);
  return {
    audio: text(media.audio) || undefined,
    video: text(media.video) || undefined,
  };
}

export function mapFinish(v: unknown): Finish {
  if (v === "length") return "length";
  if (v === "tool_calls" || v === "function_call") return "tool";
  if (v === "content_filter") return "content_filter";
  return "stop";
}

function mediaUrl(dir: string, url: string): Record<string, unknown> {
  return { type: dir, [dir]: { url } };
}

function blocksToContent(
  blocks: Block[],
  style: MediaStyle,
): string | Record<string, unknown>[] {
  if (blocks.every((b) => b.type === "text")) return concatText(blocks);

  const out: Record<string, unknown>[] = [];
  for (const b of blocks) {
    if (b.type === "text") {
      out.push({ type: "text", text: b.text });
    } else if (b.type === "image") {
      out.push(mediaUrl("image_url", b.url));
    } else if (b.type === "audio") {
      if (style.audio) {
        out.push(mediaUrl(style.audio, b.url));
      } else {
        const d = dataUrl(b.url);
        if (d) {
          out.push({
            type: "input_audio",
            input_audio: { data: d.data, format: audioFormat(d.mediaType) },
          });
        }
      }
    } else if (b.type === "video") {
      if (style.video) out.push(mediaUrl(style.video, b.url));
    }
  }
  return out;
}

function messagesOf(req: SakaiRequest, style: MediaStyle): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  if (req.instructions) out.push({ role: "system", content: req.instructions });

  for (const m of req.messages) {
    if (m.role === "tool") {
      out.push({ role: "tool", tool_call_id: m.callId, content: concatText(m.content) });
      continue;
    }
    if (m.role === "assistant") {
      const calls = toolCallsOf(m.content);
      const body = concatText(m.content);
      const msg: Record<string, unknown> = {
        role: "assistant",
        content: body || calls.length === 0 ? body : null,
      };
      if (calls.length) {
        msg.tool_calls = calls.map((c) => ({
          id: c.id,
          type: "function",
          function: { name: c.name, arguments: json(c.args ?? {}) },
        }));
      }
      out.push(msg);
      continue;
    }
    out.push({ role: "user", content: blocksToContent(m.content, style) });
  }
  return out;
}

function toolsOf(tools: Tool[]): Record<string, unknown>[] {
  return tools.map((t) => ({
    type: "function",
    function: {
      name: t.name,
      description: t.description ?? "",
      parameters: t.parameters,
    },
  }));
}

function choiceOf(c: SakaiRequest["toolChoice"]): unknown {
  if (c === undefined) return undefined;
  if (c === "auto" || c === "none") return c;
  return { type: "function", function: { name: c.name } };
}

function paramsOf(p: SakaiRequest["params"], model: ModelEntry): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!p) return out;
  if (p.temperature !== undefined) out.temperature = p.temperature;
  if (p.topP !== undefined) out.top_p = p.topP;
  const maxOut = p.maxOutput ?? model.limits?.output;
  if (maxOut !== undefined) out.max_tokens = maxOut;
  if (p.stop?.length) out.stop = p.stop;
  if (p.seed !== undefined) out.seed = p.seed;
  return out;
}

export const openai: Adapter = {
  name: "openai",

  build(req, model, cfg, session) {
    const body: Record<string, unknown> = {
      model: model.native,
      messages: messagesOf(req, mediaStyle(cfg)),
      ...paramsOf(req.params, model),
    };
    if (req.stream) {
      body.stream = true;
      body.stream_options = { include_usage: true };
    }
    if (req.thinking !== undefined) body.chat_template_kwargs = { enable_thinking: req.thinking };
    if (req.tools?.length) body.tools = toolsOf(req.tools);
    const ch = choiceOf(req.toolChoice);
    if (ch !== undefined) body.tool_choice = ch;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(cfg.key ? { Authorization: `Bearer ${cfg.key}` } : {}),
      ...(cfg.headers ?? {}),
    };

    const sessionHeader = text(rec(cfg.options).sessionHeader);
    if (sessionHeader && session) headers[sessionHeader] = session;

    return {
      url: joinUrl(cfg.baseUrl, "/chat/completions"),
      method: "POST",
      headers,
      body,
    };
  },

  parse(raw, model, meta) {
    const root = rec(raw);
    const choice = rec(arr(root.choices)[0]);
    const msg = rec(choice.message);
    const content: Block[] = [];

    const body = text(msg.content);
    if (body) content.push({ type: "text", text: body });

    for (const item of arr(msg.tool_calls)) {
      const tc = rec(item);
      const fn = rec(tc.function);
      content.push({
        type: "toolCall",
        id: text(tc.id),
        name: text(fn.name),
        args: parseArgs(text(fn.arguments)),
      });
    }

    const usage = rec(root.usage);
    return {
      id: text(root.id),
      provider: meta.provider,
      native: model.native,
      content,
      finish: mapFinish(choice.finish_reason),
      usage: { input: num(usage.prompt_tokens), output: num(usage.completion_tokens) },
    };
  },

  parseEvent(line, state) {
    const t = line.trim();
    if (!t || t.startsWith(":")) return [];

    const data = t.startsWith("data:") ? t.slice(5).trim() : t;
    if (data === "[DONE]") return closeStream(state);

    let raw: unknown;
    try {
      raw = JSON.parse(data);
    } catch {
      return [];
    }

    const out: SakaiEvent[] = [];
    const root = rec(raw);
    const choice = rec(arr(root.choices)[0]);
    const delta = rec(choice.delta);

    const piece = text(delta.content);
    if (piece) out.push({ type: "text", text: piece });

    for (const item of arr(delta.tool_calls)) {
      const tc = rec(item);
      const index = num(tc.index);
      const fn = rec(tc.function);
      const id = text(tc.id);
      const name = text(fn.name);

      let slot = state.tools.get(index);
      if (!slot) {
        slot = { id: "", name: "", args: "" };
        state.tools.set(index, slot);
      }
      const oncekiId = slot.id;
      const oncekiAd = slot.name;
      if (id && !slot.id) slot.id = id;
      if (name) slot.name += name;
      if ((slot.id || slot.name) && !(oncekiId || oncekiAd)) {
        out.push({ type: "tool", phase: "start", index, id: slot.id, name: slot.name });
      }
      const chunk = text(fn.arguments);
      if (chunk) {
        slot.args += chunk;
        out.push({ type: "tool", phase: "args", index, text: chunk });
      }
    }

    const fin = choice.finish_reason;
    if (typeof fin === "string" && fin) state.finish = mapFinish(fin);

    const usage = rec(root.usage);
    if (typeof usage.prompt_tokens === "number") {
      state.usage = {
        input: num(usage.prompt_tokens),
        output: num(usage.completion_tokens),
      };
    }

    return out;
  },

  error(status, body, provider) {
    const root = rec(body);
    const inner = rec(root.error);
    const message = text(inner.message) || text(root.message) || `HTTP ${status}`;

    let code: "bad_request" | "auth" | "not_found" | "rate" | "timeout" | "upstream" =
      "upstream";
    if (status === 400 || status === 422) code = "bad_request";
    else if (status === 401 || status === 403) code = "auth";
    else if (status === 404) code = "not_found";
    else if (status === 408 || status === 504) code = "timeout";
    else if (status === 429) code = "rate";

    return { code, message, provider };
  },

  supports(req, model, cfg) {
    const style = mediaStyle(cfg);
    const need: Capability[] = ["text"];
    if (req.stream) need.push("stream");
    if (req.tools?.length) need.push("tools");

    for (const m of req.messages) {
      for (const b of m.content) {
        if (b.type === "image") need.push("image");
        else if (b.type === "audio") {
          if (!style.audio && !dataUrl(b.url)) {
            return { code: "unsupported", message: "openai url ses almaz, base64 gerekir" };
          }
          need.push("audio");
        } else if (b.type === "video") {
          if (!style.video) {
            return { code: "unsupported", message: "bu saglayici video almaz" };
          }
          need.push("video");
        } else if (b.type === "file") {
          return { code: "unsupported", message: "openai chat dosya almaz" };
        }
      }
    }

    const missing = need.find((c) => !model.capabilities.includes(c));
    if (!missing) return null;
    return { code: "unsupported", message: `model yetmez: ${missing}` };
  },
};

// Akis [DONE] gelmeden biterse de cagrilabilir.
export function closeStream(state: StreamState): SakaiEvent[] {
  if (state.ended) return [];
  state.ended = true;

  const out: SakaiEvent[] = [];
  for (const index of state.tools.keys()) {
    out.push({ type: "tool", phase: "end", index });
  }
  out.push({ type: "done", finish: state.finish ?? "stop", usage: state.usage });
  return out;
}
