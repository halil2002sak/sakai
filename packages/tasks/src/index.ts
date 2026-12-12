// @sakai/tasks - sohbet olmayan NVIDIA modelleri (gorev API'leri)
// Kural: ag disaridan gelir.

import type { TaskDef } from "@sakai/protocol";
import { arr, json, rec, text } from "@sakai/util";

export type TaskCtx = {
  baseUrl: string;
  key: string;
  headers?: Record<string, string>;
  model: string;
  fetch?: typeof fetch;
};

const SURE = 60_000;

function kok(ctx: TaskCtx): string {
  return ctx.baseUrl.replace(/\/+$/, "");
}

function baslik(ctx: TaskCtx): Record<string, string> {
  return {
    "content-type": "application/json",
    Authorization: `Bearer ${ctx.key}`,
    ...(ctx.headers ?? {}),
  };
}

function ilkMesaj(cevap: Record<string, unknown>): Record<string, unknown> {
  const ilk = rec(arr(cevap.choices)[0]);
  return rec(ilk.message);
}

async function post(ctx: TaskCtx, yol: string, govde: unknown): Promise<unknown> {
  const f = ctx.fetch ?? fetch;
  const r = await f(`${kok(ctx)}${yol}`, {
    method: "POST",
    headers: baslik(ctx),
    body: JSON.stringify(govde),
    signal: AbortSignal.timeout(SURE),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`HTTP ${r.status}: ${t.slice(0, 300)}`);
  }
  return r.json();
}

// --- decisions (systemone) ---

export type DecisionQuestion = Record<string, unknown>;

export async function decide(
  ctx: TaskCtx,
  state: string,
  questions: DecisionQuestion,
): Promise<Record<string, unknown>> {
  return rec(await post(ctx, "/decisions", { model: ctx.model, state, questions }));
}

// --- pii ---

export type PiiEntity = { text: string; label: string; start: number; end: number; score: number };

export async function pii(ctx: TaskCtx, metin: string, labels: string[]): Promise<PiiEntity[]> {
  const cevap = rec(
    await post(ctx, "/chat/completions", {
      model: ctx.model,
      messages: [{ role: "user", content: metin }],
      labels,
    }),
  );
  const icerik = text(ilkMesaj(cevap).content);
  try {
    const j = rec(JSON.parse(icerik));
    return arr(j.entities) as PiiEntity[];
  } catch {
    return [];
  }
}

// --- safety ---

export async function safety(ctx: TaskCtx, metin: string): Promise<{ safe: boolean; raw: string }> {
  const cevap = rec(
    await post(ctx, "/chat/completions", {
      model: ctx.model,
      messages: [{ role: "user", content: metin }],
      max_tokens: 64,
      temperature: 0.01,
    }),
  );
  const raw = text(ilkMesaj(cevap).content);
  return { safe: !/unsafe/i.test(raw), raw };
}

// --- translate ---

export async function translate(
  ctx: TaskCtx,
  metin: string,
  target: string,
  source = "en",
): Promise<string> {
  const cevap = rec(
    await post(ctx, "/chat/completions", {
      model: ctx.model,
      messages: [
        { role: "system", content: `${source}-${target}` },
        { role: "user", content: metin },
      ],
      temperature: 0,
      max_tokens: 1024,
    }),
  );
  return text(ilkMesaj(cevap).content);
}

// --- embed ---

export async function embed(
  ctx: TaskCtx,
  input: string[],
  inputType = "",
): Promise<number[][]> {
  const cevap = rec(
    await post(ctx, "/embeddings", {
      model: ctx.model,
      input,
      ...(inputType ? { input_type: inputType } : {}),
    }),
  );
  return arr(cevap.data).map((d) => rec(d).embedding as number[]);
}

// --- rerank ---

export type RerankSonuc = Record<string, unknown>;

export async function rerank(
  ctx: TaskCtx,
  query: string,
  passages: string[],
): Promise<RerankSonuc> {
  return rec(
    await post(ctx, `/retrieval/${ctx.model}/reranking`, {
      model: ctx.model,
      query: { text: query },
      passages: passages.map((t) => ({ text: t })),
    }),
  );
}

// --- calistirici ---

export async function runTask(
  def: TaskDef,
  ctx: TaskCtx,
  govde: Record<string, unknown>,
): Promise<unknown> {
  if (def.kind === "decisions") {
    return decide(ctx, text(govde.state ?? govde.text), rec(govde.questions));
  }
  if (def.kind === "pii") {
    const labels = arr(govde.labels).length
      ? (govde.labels as string[])
      : ((rec(def.options).labels as string[]) ?? ["email", "phone_number", "person"]);
    return { entities: await pii(ctx, text(govde.text), labels) };
  }
  if (def.kind === "safety") {
    return safety(ctx, text(govde.text));
  }
  if (def.kind === "translate") {
    return {
      text: await translate(ctx, text(govde.text), text(govde.target) || "tr", text(govde.source) || "en"),
    };
  }
  if (def.kind === "embed") {
    const input = arr(govde.input).map(text);
    const inputType =
      text(govde.input_type ?? govde.inputType) || ((rec(def.options).inputType as string) ?? "");
    return { vectors: await embed(ctx, input, inputType) };
  }
  if (def.kind === "rerank") {
    const passages = arr(govde.passages).map((p) =>
      typeof p === "string" ? p : text(rec(p).text),
    );
    return rerank(ctx, text(govde.query ?? govde.text), passages);
  }
  throw new Error(`bilinmeyen gorev: ${def.kind}`);
}

export { json };
