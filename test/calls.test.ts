// calls testi: sadelestirilmis head/body istegi (config + contexts + tasks)
import { describe, expect, test } from "bun:test";
import type { SakaiRequest, SakaiResponse } from "@sakai/protocol";
import { CallsHatasi, callsCalistir, callsMi, callsSohbetCoz, type CallsLlm } from "../apps/gateway/src/calls";

function cevap(metin: string, input = 10, output = 2, provider = "local", native = "test"): SakaiResponse {
  return {
    id: "r",
    provider,
    native,
    content: [{ type: "text", text: metin }],
    finish: "stop",
    usage: { input, output },
  };
}

function sahteLlm(yanitlar: (SakaiResponse | Error)[]): { llm: CallsLlm; istekler: SakaiRequest[] } {
  const istekler: SakaiRequest[] = [];
  const llm: CallsLlm = {
    async run(req) {
      istekler.push(req);
      const y = yanitlar.shift();
      if (!y) throw new Error("sahte yanit kalmadi");
      if (y instanceof Error) throw y;
      return y;
    },
    models: () => [
      { ref: "local/test", provider: "local", native: "test" },
      { ref: "openai/big", provider: "openai", native: "big" },
    ],
  };
  return { llm, istekler };
}

function kullanici(req: SakaiRequest): string {
  return req.messages[0]!.content
    .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("\n");
}

const karisik = {
  head: { version: "v1" },
  body: {
    config: { provider: "auto", model: "auto" },
    contexts: [{ type: "text", text: "Open notlar.txt and summarize it briefly." }],
    tasks: {
      route: {
        kind: "choice",
        instruction: "Which app should handle this request?",
        options: [
          { id: "files", description: "Open, list or edit files" },
          { id: "terminal", description: "Run shell commands" },
          { id: "chat", description: "General conversation" },
        ],
        default: "chat",
      },
      urgent: { kind: "predicate", instruction: "Is this request urgent?", default: false },
      priority: {
        kind: "score",
        instruction: "How important is this request?",
        levels: ["low", "medium", "high"],
        default: "medium",
      },
      summary: { kind: "text", instruction: "Write a short summary for the user." },
    },
  },
};

describe("callsMi", () => {
  test("head + body olan istegi tanir", () => {
    expect(callsMi(karisik)).toBe(true);
    expect(callsMi({ version: "v1", messages: [] })).toBe(false);
    expect(callsMi(null)).toBe(false);
  });
});

