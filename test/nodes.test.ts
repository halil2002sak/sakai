// dugum testi: JSON tanimli LLM dugumu (model sadece deger uretir, JSON'u uygulama kurar)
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

function kullaniciMetni(req: SakaiRequest): string {
  const blok = req.messages[0]?.content[0];
  return blok && blok.type === "text" ? blok.text : "";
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
      islem: { type: "string", enum: ["ac", "calistir"] },
      hedef: { type: "string" },
    },
    required: ["uygulama", "islem", "hedef"],
    additionalProperties: false,
  },
  values: {
    uygulama: "Hangi uygulama? dosyalar veya terminal.",
    islem: "Islem turu: ac veya calistir.",
    hedef: "Hedefi kisa yaz.",
  },
  thinking: false,
  temperature: 0,
  maxOutput: 80,
  retries: 1,
};

const araclar: Tool[] = [
  { name: "files_list", description: "list files", parameters: { type: "object", properties: {} } },
  { name: "terminal_run", description: "run command", parameters: { type: "object", properties: {} } },
];

describe("sema ve sablon yardimcilari", () => {
  test("semaDogrula tip, gerekli alan ve enum yakalar", () => {
    expect(semaDogrula(niyet.output, { uygulama: "dosyalar", islem: "ac", hedef: "not.txt" })).toEqual([]);
    expect(semaDogrula(niyet.output, { uygulama: "sohbet", islem: "ac", hedef: "x" }).length).toBeGreaterThan(0);
    expect(semaDogrula(niyet.output, { uygulama: "dosyalar", islem: "ac" }).join(" ")).toContain("hedef");
    expect(semaDogrula(niyet.output, { uygulama: "dosyalar", islem: "ac", hedef: "x", ek: 1 }).join(" ")).toContain("izin verilmeyen");
  });

  test("sablonCoz tam yer tutucuda tipi korur, metin icinde yerlestirir", () => {
    expect(sablonCoz({ metin: "{{input.metin}}" }, { input: { metin: "abc" } })).toEqual({ metin: "abc" });
    expect(sablonCoz({ sayi: "{{input.sayi}}" }, { input: { sayi: 5 } })).toEqual({ sayi: 5 });
    expect(sablonCoz("Merhaba {{prev.ad}}!", { prev: { ad: "Halil" } })).toBe("Merhaba Halil!");
    expect(sablonCoz("{{nodes.niyet.hedef}}", { nodes: { niyet: { hedef: "a.txt" } } })).toBe("a.txt");
  });

  test("jsonAyikla yardimcisi hala calisir", () => {
    expect(jsonAyikla('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(jsonAyikla('Sonuc: {"a":"x}y","b":[1,2]} umarim oldu')).toEqual({ a: "x}y", b: [1, 2] });
  });
});

describe("dugumCalistir (deger doldurma)", () => {
  test("model JSON uretmez; her alanin degerini yazar, JSON'u uygulama kurar", async () => {
    const { llm, istekler } = sahteLlm([
      cevap("```\ndosyalar\n```", 10, 2),
      cevap("\"ac\"", 12, 2),
      cevap("test/notlar.txt", 14, 3),
    ]);
    const sonuc = await dugumCalistir(niyet, { metin: "notlar.txt dosyasini ac" }, { llm, model: "local/test" });

    expect(sonuc.node).toBe("niyet");
    expect(sonuc.output).toEqual({ uygulama: "dosyalar", islem: "ac", hedef: "test/notlar.txt" });
    expect(sonuc.meta.attempts).toBe(3);
    expect(sonuc.meta.usage).toEqual({ input: 36, output: 7 });
    expect(sonuc.meta.provider).toBe("mock");

    expect(istekler.length).toBe(3);
    const ilk = istekler[0]!;
    expect(ilk.version).toBe(VERSION);
    expect(ilk.target).toBe("local/test");
    expect(ilk.thinking).toBe(false);
    expect(ilk.params?.temperature).toBe(0);
    expect(ilk.params?.maxOutput).toBe(80);
    expect(ilk.instructions).toContain("Sen yonlendiricisin.");
    expect(ilk.instructions).toContain("YALNIZCA degerini");
    expect(ilk.instructions).not.toContain("JSON semasi");
    expect(kullaniciMetni(ilk)).toContain("Kullanici istegi:\nnotlar.txt dosyasini ac");
    expect(kullaniciMetni(ilk)).toContain("Gorev:");
    expect(kullaniciMetni(ilk)).toContain("dosyalar, terminal");
    expect(ilk.tools).toBeUndefined();

    const ucuncu = istekler[2]!;
    expect(kullaniciMetni(ucuncu)).toContain("Hedefi kisa yaz.");
  });

  test("girdi semaya uymazsa modele gitmeden bad_input verir", async () => {
    const { llm, istekler } = sahteLlm([]);
    await expect(dugumCalistir(niyet, { metin: "" }, { llm })).rejects.toMatchObject({ code: "bad_input" });
    await expect(dugumCalistir(niyet, {}, { llm })).rejects.toMatchObject({ code: "bad_input" });
    expect(istekler.length).toBe(0);
  });

  test("gecersiz deger sonrasi tekrar dener ve kullanimi toplar", async () => {
    const { llm, istekler } = sahteLlm([
      cevap("sohbet", 10, 2),
      cevap("dosyalar", 20, 3),
      cevap("ac", 5, 1),
      cevap("x.txt", 6, 1),
    ]);
    const sonuc = await dugumCalistir(niyet, { metin: "x.txt ac" }, { llm });

    expect(sonuc.output).toEqual({ uygulama: "dosyalar", islem: "ac", hedef: "x.txt" });
    expect(sonuc.meta.attempts).toBe(4);
    expect(sonuc.meta.usage).toEqual({ input: 41, output: 7 });
    const ikinci = istekler[1]!;
    expect(ikinci.messages.length).toBe(3);
    expect(ikinci.messages[1]).toMatchObject({ role: "assistant", content: [{ type: "text", text: "sohbet" }] });
    expect(JSON.stringify(ikinci.messages[2]?.content)).toContain("gecerli degildi");
  });

  test("deger tekrar denemeler sonrasi gecersizse invalid_output olur", async () => {
    const { llm, istekler } = sahteLlm([cevap("sohbet"), cevap("baska")]);
    await expect(dugumCalistir(niyet, { metin: "x" }, { llm })).rejects.toMatchObject({ code: "invalid_output" });
    expect(istekler.length).toBe(2);
  });

  test("sayi, boolean, dizi ve enum degerleri cozulur", async () => {
    const tipler: DugumTanimi = {
      id: "tipler",
      prompt: "Girdi: {{input}}",
      values: {
        sayi: "Sayiyi yaz.",
        oran: "Orani yaz.",
        aktif: "Aktif mi?",
        etiketler: "Etiketleri yaz.",
        seviye: "Seviyeyi yaz.",
      },
      output: {
        type: "object",
        properties: {
          sayi: { type: "integer" },
          oran: { type: "number" },
          aktif: { type: "boolean" },
          etiketler: { type: "array", items: { type: "string" } },
          seviye: { type: "string", enum: ["dusuk", "yuksek"] },
        },
        required: ["sayi", "oran", "aktif", "etiketler", "seviye"],
        additionalProperties: false,
      },
    };
    const { llm } = sahteLlm([
      cevap("42"),
      cevap("3,5"),
      cevap("evet"),
      cevap("- elma\n- armut\n1. cilek"),
      cevap("YUKSEK."),
    ]);
    const sonuc = await dugumCalistir(tipler, {}, { llm });
    expect(sonuc.output).toEqual({ sayi: 42, oran: 3.5, aktif: true, etiketler: ["elma", "armut", "cilek"], seviye: "yuksek" });
  });

  test("ic ice JSON alanlari nokta yoluyla doldurulur", async () => {
    const icIce: DugumTanimi = {
      id: "kisi",
      prompt: "Metin: {{input.metin}}",
      values: { ad: "Adi yaz.", "adres.sehir": "Sehri yaz." },
      output: {
        type: "object",
        properties: {
          ad: { type: "string" },
          adres: {
            type: "object",
            properties: { sehir: { type: "string" } },
            required: ["sehir"],
            additionalProperties: false,
          },
        },
        required: ["ad", "adres"],
        additionalProperties: false,
      },
    };
    const { llm } = sahteLlm([cevap("Halil"), cevap("Ankara")]);
    const sonuc = await dugumCalistir(icIce, { metin: "Halil Ankara" }, { llm });
    expect(sonuc.output).toEqual({ ad: "Halil", adres: { sehir: "Ankara" } });
  });

  test("values tanimi eksik veya sema disiysa bad_definition verir", async () => {
    const { llm, istekler } = sahteLlm([]);
    await expect(dugumCalistir({ ...niyet, values: {} }, { metin: "x" }, { llm })).rejects.toMatchObject({ code: "bad_definition" });
    await expect(
      dugumCalistir({ ...niyet, values: { olmayan: "x" } }, { metin: "x" }, { llm }),
    ).rejects.toMatchObject({ code: "bad_definition" });
    await expect(
      dugumCalistir({ ...niyet, values: { uygulama: "a", islem: "b" } }, { metin: "x" }, { llm }),
    ).rejects.toMatchObject({ code: "bad_definition" });
    expect(istekler.length).toBe(0);
  });

  test("araclar dugum bazinda sinirlanir", async () => {
    const { llm, istekler } = sahteLlm([cevap("a.txt")]);
    const aracli: DugumTanimi = {
      id: "listele",
      prompt: "Listele",
      values: { hedef: "Dosyayi yaz." },
      output: { type: "object", properties: { hedef: { type: "string" } }, required: ["hedef"] },
      tools: ["files_list"],
      maxToolRounds: 2,
    };
    await dugumCalistir(aracli, {}, { llm, tools: araclar });
    expect(istekler[0]?.tools?.map((t) => t.name)).toEqual(["files_list"]);
    expect(istekler[0]?.toolChoice).toBe("auto");
    expect(istekler[0]?.maxToolRounds).toBe(2);

    const { llm: llmL, istekler: isteklerL } = sahteLlm([]);
    await expect(
      dugumCalistir({ ...aracli, tools: ["olmayan_arac"] }, {}, { llm: llmL, tools: araclar }),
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
        values: { ozet: "Kisa ozet yaz." },
        thinking: false,
      },
      {
        id: "baslik",
        system: "Baslik uret.",
        prompt: "Ozet:\n{{input.ozet}}",
        input: { type: "object", properties: { ozet: { type: "string" } }, required: ["ozet"] },
        output: { type: "object", properties: { baslik: { type: "string", maxLength: 80 } }, required: ["baslik"] },
        values: { baslik: "Kisa baslik yaz." },
      },
    ],
    steps: [
      { node: "ozet", input: { metin: "{{input.metin}}" } },
      { node: "baslik", input: { ozet: "{{prev.ozet}}" } },
    ],
  };

  test("dugumler zincirlenir, ciktilar ve kullanim toplanir", async () => {
    const { llm, istekler } = sahteLlm([cevap("Kisa ozet.", 10, 4), cevap("Kisa Baslik", 8, 3)]);
    const sonuc = await akisCalistir(akis, { metin: "Uzun Turkce metin." }, { llm });

    expect(sonuc.flow).toBe("ozet-ve-baslik");
    expect(sonuc.output).toEqual({ baslik: "Kisa Baslik" });
    expect(sonuc.nodes).toEqual({ ozet: { ozet: "Kisa ozet." }, baslik: { baslik: "Kisa Baslik" } });
    expect(sonuc.meta.usage).toEqual({ input: 18, output: 7 });
    expect(sonuc.meta.steps.map((s) => s.node)).toEqual(["ozet", "baslik"]);
    expect(sonuc.meta.steps.every((s) => s.attempts === 1)).toBe(true);

    expect(istekler.length).toBe(2);
    expect(kullaniciMetni(istekler[0]!)).toContain("Uzun Turkce metin.");
    expect(kullaniciMetni(istekler[1]!)).toContain("Kisa ozet.");
    expect(istekler.every((r) => r.thinking === false)).toBe(true);
  });

  test("bilinmeyen dugum veya bozuk tanim bad_definition verir", async () => {
    const { llm } = sahteLlm([]);
    await expect(akisCalistir({ ...akis, steps: [{ node: "yok" }] }, { metin: "x" }, { llm })).rejects.toMatchObject({
      code: "bad_definition",
    });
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
