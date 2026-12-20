// tarama testi: yerel llama-server (/props) + genel OpenAI uyumlu /models
import { afterAll, describe, expect, test } from "bun:test";
import { parametreB, tara } from "../packages/connect/src/index";

const sunucu = Bun.serve({
  port: 0,
  fetch(req) {
    const yol = new URL(req.url).pathname;
    if (yol === "/props") {
      return Response.json({
        model_alias: "nemotron-bolt-e2b",
        default_generation_settings: { n_ctx: 8192 },
        chat_template_caps: { supports_tools: true },
      });
    }
    if (yol === "/yedek/v1/models") {
      return Response.json({ data: [{ id: "phi-3-mini" }, { id: "gemma-3-2b-it" }] });
    }
    return new Response("yok", { status: 404 });
  },
});

const taban = `http://127.0.0.1:${sunucu.port}`;

describe("tarama", () => {
  test("parametre sayisi isimden okunur (2b, 1.5b, e2b)", () => {
    expect(parametreB("gemma-3-2b-it")).toBe(2);
    expect(parametreB("qwen2.5-1.5b-instruct")).toBe(1.5);
    expect(parametreB("llama-3.2-3b")).toBe(3);
    expect(parametreB("nvidia-nemotron-3.5-bolt-e2b-2gb")).toBe(2);
    expect(parametreB("phi-3-mini")).toBeNull();
  });

  test("yerel motor: /props'tan alias, baglam ve tools yetenegi", async () => {
    const liste = await tara({ id: "local", adapter: "openai", baseUrl: `${taban}/v1`, keyEnv: "", options: { local: true } }, "");
    expect(liste.length).toBe(1);
    const m = liste[0]!;
    expect(m.ref).toBe("local/nemotron-bolt-e2b");
    expect(m.caps).toContain("text");
    expect(m.caps).toContain("stream");
    expect(m.caps).toContain("tools");
    expect(m.tags).toContain("local");
    expect(m.tags).toContain("small");
    expect(m.limits?.context).toBe(8192);
  });

  test("genel OpenAI uyumlu saglayici: /models (anahtarsiz)", async () => {
    const liste = await tara({ id: "yerel", adapter: "openai", baseUrl: `${taban}/yedek/v1`, keyEnv: "" }, "");
    const refs = liste.map((m) => m.ref);
    expect(refs).toContain("yerel/gemma-3-2b-it");
    expect(refs).toContain("yerel/phi-3-mini");
    const k = liste.find((m) => m.native === "gemma-3-2b-it")!;
    expect(k.tags).toContain("small");
  });
});

afterAll(() => {
  sunucu.stop(true);
});
