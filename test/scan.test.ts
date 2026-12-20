// tarama testi: LM Studio ayrintili liste + kucuk modeller (2B) + standart /models yedegi
import { afterAll, describe, expect, test } from "bun:test";
import { parametreB, tara } from "../packages/connect/src/index";

const sunucu = Bun.serve({
  port: 0,
  fetch(req) {
    const yol = new URL(req.url).pathname;
    if (yol === "/api/v0/models") {
      return Response.json({
        data: [
          { id: "gemma-3-2b-it", type: "llm", max_context_length: 4096, loaded_context_length: 4096, state: "loaded", capabilities: ["tool_use"] },
          { id: "qwen2.5-1.5b-instruct", type: "llm", max_context_length: 2048 },
          { id: "qwen2.5-vl-3b-instruct", type: "vlm", max_context_length: 8192 },
          { id: "text-embedding-nomic-embed-text-v1.5", type: "embeddings" },
          { id: "llama-3.2-3b-instruct", type: "llm", max_context_length: 4096 },
        ],
      });
    }
    if (yol === "/yedek/v1/models") {
      return Response.json({ data: [{ id: "phi-3-mini" }, { id: "gemma-3-2b-it" }] });
    }
    return new Response("yok", { status: 404 });
  },
});

const taban = `http://127.0.0.1:${sunucu.port}`;

describe("LM Studio tarama", () => {
  test("parametre sayisi isimden okunur", () => {
    expect(parametreB("gemma-3-2b-it")).toBe(2);
    expect(parametreB("qwen2.5-1.5b-instruct")).toBe(1.5);
    expect(parametreB("llama-3.2-3b")).toBe(3);
    expect(parametreB("nvidia-nemotron-3.5-bolt-e2b-2gb")).toBe(2);
    expect(parametreB("phi-3-mini")).toBeNull();
  });

  test("ayrintili API: llm/vlm alinir, embeddings atlanir, 2B dahil", async () => {
    const liste = await tara({ id: "lmstudio", adapter: "openai", baseUrl: `${taban}/v1`, keyEnv: "", options: { lmstudio: true } }, "");
    const refs = liste.map((m) => m.ref);
    expect(refs).toContain("lmstudio/gemma-3-2b-it");
    expect(refs).toContain("lmstudio/qwen2.5-1.5b-instruct");
    expect(refs).toContain("lmstudio/qwen2.5-vl-3b-instruct");
    expect(refs).not.toContain("lmstudio/text-embedding-nomic-embed-text-v1.5");
    const kucuk = liste.find((m) => m.native === "gemma-3-2b-it")!;
    expect(kucuk.tags).toContain("small");
    expect(kucuk.limits?.context).toBe(4096);
    expect(kucuk.caps).toContain("text");
    expect(kucuk.caps).toContain("stream");
    expect(kucuk.caps).toContain("tools");
    const vl = liste.find((m) => m.native === "qwen2.5-vl-3b-instruct")!;
    expect(vl.caps).toContain("image");
  });

  test("ayrintili API yoksa /v1/models yedegi calisir (anahtarsiz)", async () => {
    const liste = await tara({ id: "yerel", adapter: "openai", baseUrl: `${taban}/yedek/v1`, keyEnv: "" }, "");
    const refs = liste.map((m) => m.ref);
    expect(refs).toContain("yerel/gemma-3-2b-it");
    expect(refs).toContain("yerel/phi-3-mini");
    const k = liste.find((m) => m.native === "gemma-3-2b-it")!;
    expect(k.tags).toContain("small");
  });
});

afterAll(() => { sunucu.stop(true); });
