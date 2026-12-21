// dugum testi: JSON tanimli LLM dugumu, sema dogrulama, tekrar deneme, araclar ve akis zinciri
import { describe, expect, test } from "bun:test";
import type { SakaiRequest, SakaiResponse, Tool } from "@sakai/protocol";
import { VERSION } from "@sakai/protocol";
import {
  DugumHatasi,
  akisCalistir,
  dugumCalistir,
  jsonAyikla,
  sablonCoz,
  semaDogrula,
  type AkisTanimi,
  type DugumTanimi,
  type LlmCalistirici,
} from "../packages/nodes/src/index";

function cevap(metin: string, input = 10, output = 5, provider = "mock", native = "m1"): SakaiResponse {
  return {
    id: "r",
    provider,
    native,
    content: [{ type: "text", text: metin }],
    finish: "stop",
    usage: { input, output },
  };
}

function sahteLlm(yanitlar: (SakaiResponse | Error)[]): { llm: LlmCalistirici; istekler: SakaiRequest[] } {
  const istekler: SakaiRequest[] = [];
  const llm: LlmCalistirici = {
    async run(req) {
      istekler.push(req);
      const y = yanitlar.shift();
      if (!y) throw new Error("sahte yanit kalmadi");
      if (y instanceof Error) throw y;
      return y;
    },
  };
  return { llm, istekler };
}

const niyet: DugumTanimi = {
  id: "niyet",
  system: "Sen yonlendiricisin.",
  prompt: "Kullanici istegi:\n{{input.metin}}",
  input: {
    type: "object",
    properties: { metin: { type: "string", minLength: 1 } },
    required: ["metin"],
    additionalProperties: false,
  },
  output: {
    type: "object",
    properties: {
      uygulama: { type: "string", enum: ["dosyalar", "terminal"] },
      hedef: { type: "string" },
    },
    required: ["uygulama", "hedef"],
    additionalProperties: false,
  },
  thinking: false,
  temperature: 0,
  maxOutput: 128,
  retries: 1,
};

const araclar: Tool[] = [
  { name: "files_list", description: "list files", parameters: { type: "object", properties: {} } },
  { name: "terminal_run", description: "run command", parameters: { type: "object", properties: {} } },
];

