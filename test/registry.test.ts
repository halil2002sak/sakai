// secim testi: siklet, yetenek, acik/kapali
import { describe, expect, test } from "bun:test";
import type { ModelDef, ProviderDef, SakaiRequest } from "@sakai/protocol";
import { buildRegistry, candidates, pick, resolve } from "@sakai/registry";

const saglayicilar: ProviderDef[] = [
  { id: "x", adapter: "openai", baseUrl: "https://x/v1", keyEnv: "X_KEY" },
];

const modeller: ModelDef[] = [
  { ref: "x/hizli", provider: "x", native: "fast", caps: ["text", "stream"], tier: "low", tags: ["fast"] },
  { ref: "x/orta", provider: "x", native: "mid", caps: ["text", "stream", "image"], tier: "medium", tags: ["strong"] },
  { ref: "x/agir", provider: "x", native: "high", caps: ["text", "stream"], tier: "high", tags: ["strong"] },
];

const reg = buildRegistry(saglayicilar, modeller, { X_KEY: "k" });

function istek(reasoning?: Record<string, unknown>): SakaiRequest {
  return {
    version: "v1",
    messages: [{ role: "user", content: [{ type: "text", text: "selam" }] }],
    ...(reasoning ? { reasoning: reasoning as never } : {}),
  };
}

function ref(secim: ReturnType<typeof pick>): string {
  return "alias" in secim ? secim.alias : `hata:${secim.code}`;
}

describe("pick", () => {
  test("siklet low yalniz low secer", () => {
    expect(ref(pick(reg, istek({ tier: "low" })))).toBe("x/hizli");
  });

  test("siklet high yalniz high secer", () => {
    expect(ref(pick(reg, istek({ tier: "high" })))).toBe("x/agir");
  });

  test("gorsel istegi vision modeli ister", () => {
    const r: SakaiRequest = {
      ...istek({ tier: "medium" }),
      messages: [{ role: "user", content: [{ type: "image", url: "https://x/a.jpg" }] }],
    };
    expect(ref(pick(reg, r))).toBe("x/orta");
  });

  test("siklet auto tum gruplardan secer", () => {
    const s = pick(reg, istek({ tier: "auto" }));
    expect(ref(s)).toBe("x/hizli");
  });

  test("kapali model secilmez", () => {
    const s = pick(reg, istek({ tier: "low", enabled: ["x/agir"] }));
    expect("code" in s ? s.code : "").toBe("unsupported");
  });

  test("enabled listesi daraltir", () => {
    const s = pick(reg, istek({ tier: "high", enabled: ["x/agir"] }));
    expect(ref(s)).toBe("x/agir");
  });

  test("adaylar siklete gore", () => {
    expect(candidates(reg, "high")).toEqual(["x/agir"]);
    expect(candidates(reg, "low", ["x/hizli"])).toEqual(["x/hizli"]);
  });

  test("bilinmeyen ref yok", () => {
    expect(resolve(reg, "yok/yok")).toBeNull();
  });
});