describe("callsCalistir (yeni calls formati)", () => {
  test("karar ve uretim gorevleri tek istekte tek cevapta toplanir", async () => {
    const { llm, istekler } = sahteLlm([
      cevap("files", 10, 1),
      cevap("No", 8, 1),
      cevap("HIGH.", 8, 1),
      cevap("The user wants to open and summarize notlar.txt.", 12, 6),
    ]);
    const sonuc = await callsCalistir(karisik, llm);

    expect(sonuc.head).toEqual({ version: "v1" });
    expect(sonuc.body.output).toEqual({
      route: "files",
      urgent: false,
      priority: "high",
      summary: "The user wants to open and summarize notlar.txt.",
    });
    expect(sonuc.body.meta.usage).toEqual({ input: 38, output: 9 });
    expect(sonuc.body.meta.provider).toBe("local");
    expect(sonuc.body.meta.model).toBe("local/test");
    expect(sonuc.body.meta.ms).toBeNumber();

    expect(istekler.length).toBe(4);
    for (const req of istekler) {
      expect(req.thinking).toBe(false);
      expect(req.target).toBeUndefined();
      expect(req.tools).toEqual([]);
      expect(req.params?.temperature).toBe(0);
    }
    const ilk = istekler[0]!;
    expect(kullanici(ilk)).toContain("Open notlar.txt and summarize it briefly.");
    expect(kullanici(ilk)).toContain("files: Open, list or edit files");
    expect(kullanici(ilk)).toContain("Answer with ONLY one option id");
    expect(ilk.params?.maxOutput).toBe(24);
    expect(istekler[1]!.params?.maxOutput).toBe(24);
    expect(istekler[3]!.params?.maxOutput).toBe(512);
    expect(kullanici(istekler[1]!)).toContain("Answer with ONLY yes or no");
    expect(kullanici(istekler[2]!)).toContain("low");
    expect(kullanici(istekler[3]!)).toContain("Write only the requested content");
  });

  test("gecersiz cevapta tekrar dener, olmazsa default kullanir", async () => {
    const { llm, istekler } = sahteLlm([
      cevap("maybe", 5, 1),
      cevap("still not an option", 5, 1),
      cevap("true", 3, 1),
      cevap("medium", 3, 1),
      cevap("kisa ozet", 4, 2),
    ]);
    const sonuc = await callsCalistir(karisik, llm);

    expect(sonuc.body.output).toEqual({ route: "chat", urgent: true, priority: "medium", summary: "kisa ozet" });
    expect(istekler.length).toBe(5);
    expect(istekler[1]!.messages.length).toBe(3);
    expect(JSON.stringify(istekler[1]!.messages[2]?.content)).toContain("Previous answer was invalid");
  });

  test("default yoksa ve cevap gecersizse invalid_output doner", async () => {
    const { llm } = sahteLlm([cevap("bilmiyorum"), cevap("yine olmadi")]);
    const istek = {
      head: { version: "v1" },
      body: {
        contexts: [{ type: "text", text: "test" }],
        tasks: {
          answer: { kind: "predicate", instruction: "Is this true?", retries: 1 },
        },
      },
    };
    await expect(callsCalistir(istek, llm)).rejects.toMatchObject({ code: "invalid_output" });
  });

  test("contexts base64 ve url modalitelerini bloklara cevirir", async () => {
    const { llm, istekler } = sahteLlm([cevap("ok", 5, 1)]);
    const istek = {
      head: { version: "v1" },
      body: {
        contexts: [
          { type: "text", text: "Look at these." },
          { type: "image", mime: "image/png", encoding: "base64", data: "AAAB" },
          { type: "audio", url: "https://example.com/a.mp3" },
          { type: "file", name: "notes.txt", mime: "text/plain", encoding: "base64", data: "Tm90" },
        ],
        tasks: { summary: { kind: "text", instruction: "Summarize." } },
      },
    };
    await callsCalistir(istek, llm);
    const icerik = istekler[0]!.messages[0]!.content;
    expect(icerik[0]).toEqual({ type: "text", text: "Look at these." });
    expect(icerik[1]).toEqual({ type: "image", url: "data:image/png;base64,AAAB" });
    expect(icerik[2]).toEqual({ type: "audio", url: "https://example.com/a.mp3" });
    expect(icerik[3]).toEqual({ type: "file", url: "data:text/plain;base64,Tm90", name: "notes.txt" });
    expect(icerik[4]).toMatchObject({ type: "text" });
  });

  test("provider ve model secimi cozulur", async () => {
    const taban = {
      head: { version: "v1" },
      body: {
        contexts: [{ type: "text", text: "x" }],
        tasks: { answer: { kind: "predicate", instruction: "Ok?" } },
      },
    };
    const bir = sahteLlm([cevap("yes", 1, 1, "openai", "big")]);
    const s1 = await callsCalistir({ ...taban, body: { ...taban.body, config: { provider: "openai", model: "auto" } } }, bir.llm);
    expect(bir.istekler[0]?.target).toBe("openai/big");
    expect(s1.body.meta.model).toBe("openai/big");

    const iki = sahteLlm([cevap("yes")]);
    await callsCalistir({ ...taban, body: { ...taban.body, config: { provider: "auto", model: "test" } } }, iki.llm);
    expect(iki.istekler[0]?.target).toBe("local/test");

    const uc = sahteLlm([]);
    await expect(
      callsCalistir({ ...taban, body: { ...taban.body, config: { provider: "openai", model: "yok" } } }, uc.llm),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  test("gecersiz istek bad_request verir", async () => {
    const { llm, istekler } = sahteLlm([]);
    await expect(callsCalistir({ head: { version: "v2" }, body: { tasks: {} } }, llm)).rejects.toBeInstanceOf(CallsHatasi);
    await expect(callsCalistir({ head: { version: "v1" }, body: { tasks: {} } }, llm)).rejects.toMatchObject({
      code: "bad_request",
    });
    await expect(
      callsCalistir(
        {
          head: { version: "v1" },
          body: {
            tasks: { x: { kind: "choice", instruction: "?", options: ["a"], default: "b" } },
          },
        },
        llm,
      ),
    ).rejects.toMatchObject({ code: "bad_request" });
    expect(istekler.length).toBe(0);
  });
});

describe("callsSohbetCoz (yeni calls ile stream chat)", () => {
  const { llm } = sahteLlm([]);

  test("rolleri mesajlara, system ve gorev talimatini instructions'a cevirir", () => {
    const ham = {
      head: { version: "v1", threadId: "t1", regenerate: true },
      body: {
        config: { provider: "auto", model: "test", session: "s1", stream: true, temperature: 0.5, maxOutput: 256 },
        contexts: [
          { type: "text", role: "system", text: "You are Sakai." },
          { type: "text", role: "user", text: "merhaba" },
          { type: "text", role: "assistant", text: "selam" },
          { type: "text", role: "user", text: "resim" },
          { type: "image", mime: "image/png", encoding: "base64", data: "AAAB" },
        ],
        tasks: { answer: { kind: "text", instruction: "Reply to the user's last message." } },
      },
    };
    const c = callsSohbetCoz(ham, llm);
    expect(c.threadId).toBe("t1");
    expect(c.regenerate).toBe(true);
    expect(c.kullaniciMetni).toBe("resim");
    expect(c.istek.version).toBe("v1");
    expect(c.istek.target).toBe("local/test");
    expect(c.istek.stream).toBe(true);
    expect(c.istek.session).toBe("s1");
    expect(c.istek.instructions).toBe("You are Sakai.\n\nReply to the user's last message.");
    expect(c.istek.messages).toEqual([
      { role: "user", content: [{ type: "text", text: "merhaba" }] },
      { role: "assistant", content: [{ type: "text", text: "selam" }] },
      {
        role: "user",
        content: [
          { type: "text", text: "resim" },
          { type: "image", url: "data:image/png;base64,AAAB" },
        ],
      },
    ]);
    expect(c.istek.params).toEqual({ temperature: 0.5, maxOutput: 256 });
    expect(c.istek.thinking).toBeUndefined();
    expect(c.istek.tools).toBeUndefined();
  });

  test("stream yoksa, mesaj yoksa veya gorev text degilse bad_request verir", () => {
    const taban = {
      head: { version: "v1" },
      body: {
        config: { stream: true },
        contexts: [{ type: "text", role: "user", text: "merhaba" }],
        tasks: { answer: { kind: "text", instruction: "reply" } },
      },
    };
    expect(() => callsSohbetCoz({ ...taban, body: { ...taban.body, config: { stream: false } } }, llm)).toThrow(CallsHatasi);
    expect(() => callsSohbetCoz({ ...taban, body: { ...taban.body, contexts: [] } }, llm)).toThrow(CallsHatasi);
    expect(() =>
      callsSohbetCoz(
        { ...taban, body: { ...taban.body, tasks: { route: { kind: "choice", instruction: "?", options: ["a"] } } } },
        llm,
      ),
    ).toThrow(CallsHatasi);
  });
});
