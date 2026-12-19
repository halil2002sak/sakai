// akis testi: tur, butce, arac, durdurucu, akis
import { describe, expect, test } from "bun:test";
import type { ModelDef, ProviderDef, SakaiRequest } from "@sakai/protocol";
import { buildRegistry } from "@sakai/registry";
import { runOnce, runStream, type Deps } from "@sakai/pipeline";

const saglayicilar: ProviderDef[] = [
  { id: "x", adapter: "openai", baseUrl: "https://x/v1", keyEnv: "X_KEY" },
];

const modeller: ModelDef[] = [
  {
    ref: "x/hizli",
    provider: "x",
    native: "fast",
    caps: ["text", "stream", "tools"],
    tier: "low",
    tags: ["fast"],
  },
];

function cevap(metin: string, input = 1, output = 1): Response {
  return Response.json({
    id: "r",
    choices: [{ message: { role: "assistant", content: metin }, finish_reason: "stop" }],
    usage: { prompt_tokens: input, completion_tokens: output },
  });
}

function deps(f: typeof fetch, ek: Partial<Deps> = {}): Deps {
  return {
    registry: buildRegistry(saglayicilar, modeller, { X_KEY: "k" }),
    fetch: f,
    timeoutMs: 5000,
    ...ek,
  };
}

const temel: SakaiRequest = {
  version: "v1",
  messages: [{ role: "user", content: [{ type: "text", text: "2+2 kac?" }] }],
};

function metin(r: { content: { type: string; text?: string }[] }): string {
  return r.content
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("");
}

describe("muhakeme", () => {
  test("2 tur + cevap = 3 cagri, kullanim toplanir", async () => {
    let n = 0;
    const govdeler: Record<string, unknown>[] = [];

    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      n++;
      govdeler.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return cevap(n < 3 ? `not ${n}` : "4", 2, 1);
    }) as typeof fetch;

    const r = await runOnce(deps(f), { ...temel, reasoning: { rounds: "low", effort: "low" } });

    expect(n).toBe(3);
    expect(metin(r)).toBe("4");
    expect(r.usage).toEqual({ input: 6, output: 3 });

    const sistem = (govdeler[0]?.messages as { role: string; content: string }[])[0];
    expect(sistem?.content).toContain("3000");
    expect(sistem?.content).toContain("step 1 of 2");
  });

  test("dusunce etiketi temizlenir", async () => {
    const f = (async () => cevap("<think gizli>düşünce</think>4")) as unknown as typeof fetch;
    const r = await runOnce(deps(f), temel);
    expect(metin(r)).toBe("4");
  });

  test("tek basina kapanis etiketi de temizlenir", async () => {
    const f = (async () => cevap("düşünce</think>4")) as unknown as typeof fetch;
    const r = await runOnce(deps(f), temel);
    expect(metin(r)).toBe("düşünce4");
  });

  test("bos notta tur atlanir", async () => {
    const f = (async () => cevap("")) as unknown as typeof fetch;
    const r = await runOnce(deps(f), { ...temel, reasoning: { rounds: "low" } });
    expect(r.content).toEqual([]);
  });

  test("modele ozel butce genel butceyi ezer", async () => {
    const govde: { messages?: { role: string; content: string }[] } = {};
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govde.messages = JSON.parse(String(init?.body)).messages;
      return cevap("x");
    }) as unknown as typeof fetch;

    await runOnce(deps(f), {
      ...temel,
      reasoning: { effort: "low", perModel: { "x/hizli": "high" } },
    });

    expect(govde.messages?.[0]?.content).toContain("8000");
  });
});

describe("araclar", () => {
  test("durdurucu arac calistirilmaz", async () => {
    let n = 0;
    const f = (async () => {
      n++;
      return Response.json({
        id: "r",
        choices: [
          {
            message: {
              role: "assistant",
              content: null,
              tool_calls: [
                {
                  id: "c1",
                  type: "function",
                  function: { name: "cevap_ver", arguments: '{"sonuc":"tamam"}' },
                },
              ],
            },
            finish_reason: "tool_calls",
          },
        ],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      });
    }) as unknown as typeof fetch;

    const r = await runOnce(deps(f, { stopTool: "cevap_ver" }), {
      ...temel,
      tools: [{ name: "cevap_ver", parameters: { type: "object", properties: {} } }],
    });

    expect(n).toBe(1);
    expect(r.content[0]?.type).toBe("toolCall");
  });

  test("upstream hatasi tasinir", async () => {
    const f = (async () => new Response("yok", { status: 500 })) as unknown as typeof fetch;
    await expect(runOnce(deps(f), temel)).rejects.toMatchObject({ code: "upstream" });
  });
});

describe("akis", () => {
  test("tur varsa notlar + canli start/text/done", async () => {
    let n = 0;
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      n++;
      const govde = JSON.parse(String(init?.body)) as { stream?: boolean };
      if (govde.stream) {
        // canli cevap: SSE parcalari
        return new Response(
          `data: ${JSON.stringify({ choices: [{ delta: { content: "se" } }] })}\n\n` +
            `data: ${JSON.stringify({ choices: [{ delta: { content: "lam" }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 2 } })}\n\n` +
            "data: [DONE]\n\n",
          { headers: { "content-type": "text/event-stream" } },
        );
      }
      return cevap(`not ${n}`);
    }) as unknown as typeof fetch;

    const olaylar: string[] = [];
    const parcalar: string[] = [];
    for await (const ev of runStream(deps(f), { ...temel, reasoning: { rounds: "low" } })) {
      olaylar.push(ev.type);
      if (ev.type === "text") parcalar.push(ev.text);
    }

    expect(n).toBe(3); // 2 not turu (streamsiz) + 1 canli cevap
    expect(olaylar[0]).toBe("start");
    expect(olaylar[olaylar.length - 1]).toBe("done");
    expect(olaylar.filter((x) => x === "done").length).toBe(1);
    expect(parcalar.join("")).toBe("selam");
  });
});
