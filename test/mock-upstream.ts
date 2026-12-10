// test/mock-upstream.ts - sahte saglayici (yalniz test)
let aracCagrisi = 0;

const sunucu = Bun.serve({
  port: 8599,
  hostname: "127.0.0.1",
  async fetch(req) {
    const yol = new URL(req.url).pathname;

    if (yol.endsWith("/models")) {
      return Response.json({
        object: "list",
        data: [{ id: "mock-fast" }, { id: "mock-code" }, { id: "mock-embed" }],
      });
    }

    if (!yol.endsWith("/chat/completions")) return new Response("yok", { status: 404 });

    const body = (await req.json()) as {
      stream?: boolean;
      messages?: { role: string; content?: unknown }[];
    };

    const aracSonucu = (body.messages ?? []).find((m) => m.role === "tool");

    if (aracSonucu) {
      const metin =
        typeof aracSonucu.content === "string" ? aracSonucu.content : JSON.stringify(aracSonucu.content);
      return Response.json({
        id: "mock2",
        choices: [
          { message: { role: "assistant", content: `saat: ${metin}` }, finish_reason: "stop" },
        ],
        usage: { prompt_tokens: 9, completion_tokens: 4 },
      });
    }

    const araclar = (body as { tools?: unknown[] }).tools;

    if (Array.isArray(araclar) && araclar.length) {
      aracCagrisi++;
      return Response.json({
        id: `mock-tool-${aracCagrisi}`,
        choices: [
          {
            message: {
              role: "assistant",
              content: "",
              tool_calls: [
                {
                  id: "call_1",
                  type: "function",
                  function: { name: "time", arguments: "{}" },
                },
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
        'data: {"id":"m","choices":[{"delta":{"content":"mock "}}]}\n\n' +
        'data: {"id":"m","choices":[{"delta":{"content":"akis"}}]}\n\n' +
        'data: {"id":"m","choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":5,"completion_tokens":3}}\n\n' +
        "data: [DONE]\n\n";
      return new Response(sse, { headers: { "content-type": "text/event-stream" } });
    }

    aracCagrisi++;
    return Response.json({
      id: `mock-tool-${aracCagrisi}`,
      choices: [
        {
          message: {
            role: "assistant",
            content: "",
            tool_calls: [
              {
                id: "call_1",
                type: "function",
                function: { name: "time", arguments: "{}" },
              },
            ],
          },
          finish_reason: "tool_calls",
        },
      ],
      usage: { prompt_tokens: 6, completion_tokens: 2 },
    });
  },
});

console.log(`mock hazir: ${sunucu.port}`);
