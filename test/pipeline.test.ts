// akis testi: tek cagri, dusunce temizligi, akis, baglam kirpma, LM Studio (anahtarsiz)
import { describe, expect, test } from "bun:test";
import type { ModelDef, ProviderDef, SakaiRequest } from "@sakai/protocol";
import { buildRegistry } from "@sakai/registry";
import { mesajKirp, runOnce, runStream, type Deps } from "@sakai/pipeline";

const saglayicilar: ProviderDef[] = [
  { id: "lmstudio", adapter: "openai", baseUrl: "http://127.0.0.1:1234/v1", keyEnv: "" },
  { id: "x", adapter: "openai", baseUrl: "https://x/v1", keyEnv: "X_KEY" },
];

const modeller: ModelDef[] = [
  { ref: "lmstudio/gemma-3-2b-it", provider: "lmstudio", native: "gemma-3-2b-it", caps: ["text", "stream"], tags: ["small"], limits: { context: 1000, output: 200 } },
  { ref: "x/agir", provider: "x", native: "heavy", caps: ["text", "stream"] },
];

function cevap(metin: string, input = 1, output = 1): Response {
  return Response.json({
    id: "r",
    choices: [{ message: { role: "assistant", content: metin }, finish_reason: "stop" }],
    usage: { prompt_tokens: input, completion_tokens: output },
  });
}

