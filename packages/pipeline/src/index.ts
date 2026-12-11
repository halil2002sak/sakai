// pipeline.ts - tek akis: kontrol -> hedef -> cagir -> (arac) -> cevir
// Kural: ag disaridan gelir (deps.fetch).

import type {
  Block,
  Level,
  SakaiError,
  SakaiEvent,
  SakaiRequest,
  SakaiResponse,
  Tool,
  ToolDef,
} from "@sakai/protocol";
import { VERSION } from "@sakai/protocol";
import type { Adapter, Registry, Resolved } from "@sakai/protocol";
import { newStreamState, pick, resolve } from "@sakai/registry";
import { isSakaiError, toolCallsOf } from "@sakai/util";
import { runTool, toolBul } from "@sakai/tools";
import { anthropic } from "@sakai/adapter-anthropic";
import { google } from "@sakai/adapter-google";
import { openai } from "@sakai/adapter-openai";

const ADAPTERS: Record<string, Adapter> = { openai, anthropic, google };
const MAKS_TUR = 4;

// native muhakeme butcesi ve yapay muhakeme turu
const EFFORT_TOKENS: Record<Level, number> = { low: 3000, medium: 5000, high: 8000 };
const TUR_SAYISI: Record<Level, number> = { low: 2, medium: 4, high: 6 };

// modele sizan dusunce etiketleri gorunmesin
const DUSUNCE = /<think(?:ing)?[^>]*>[\s\S]*?<\/think(?:ing)?>/gi;
const DUSUNCE_ARTIK = /<\/?think(?:ing)?[^>]*>/gi;

export function effortTokens(level?: Level): number | null {
  return level ? EFFORT_TOKENS[level] : null;
}

export function roundsOf(req: SakaiRequest): number {
  const lv = req.reasoning?.rounds;
  return lv ? TUR_SAYISI[lv] : 0;
}

function butceNotu(req: SakaiRequest, alias?: string): string {
  const lv = (alias ? req.reasoning?.perModel?.[alias] : undefined) ?? req.reasoning?.effort;
  const n = effortTokens(lv);
  if (!n) return "";
  return `\n\nReasoning budget: keep your internal reasoning within ${n} tokens. Be dense, not long.`;
}

function turNotu(tur: number, toplam: number, butce: number | null): string {
  return (
    `\n\nBefore answering, work through the problem in short notes (step ${tur} of ${toplam}). ` +
    `Write compact plain-text notes${butce ? `, stay under ${butce} tokens` : ""}. ` +
    `The final answer comes later.`
  );
}

function metinOf(r: SakaiResponse): string {
  return r.content
    .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
}

export type Deps = {
  registry: Registry;
  fetch: typeof fetch;
  timeoutMs: number;
  tools?: ToolDef[];
  runTask?: (name: string, args: unknown) => Promise<unknown>;
  stopTool?: string;
};

const BLOK_TURLERI = new Set(["text", "image", "audio", "video", "file", "toolCall"]);

export function validate(req: SakaiRequest): SakaiError | null {
  if (!req || req.version !== VERSION) {
    return { code: "bad_request", message: "version v1 olmali" };
  }
  if (!Array.isArray(req.messages) || req.messages.length === 0) {
    return { code: "bad_request", message: "messages bos olamaz" };
  }
  for (const m of req.messages) {
    if (!Array.isArray(m.content)) {
      return { code: "bad_request", message: "content dizi olmali" };
    }
    if (m.role === "tool" && !m.callId) {
      return { code: "bad_request", message: "tool mesaji callId ister" };
    }
    for (const b of m.content) {
      if (!BLOK_TURLERI.has(b.type)) {
        return { code: "bad_request", message: `bilinmeyen blok: ${b.type}` };
      }
      if (b.type === "toolCall" && m.role !== "assistant") {
        return { code: "bad_request", message: "toolCall yalniz assistant icinde olur" };
      }
    }
  }
  return null;
}

function adapterOf(cfg: { adapter: string }): Adapter {
  const a = ADAPTERS[cfg.adapter];
  if (!a) throw { code: "internal", message: `bilinmeyen adaptor: ${cfg.adapter}` } satisfies SakaiError;
  return a;
}

function hedef(reg: Registry, req: SakaiRequest): Resolved | SakaiError {
  const ad = req.target ?? "auto";
  if (ad === "auto") return pick(reg, req);

  const tam = resolve(reg, ad);
  if (tam) return tam;

  return { code: "not_found", message: `hedef yok: ${ad}` };
}