describe("sema ve sablon yardimcilari", () => {
  test("semaDogrula tip, gerekli alan ve enum yakalar", () => {
    expect(semaDogrula(niyet.output, { uygulama: "dosyalar", hedef: "not.txt" })).toEqual([]);
    expect(semaDogrula(niyet.output, { uygulama: "sohbet", hedef: "x" }).length).toBeGreaterThan(0);
    expect(semaDogrula(niyet.output, { uygulama: "dosyalar" }).join(" ")).toContain("hedef");
    expect(semaDogrula(niyet.output, { uygulama: "dosyalar", hedef: "x", ek: 1 }).join(" ")).toContain("izin verilmeyen");
  });

  test("sablonCoz tam yer tutucuda tipi korur, metin icinde yerlestirir", () => {
    expect(sablonCoz({ metin: "{{input.metin}}" }, { input: { metin: "abc" } })).toEqual({ metin: "abc" });
    expect(sablonCoz({ sayi: "{{input.sayi}}" }, { input: { sayi: 5 } })).toEqual({ sayi: 5 });
    expect(sablonCoz("Merhaba {{prev.ad}}!", { prev: { ad: "Halil" } })).toBe("Merhaba Halil!");
    expect(sablonCoz("{{nodes.niyet.hedef}}", { nodes: { niyet: { hedef: "a.txt" } } })).toBe("a.txt");
  });

  test("jsonAyikla kod blogu ve aciklama icindeki JSON'u bulur", () => {
    expect(jsonAyikla('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonAyikla('Sonuc: {"a":"x}y","b":[1,2]} umarim oldu')).toEqual({ a: "x}y", b: [1, 2] });
    expect(() => jsonAyikla("hic json yok")).toThrow();
  });
});

describe("dugumCalistir", () => {
  test("JSON girdi -> model (dusunme kapali) -> JSON cikti", async () => {
    const { llm, istekler } = sahteLlm([cevap('```json\n{"uygulama":"dosyalar","hedef":"test/notlar.txt"}\n```', 12, 7)]);
    const sonuc = await dugumCalistir(niyet, { metin: "notlar.txt dosyasini ac" }, { llm, model: "local/test" });

    expect(sonuc.node).toBe("niyet");
    expect(sonuc.output).toEqual({ uygulama: "dosyalar", hedef: "test/notlar.txt" });
    expect(sonuc.meta.attempts).toBe(1);
    expect(sonuc.meta.usage).toEqual({ input: 12, output: 7 });
    expect(sonuc.meta.provider).toBe("mock");

    expect(istekler.length).toBe(1);
    const istek = istekler[0]!;
    expect(istek.version).toBe(VERSION);
    expect(istek.target).toBe("local/test");
    expect(istek.thinking).toBe(false);
    expect(istek.params?.temperature).toBe(0);
    expect(istek.params?.maxOutput).toBe(128);
    expect(istek.instructions).toContain("Sen yonlendiricisin.");
    expect(istek.instructions).toContain("JSON semasi");
    expect(istek.messages[0]?.content[0]).toEqual({ type: "text", text: "Kullanici istegi:\nnotlar.txt dosyasini ac" });
    expect(istek.tools).toBeUndefined();
  });

  test("girdi semaya uymazsa modele gitmeden bad_input verir", async () => {
    const { llm, istekler } = sahteLlm([]);
    await expect(dugumCalistir(niyet, { metin: "" }, { llm })).rejects.toMatchObject({ code: "bad_input" });
    await expect(dugumCalistir(niyet, {}, { llm })).rejects.toMatchObject({ code: "bad_input" });
    expect(istekler.length).toBe(0);
  });

  test("gecersiz JSON sonrasi tekrar dener ve kullanimi toplar", async () => {
    const { llm, istekler } = sahteLlm([
      cevap("Bunu yapamam", 10, 4),
      cevap('{"uygulama":"terminal","hedef":"npm test"}', 20, 6),
    ]);
    const sonuc = await dugumCalistir(niyet, { metin: "npm test calistir" }, { llm });

    expect(sonuc.meta.attempts).toBe(2);
    expect(sonuc.meta.usage).toEqual({ input: 30, output: 10 });
    expect(istekler.length).toBe(2);
    const ikinci = istekler[1]!;
    expect(ikinci.messages.length).toBe(3);
    expect(ikinci.messages[1]).toMatchObject({ role: "assistant", content: [{ type: "text", text: "Bunu yapamam" }] });
    expect(JSON.stringify(ikinci.messages[2]?.content)).toContain("gecerli JSON");
  });

  test("sema tutmayan cikti tekrar denemeler sonrasi invalid_output olur", async () => {
    const { llm, istekler } = sahteLlm([
      cevap('{"uygulama":"sohbet","hedef":"x"}'),
      cevap('{"uygulama":"dosyalar"}'),
    ]);
    await expect(dugumCalistir(niyet, { metin: "x" }, { llm })).rejects.toMatchObject({ code: "invalid_output" });
    expect(istekler.length).toBe(2);
  });

  test("araclar dugum bazinda sinirlanir", async () => {
    const { llm, istekler } = sahteLlm([cevap('{"uygulama":"dosyalar","hedef":"."}')]);
    const aracli: DugumTanimi = { ...niyet, tools: ["files_list"], maxToolRounds: 2 };
    await dugumCalistir(aracli, { metin: "listele" }, { llm, tools: araclar });
    expect(istekler[0]?.tools?.map((t) => t.name)).toEqual(["files_list"]);
    expect(istekler[0]?.toolChoice).toBe("auto");
    expect(istekler[0]?.maxToolRounds).toBe(2);

    const { llm: llmL, istekler: isteklerL } = sahteLlm([]);
    await expect(
      dugumCalistir({ ...niyet, tools: ["olmayan_arac"] }, { metin: "x" }, { llm: llmL, tools: araclar }),
    ).rejects.toMatchObject({ code: "bad_definition" });
    expect(isteklerL.length).toBe(0);
  });

  test("model hatasi llm_error olarak doner", async () => {
    const { llm } = sahteLlm([new Error("baglanti koptu")]);
    const hata = await dugumCalistir(niyet, { metin: "x" }, { llm }).catch((e) => e);
    expect(hata).toBeInstanceOf(DugumHatasi);
    expect((hata as DugumHatasi).code).toBe("llm_error");
  });
});

describe("akisCalistir", () => {
  const akis: AkisTanimi = {
    id: "ozet-ve-baslik",
    input: {
      type: "object",
      properties: { metin: { type: "string", minLength: 1 } },
      required: ["metin"],
      additionalProperties: false,
    },
    nodes: [
      {
        id: "ozet",
        system: "Ozetle.",
        prompt: "Metin:\n{{input.metin}}",
        input: { type: "object", properties: { metin: { type: "string" } }, required: ["metin"] },
        output: { type: "object", properties: { ozet: { type: "string" } }, required: ["ozet"] },
        thinking: false,
      },
      {
        id: "baslik",
        system: "Baslik uret.",
        prompt: "Ozet:\n{{input.ozet}}",
        input: { type: "object", properties: { ozet: { type: "string" } }, required: ["ozet"] },
        output: { type: "object", properties: { baslik: { type: "string", maxLength: 80 } }, required: ["baslik"] },
      },
    ],
    steps: [
      { node: "ozet", input: { metin: "{{input.metin}}" } },
      { node: "baslik", input: { ozet: "{{prev.ozet}}" } },
    ],
  };

  test("dugumler zincirlenir, ciktilar ve kullanim toplanir", async () => {
    const { llm, istekler } = sahteLlm([
      cevap('{"ozet":"Kisa ozet."}', 10, 4),
      cevap('{"baslik":"Kisa Baslik"}', 8, 3),
    ]);
    const sonuc = await akisCalistir(akis, { metin: "Uzun Turkce metin." }, { llm });

    expect(sonuc.flow).toBe("ozet-ve-baslik");
    expect(sonuc.output).toEqual({ baslik: "Kisa Baslik" });
    expect(sonuc.nodes).toEqual({ ozet: { ozet: "Kisa ozet." }, baslik: { baslik: "Kisa Baslik" } });
    expect(sonuc.meta.usage).toEqual({ input: 18, output: 7 });
    expect(sonuc.meta.steps.map((s) => s.node)).toEqual(["ozet", "baslik"]);
    expect(sonuc.meta.steps.every((s) => s.attempts === 1)).toBe(true);

    expect(istekler.length).toBe(2);
    expect((istekler[0]!.messages[0]!.content[0] as { text: string }).text).toContain("Uzun Turkce metin.");
    expect((istekler[1]!.messages[0]!.content[0] as { text: string }).text).toContain("Kisa ozet.");
    expect(istekler.every((r) => r.thinking === false)).toBe(true);
  });

  test("bilinmeyen dugum veya bozuk tanim bad_definition verir", async () => {
    const { llm } = sahteLlm([]);
    await expect(
      akisCalistir({ ...akis, steps: [{ node: "yok" }] }, { metin: "x" }, { llm }),
    ).rejects.toMatchObject({ code: "bad_definition" });
    await expect(akisCalistir({ ...akis, steps: [] }, { metin: "x" }, { llm })).rejects.toMatchObject({
      code: "bad_definition",
    });
  });

  test("akis girdisi semaya uymazsa bad_input verir", async () => {
    const { llm, istekler } = sahteLlm([]);
    await expect(akisCalistir(akis, { metin: "" }, { llm })).rejects.toMatchObject({ code: "bad_input" });
    expect(istekler.length).toBe(0);
  });
});
