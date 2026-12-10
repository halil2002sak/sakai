// cevrimdisi test: sahte fetch, ag yok
import { Sakai } from "@sakai/sdk";

const providers = [
  { id: "fake", adapter: "openai", baseUrl: "https://fake/v1", keyEnv: "FAKE_KEY" },
];

const models = [
  {
    ref: "fake/hizli",
    provider: "fake",
    native: "m-fast",
    caps: ["text", "stream", "tools"] as never,
    tags: ["fast"],
  },
];

const araclar = [
  {
    name: "time",
    description: "saat",
    parameters: { type: "object", properties: {} },
    kind: "builtin" as const,
    builtin: "time",
  },
];

let sayac = 0;
let sonIstek: { url: string; body: unknown; headers: Record<string, string> } | null = null;

const sahteFetch = async (url: string | URL | Request, init?: RequestInit) => {
  sayac++;
  const body = JSON.parse(String(init?.body));
  sonIstek = { url: String(url), body, headers: (init?.headers ?? {}) as Record<string, string> };

  const aracVar = (body.tools ?? []).length > 0;

  if (aracVar) {
    const aracSonucu = (body.messages ?? []).find((m: { role: string }) => m.role === "tool");
    if (aracSonucu) {
      return Response.json({
        id: "x2",
        choices: [
          {
            message: {
              role: "assistant",
              content: "saat: " + (typeof aracSonucu.content === "string" ? aracSonucu.content : aracSonucu.content[0].text),
            },
            finish_reason: "stop",
          },
        ],
        usage: { prompt_tokens: 9, completion_tokens: 4 },
      });
    }
    return Response.json({
      id: "x1",
      choices: [
        {
          message: {
            role: "assistant",
            content: "",
            tool_calls: [
              { id: "c1", type: "function", function: { name: "time", arguments: "{}" } },
            ],
          },
          finish_reason: "tool_calls",
        },
      ],
      usage: { prompt_tokens: 6, completion_tokens: 2 },
    });
  }

  if (body.stream) {
    const sse =
      'data: {"id":"x","choices":[{"delta":{"content":"mer"}}]}\n\n' +
      'data: {"id":"x","choices":[{"delta":{"content":"haba"}}]}\n\n' +
      'data: {"id":"x","choices":[{"delta":{},"finish_reason":"stop"}]}\n\n' +
      "data: [DONE]\n\n";
    return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
  }

  return Response.json({
    id: "x",
    choices: [{ message: { role: "assistant", content: "selam" }, finish_reason: "stop" }],
    usage: { prompt_tokens: 3, completion_tokens: 2 },
  });
};

const temel = new Sakai({
  providers: providers as never,
  models: models as never,
  keys: { FAKE_KEY: "test" },
  fetch: sahteFetch as never,
});

const aracli = new Sakai({
  providers: providers as never,
  models: models as never,
  tools: araclar as never,
  keys: { FAKE_KEY: "test" },
  fetch: sahteFetch as never,
});

const istek = {
  version: "v1" as const,
  messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "selam" }] }],
};

const cevap = await temel.run(istek);
console.log("1) auto cevap:", JSON.stringify(cevap.content), "| provider:", cevap.provider);

let birlesik = "";
for await (const olay of temel.stream(istek)) {
  if (olay.type === "text") birlesik += olay.text;
  if (olay.type === "error") console.log("2) hata:", olay.error.code);
}
console.log("2) akis metni:", birlesik);

console.log("3) url:", (sonIstek as { url: string } | null)?.url);

sayac = 0;
const aracCevap = await aracli.run(istek);
const metin = aracCevap.content.map((b) => (b.type === "text" ? b.text : "")).join("");
console.log("4) aracli cevap:", metin);
console.log("4) model cagrisi sayisi:", sayac);

try {
  await temel.run({ ...istek, target: "yok/boyle" } as never);
} catch (e) {
  console.log("5) bilinmeyen hedef:", JSON.stringify(e));
}