function hazirla(deps: Deps, req: SakaiRequest): { secim: Resolved; adapter: Adapter } {
  const hata = validate(req);
  if (hata) throw hata;

  const secim = hedef(deps.registry, req);
  if (isSakaiError(secim)) throw secim;

  const adapter = adapterOf(secim.cfg);
  const destek = adapter.supports(req, secim.model, secim.cfg);
  if (destek) throw destek;

  if (!secim.cfg.key) {
    throw {
      code: "auth",
      message: `anahtar yok: ${secim.cfg.keyEnv}`,
      provider: secim.cfg.id,
    } satisfies SakaiError;
  }

  return { secim, adapter };
}

function toError(e: unknown): SakaiError {
  if (isSakaiError(e)) return e;
  const ad = e instanceof Error ? e.name : "";
  if (ad === "AbortError" || ad === "TimeoutError") {
    return { code: "timeout", message: "sure asildi" };
  }
  return { code: "internal", message: e instanceof Error ? e.message : String(e) };
}

async function govdeJson(out: Response): Promise<unknown> {
  try {
    return await out.json();
  } catch {
    return {};
  }
}

// --- araclar ---

function aracListesi(req: SakaiRequest): Tool[] {
  return req.tools ?? [];
}

async function cagir(
  deps: Deps,
  secim: Resolved,
  adapter: Adapter,
  istek: SakaiRequest,
): Promise<SakaiResponse> {
  const call = adapter.build(istek, secim.model, secim.cfg, istek.session ?? "default");
  const out = await deps.fetch(call.url, {
    method: call.method,
    headers: call.headers,
    body: JSON.stringify(call.body),
    signal: AbortSignal.timeout(deps.timeoutMs),
  });

  if (!out.ok) throw adapter.error(out.status, await govdeJson(out), secim.cfg.id);

  return adapter.parse(await out.json(), secim.model, {
    provider: secim.cfg.id,
    alias: secim.alias,
  });
}

// --- normal istek ---

export async function runOnce(deps: Deps, req: SakaiRequest): Promise<SakaiResponse> {
  try {
    const { secim, adapter } = hazirla(deps, req);
    const havuz = deps.tools ?? [];
    const araclar = aracListesi(req);

    let mesajlar = req.messages;
    let sonuc: SakaiResponse | null = null;
    const ekKullanim = { input: 0, output: 0 };
    const topla = (r: SakaiResponse): SakaiResponse => ({
      ...r,
      content: r.content.reduce<Block[]>((acc, b) => {
        if (b.type !== "text") {
          acc.push(b);
        } else {
          const t = b.text.replace(DUSUNCE, "").replace(DUSUNCE_ARTIK, "").trim();
          if (t) acc.push({ type: "text", text: t });
        }
        return acc;
      }, []),
      usage: {
        input: r.usage.input + ekKullanim.input,
        output: r.usage.output + ekKullanim.output,
      },
    });

    // yapay muhakeme turlari: cevap degil, not uretir
    const turSayisi = roundsOf(req);
    if (turSayisi > 0) {
      const butce = effortTokens(req.reasoning?.perModel?.[secim.alias] ?? req.reasoning?.effort);
      let notlar = "";

      for (let tur = 1; tur <= turSayisi; tur++) {
        const istek: SakaiRequest = {
          ...req,
          stream: false,
          tools: undefined,
          toolChoice: undefined,
          instructions:
            (req.instructions ?? "") + butceNotu(req, secim.alias) + turNotu(tur, turSayisi, butce),
          messages: notlar
            ? [
                ...req.messages,
                { role: "assistant", content: [{ type: "text", text: notlar }] },
                {
                  role: "user",
                  content: [
                    {
                      type: "text",
                      text: `Notes for step ${tur}/${turSayisi}.`,
                    },
                  ],
                },
              ]
            : [
                ...req.messages,
                {
                  role: "user",
                  content: [
                    {
                      type: "text",
                      text: `Notes for step 1/${turSayisi}.`,
                    },
                  ],
                },
              ],
        };

        const out = await cagir(deps, secim, adapter, istek);
        ekKullanim.input += out.usage.input;
        ekKullanim.output += out.usage.output;
        notlar += (notlar ? "\n\n" : "") + metinOf(out);
      }

      mesajlar = notlar.trim()
        ? [
            ...req.messages,
            {
              role: "assistant",
              content: [{ type: "text", text: `Reasoning notes:\n${notlar}` }],
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: "Use the reasoning notes above. Now answer the user directly. Do not repeat the notes.",
                },
              ],
            },
          ]
        : req.messages;
    }

    for (let tur = 0; tur < MAKS_TUR; tur++) {
      const istek: SakaiRequest = {
        ...req,
        stream: false,
        instructions: (req.instructions ?? "") + butceNotu(req, secim.alias),
        messages: mesajlar,
        ...(araclar.length ? { tools: araclar } : {}),
      };

      sonuc = await cagir(deps, secim, adapter, istek);
      const cagrilar = toolCallsOf(sonuc.content);

      if (!cagrilar.length) return topla(sonuc);
      // durdurucu arac: cevabi model verdi, calistirma.
      if (deps.stopTool && cagrilar.some((c) => c.name === deps.stopTool)) return topla(sonuc);
      if (tur === MAKS_TUR - 1) return topla(sonuc);

      mesajlar = [
        ...mesajlar,
        { role: "assistant", content: sonuc.content },
      ];

      for (const c of cagrilar) {
        const def = toolBul(havuz, c.name);
        let sonucArac: { content: string; isError?: boolean };

        if (def?.kind === "task") {
          try {
            const v = deps.runTask ? await deps.runTask(def.task ?? def.name, c.args) : null;
            sonucArac = { content: JSON.stringify(v ?? {}) };
          } catch (e) {
            sonucArac = { content: `gorev hatasi: ${(e as Error).message}`, isError: true };
          }
        } else if (def) {
          sonucArac = await runTool(def, c.args, deps.fetch);
        } else {
          sonucArac = { content: `arac havuzda yok: ${c.name}`, isError: true };
        }

        mesajlar.push({
          role: "tool",
          callId: c.id,
          content: [{ type: "text", text: sonucArac.content }],
        });
      }

      // karar akisi: arac sonucundan sonra final cevaba yonlendir
      if (deps.stopTool) {
        mesajlar.push({
          role: "user",
          content: [{ type: "text", text: `Now give the final answer by calling ${deps.stopTool}. Do not call anything else.` }],
        });
      }
    }

    return topla(sonuc as SakaiResponse);
  } catch (e) {
    throw toError(e);
  }
}

