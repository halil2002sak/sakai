// cevrimdisi test: sahte fetch, ag yok (tek cagri + akis)
import { Sakai } from "@sakai/sdk";

const providers = [{ id: "lmstudio", adapter: "openai", baseUrl: "http://127.0.0.1:1234/v1", keyEnv: "" }];
const models = [
  { ref: "lmstudio/gemma-3-2b-it", provider: "lmstudio", native: "gemma-3-2b-it", caps: ["text", "stream"] as never, tags: ["small"] },
];

let sayac = 0;
let sonIstek: { url: string; body: unknown; headers: Record<string, string> } | null = null;

const sahteFetch = async (url: string | URL | Request, init?: RequestInit) => {
  sayac++;
  const body = JSON.parse(String(init?.body));
  sonIstek = { url: String(url), body, headers: (init?.headers ?? {}) as Record<string, string> };
  if (body.stream) {
    const sse =
      'data: {"choices":[{"delta":{"content":"mer"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"haba"}}]}\n\n' +
      'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n' +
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
  keys: {},
  fetch: sahteFetch as never,
});

const istek = {
  version: "v1" as const,
  messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "selam" }] }],
};

const cevap = await temel.run(istek);
console.log("1) auto cevap:", JSON.stringify(cevap.content), "| provider:", cevap.provider);

let birlesik = "";
for await (const olay of temel.stream({ ...istek, stream: true })) {
  if (olay.type === "text") birlesik += olay.text;
  if (olay.type === "error") console.log("2) hata:", olay.error.code);
}
console.log("2) akis metni:", birlesik);
console.log("3) url:", (sonIstek as { url?: string } | null)?.url, "| cagri sayisi:", sayac);

try {
  await temel.run({ ...istek, target: "yok/boyle" } as never);
} catch (e) {
  console.log("4) bilinmeyen hedef:", JSON.stringify(e));
}