function deps(f: typeof fetch, m: ModelDef[] = modeller): Deps {
  return {
    registry: buildRegistry(saglayicilar, m, { X_KEY: "k" }),
    fetch: f,
    timeoutMs: 5000,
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

describe("tek cagri", () => {
  test("bir istek = bir cagri, kullanim aynen doner", async () => {
    let n = 0;
    const f = (async () => {
      n++;
      return cevap("4", 2, 1);
    }) as unknown as typeof fetch;
    const r = await runOnce(deps(f), temel);
    expect(n).toBe(1);
    expect(metin(r)).toBe("4");
    expect(r.usage).toEqual({ input: 2, output: 1 });
    expect(r.provider).toBe("lmstudio");
  });

  test("LM Studio anahtarsiz calisir, Authorization gonderilmez", async () => {
    let basliklar: Record<string, string> = {};
    let url = "";
    const f = (async (u: string | URL | Request, init?: RequestInit) => {
      url = String(u);
      basliklar = (init?.headers ?? {}) as Record<string, string>;
      return cevap("selam");
    }) as unknown as typeof fetch;
    await runOnce(deps(f), temel);
    expect(url).toBe("http://127.0.0.1:1234/v1/chat/completions");
    expect(basliklar.Authorization).toBeUndefined();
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

  test("hedef acikca verilirse o modele gider", async () => {
    let govde: { model?: string } = {};
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govde = JSON.parse(String(init?.body)) as { model?: string };
      return cevap("ok");
    }) as unknown as typeof fetch;
    const r = await runOnce(deps(f), { ...temel, target: "x/agir" });
    expect(govde.model).toBe("heavy");
    expect(r.provider).toBe("x");
  });

  test("bilinmeyen hedef not_found", async () => {
    const f = (async () => cevap("x")) as unknown as typeof fetch;
    await expect(runOnce(deps(f), { ...temel, target: "yok/boyle" })).rejects.toMatchObject({ code: "not_found" });
  });
});

describe("baglam kirpma (kucuk modeller)", () => {
  test("eski mesajlar atilir, son mesaj kalir", () => {
    const uzun: SakaiRequest = {
      ...temel,
      messages: [
        { role: "user", content: [{ type: "text", text: "a".repeat(2000) }] },
        { role: "assistant", content: [{ type: "text", text: "b".repeat(2000) }] },
        { role: "user", content: [{ type: "text", text: "son soru" }] },
      ],
    };
    const kalan = mesajKirp(uzun, { native: "g", capabilities: ["text", "stream"], limits: { context: 1000, output: 200 } });
    expect(kalan.length).toBeLessThan(3);
    expect(JSON.stringify(kalan)).toContain("son soru");
    expect(JSON.stringify(kalan)).not.toContain("aaaa");
  });

  test("sinir yoksa dokunmaz", () => {
    expect(mesajKirp(temel, { native: "g", capabilities: ["text", "stream"] })).toBe(temel.messages);
  });

  test("tek basina sigmayan son mesaj kirpilir", () => {
    const uzun: SakaiRequest = { ...temel, messages: [{ role: "user", content: [{ type: "text", text: "x".repeat(9000) }] }] };
    const kalan = mesajKirp(uzun, { native: "g", capabilities: ["text"], limits: { context: 1000, output: 200 } });
    const t = (kalan[0]!.content[0] as { text: string }).text;
    expect(t.length).toBeLessThan(9000);
  });
});

describe("akis", () => {
  test("parcalar canli akar, dusunce suzulur, done bir kez", async () => {
    const sse =
      'data: {"choices":[{"delta":{"content":"<thi"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"nk>gizli</think>mer"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"haba"}}]}\n\n' +
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":3,"completion_tokens":2}}\n\n' +
      "data: [DONE]\n\n";
    let istekGovde: Record<string, unknown> = {};
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      istekGovde = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(sse, { headers: { "content-type": "text/event-stream" } });
    }) as unknown as typeof fetch;
    const olaylar = [];
    for await (const ev of runStream(deps(f), { ...temel, stream: true })) olaylar.push(ev);
    const metinler = olaylar.filter((e) => e.type === "text").map((e) => (e as { text: string }).text).join("");
    expect(metinler).toBe("merhaba");
    expect(olaylar.filter((e) => e.type === "done").length).toBe(1);
    expect(olaylar[0]?.type).toBe("start");
    expect(istekGovde.stream_options).toEqual({ include_usage: true });
    const done = olaylar.find((e) => e.type === "done") as { usage: { input: number; output: number } };
    expect(done.usage).toEqual({ input: 3, output: 2 });
  });

  test("hata olayi doner", async () => {
    const f = (async () => new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const olaylar = [];
    for await (const ev of runStream(deps(f), { ...temel, stream: true })) olaylar.push(ev);
    expect(olaylar.some((e) => e.type === "error")).toBe(true);
  });
});

describe("arac dongusu (Sakai uygulamalari)", () => {
  const aracliModel: ModelDef[] = [
    { ref: "lmstudio/gemma-3-2b-it", provider: "lmstudio", native: "gemma-3-2b-it", caps: ["text", "stream", "tools"], tags: ["small"] },
  ];
  const arac = { name: "files_list", description: "list files", parameters: { type: "object", properties: {} } };

  test("runOnce: arac cagrisi calisir, sonuc modele geri verilir, 2 cagri", async () => {
    const govdeler: Record<string, unknown>[] = [];
    let n = 0;
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govdeler.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      n++;
      if (n === 1) {
        return Response.json({
          id: "r1",
          choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "files_list", arguments: '{"path":""}' } }] }, finish_reason: "tool_calls" }],
          usage: { prompt_tokens: 5, completion_tokens: 2 },
        });
      }
      return cevap("dosyalar: ui.tsx", 7, 3);
    }) as unknown as typeof fetch;
    const cagrilar: { ad: string; args: unknown }[] = [];
    const r = await runOnce(
      { ...deps(f, aracliModel), tools: [arac], runTool: async (ad, args) => { cagrilar.push({ ad, args }); return "ui.tsx\napp.tsx"; } },
      temel,
    );
    expect(n).toBe(2);
    expect(cagrilar).toEqual([{ ad: "files_list", args: { path: "" } }]);
    expect(metin(r)).toBe("dosyalar: ui.tsx");
    expect(r.usage).toEqual({ input: 12, output: 5 });
    expect(r.tools?.length).toBe(1);
    expect(r.tools?.[0]).toMatchObject({ name: "files_list", args: { path: "" }, output: "ui.tsx\napp.tsx" });
    expect(Array.isArray(govdeler[0]?.tools)).toBe(true);
    const ikinciMesajlar = govdeler[1]?.messages as { role: string; content: unknown }[];
    expect(ikinciMesajlar.some((m) => m.role === "tool")).toBe(true);
  });

  test("runStream: arac turu sonrasi final metin akar, done bir kez", async () => {
    let n = 0;
    const f = (async () => {
      n++;
      if (n === 1) {
        const sse =
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"files_list","arguments":"{}"}}]}}]}\n\n' +
          'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":4,"completion_tokens":2}}\n\n' +
          "data: [DONE]\n\n";
        return new Response(sse, { headers: { "content-type": "text/event-stream" } });
      }
      const sse =
        'data: {"choices":[{"delta":{"content":"bitti"}}]}\n\n' +
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":6,"completion_tokens":1}}\n\n' +
        "data: [DONE]\n\n";
      return new Response(sse, { headers: { "content-type": "text/event-stream" } });
    }) as unknown as typeof fetch;
    let aracCagri = 0;
    const olaylar = [];
    for await (const ev of runStream(
      { ...deps(f, aracliModel), tools: [arac], runTool: async () => { aracCagri++; return "ui.tsx"; } },
      { ...temel, stream: true },
    )) olaylar.push(ev);
    expect(aracCagri).toBe(1);
    expect(olaylar.filter((e) => e.type === "text").map((e) => (e as { text: string }).text).join("")).toBe("bitti");
    expect(olaylar.filter((e) => e.type === "done").length).toBe(1);
    expect(olaylar.filter((e) => e.type === "tool").length).toBeGreaterThan(0);
    const sonucOlay = olaylar.find((e) => e.type === "tool" && e.phase === "result") as
      | { name: string; args: unknown; output: string; ms?: number; isError?: boolean }
      | undefined;
    expect(sonucOlay?.name).toBe("files_list");
    expect(sonucOlay?.args).toEqual({});
    expect(sonucOlay?.output).toBe("ui.tsx");
    expect(sonucOlay?.isError).toBeUndefined();
    expect(typeof sonucOlay?.ms).toBe("number");
  });

  test("istek kendi araclarini verirse deps listesi yerine onlar gonderilir; izinsiz arac calismaz", async () => {
    const govdeler: Record<string, unknown>[] = [];
    let n = 0;
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govdeler.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      n++;
      if (n === 1) {
        return Response.json({
          id: "r1",
          choices: [{ message: { role: "assistant", content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "terminal_run", arguments: "{}" } }] }, finish_reason: "tool_calls" }],
          usage: { prompt_tokens: 5, completion_tokens: 2 },
        });
      }
      return cevap("tamam", 7, 3);
    }) as unknown as typeof fetch;
    const izinsiz = { name: "terminal_run", description: "run", parameters: { type: "object", properties: {} } };
    let aracCagri = 0;
    const r = await runOnce(
      { ...deps(f, aracliModel), tools: [arac, izinsiz], runTool: async () => { aracCagri++; return "x"; } },
      { ...temel, tools: [arac], maxToolRounds: 1 },
    );
    expect(Array.isArray(govdeler[0]?.tools)).toBe(true);
    expect((govdeler[0]?.tools as { function: { name: string } }[]).map((t) => t.function.name)).toEqual(["files_list"]);
    expect(aracCagri).toBe(0);
    expect(metin(r)).toBe("tamam");
    const ikinci = govdeler[1]?.messages as { role: string; content: string }[];
    expect(ikinci.find((m) => m.role === "tool")?.content ?? "").toContain("izinli degil");
  });

  test("istek tools: [] verirse deps araclari modele sunulmaz", async () => {
    let govde: Record<string, unknown> = {};
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govde = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return cevap("duz cevap");
    }) as unknown as typeof fetch;
    let cagri = 0;
    const r = await runOnce(
      { ...deps(f, aracliModel), tools: [arac], runTool: async () => { cagri++; return "x"; } },
      { ...temel, tools: [] },
    );
    expect(govde.tools).toBeUndefined();
    expect(cagri).toBe(0);
    expect(metin(r)).toBe("duz cevap");
  });

  test("thinking alani saglayici govdesine chat_template_kwargs olarak gider", async () => {
    let govde: Record<string, unknown> = {};
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govde = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return cevap("ok");
    }) as unknown as typeof fetch;
    await runOnce({ ...deps(f, aracliModel), tools: [arac], runTool: async () => "x" }, { ...temel, thinking: false });
    expect(govde.chat_template_kwargs).toEqual({ enable_thinking: false });
  });

  test("tools yetenegi olmayan modele tools verilse de duz cevap doner", async () => {
    let govde: Record<string, unknown> = {};
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govde = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return cevap("duz cevap");
    }) as unknown as typeof fetch;
    let cagri = 0;
    const r = await runOnce(
      { ...deps(f), tools: [arac], runTool: async () => { cagri++; return "x"; } },
      { ...temel, tools: [arac] },
    );
    expect(govde.tools).toBeUndefined();
    expect(cagri).toBe(0);
    expect(metin(r)).toBe("duz cevap");
  });

  test("model tools yetenegi yoksa arac gonderilmez", async () => {
    let govde: Record<string, unknown> = {};
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govde = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return cevap("duz cevap");
    }) as unknown as typeof fetch;
    let cagri = 0;
    const r = await runOnce({ ...deps(f), tools: [arac], runTool: async () => { cagri++; return "x"; } }, temel);
    expect(govde.tools).toBeUndefined();
    expect(cagri).toBe(0);
    expect(metin(r)).toBe("duz cevap");
  });

  test("runOnce: ayni turdaki arac cagrilari paralel calisir, sonuclar sirayla eklenir", async () => {
    const govdeler: Record<string, unknown>[] = [];
    let n = 0;
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      govdeler.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      n++;
      if (n === 1) {
        return Response.json({
          id: "r1",
          choices: [
            {
              message: {
                role: "assistant",
                content: null,
                tool_calls: [
                  { id: "c1", type: "function", function: { name: "files_list", arguments: '{"x":"1"}' } },
                  { id: "c2", type: "function", function: { name: "files_list", arguments: '{"x":"2"}' } },
                ],
              },
              finish_reason: "tool_calls",
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1 },
        });
      }
      return cevap("tamam", 1, 1);
    }) as unknown as typeof fetch;
    let aktif = 0;
    let enFazla = 0;
    const r = await runOnce(
      {
        ...deps(f, aracliModel),
        tools: [arac],
        runTool: async (_ad, args) => {
          aktif++;
          enFazla = Math.max(enFazla, aktif);
          await new Promise((x) => setTimeout(x, 30));
          aktif--;
          return `sonuc-${(args as { x?: string }).x ?? "?"}`;
        },
      },
      temel,
    );
    expect(enFazla).toBe(2);
    expect(r.tools?.length).toBe(2);
    const ikinci = govdeler[1]?.messages as { role: string; tool_call_id?: string; content?: string }[];
    const aracMesajlari = ikinci.filter((m) => m.role === "tool");
    expect(aracMesajlari.map((m) => m.tool_call_id)).toEqual(["c1", "c2"]);
    expect(aracMesajlari.map((m) => m.content)).toEqual(["sonuc-1", "sonuc-2"]);
  });

  test("runStream: paralel arac sonuclari olay olarak akar", async () => {
    let n = 0;
    const f = (async () => {
      n++;
      if (n === 1) {
        const sse =
          'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"c1","function":{"name":"files_list","arguments":"{}"}},{"index":1,"id":"c2","function":{"name":"files_list","arguments":"{}"}}]}}]}\n\n' +
          'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}],"usage":{"prompt_tokens":1,"completion_tokens":1}}\n\n' +
          "data: [DONE]\n\n";
        return new Response(sse, { headers: { "content-type": "text/event-stream" } });
      }
      const sse =
        'data: {"choices":[{"delta":{"content":"bitti"}}]}\n\n' +
        'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":1,"completion_tokens":1}}\n\n' +
        "data: [DONE]\n\n";
      return new Response(sse, { headers: { "content-type": "text/event-stream" } });
    }) as unknown as typeof fetch;
    let aktif = 0;
    let enFazla = 0;
    const olaylar = [];
    for await (const ev of runStream(
      {
        ...deps(f, aracliModel),
        tools: [arac],
        runTool: async (_ad, _args) => {
          aktif++;
          enFazla = Math.max(enFazla, aktif);
          await new Promise((x) => setTimeout(x, 25));
          aktif--;
          return "x";
        },
      },
      { ...temel, stream: true },
    )) {
      olaylar.push(ev);
    }
    expect(enFazla).toBe(2);
    expect(olaylar.filter((e) => e.type === "tool" && e.phase === "result").length).toBe(2);
    expect(olaylar.filter((e) => e.type === "done").length).toBe(1);
  });
});