// --- akis ---

export async function* runStream(
  deps: Deps,
  req: SakaiRequest,
): AsyncGenerator<SakaiEvent> {
  try {
    // Arac havuzu ya da muhakeme turu varsa: once turleri bitir, sonra duz akit.
    if ((deps.tools ?? []).length || roundsOf(req) > 0) {
      const sonuc = await runOnce(deps, req);
      yield { type: "start", id: sonuc.id, provider: sonuc.provider, native: sonuc.native };
      const metin = sonuc.content
        .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("");
      if (metin) yield { type: "text", text: metin };
      yield { type: "done", finish: sonuc.finish, usage: sonuc.usage };
      return;
    }

    const { secim, adapter } = hazirla(deps, req);
    const istek: SakaiRequest = { ...req, stream: true };

    const call = adapter.build(istek, secim.model, secim.cfg, req.session ?? "default");
    const out = await deps.fetch(call.url, {
      method: call.method,
      headers: call.headers,
      body: JSON.stringify(call.body),
      signal: AbortSignal.timeout(deps.timeoutMs),
    });

    if (!out.ok) {
      yield { type: "error", error: adapter.error(out.status, await govdeJson(out), secim.cfg.id) };
      return;
    }

    const state = newStreamState(req.session ?? "default");
    yield {
      type: "start",
      id: state.id,
      provider: secim.cfg.id,
      native: secim.model.native,
    };

    const reader = out.body?.getReader();
    if (!reader) throw { code: "upstream", message: "akis govdesi yok" } satisfies SakaiError;

    const decoder = new TextDecoder();
    let buf = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });

      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        for (const ev of adapter.parseEvent(line.replace(/\r$/, ""), state)) yield ev;
      }
    }

    if (buf.trim()) {
      for (const ev of adapter.parseEvent(buf.replace(/\r$/, ""), state)) yield ev;
    }

    if (!state.ended) {
      state.ended = true;
      yield { type: "done", finish: state.finish ?? "stop", usage: state.usage };
    }
  } catch (e) {
    yield { type: "error", error: toError(e) };
  }
}
