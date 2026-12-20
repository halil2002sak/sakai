// secim testi: basit - yetenek + sira
import { describe, expect, test } from "bun:test";
import type { ModelDef, ProviderDef, SakaiRequest } from "@sakai/protocol";
import { buildRegistry, pick, resolve } from "@sakai/registry";

const saglayicilar: ProviderDef[] = [
  { id: "lmstudio", adapter: "openai", baseUrl: "http://127.0.0.1:1234/v1", keyEnv: "" },
  { id: "x", adapter: "openai", baseUrl: "https://x/v1", keyEnv: "X_KEY" },
];

const modeller: ModelDef[] = [
  { ref: "lmstudio/gemma-3-2b-it", provider: "lmstudio", native: "gemma-3-2b-it", caps: ["text", "stream"], tags: ["small"] },
  { ref: "x/gorsel", provider: "x", native: "vision", caps: ["text", "stream", "image"] },
];

const reg = buildRegistry(saglayicilar, modeller, { X_KEY: "k" });

function istek(ek: Partial<SakaiRequest> = {}): SakaiRequest {
  return {
    version: "v1",
    messages: [{ role: "user", content: [{ type: "text", text: "selam" }] }],
    ...ek,
  };
}

function ref(secim: ReturnType<typeof pick>): string {
  return "alias" in secim ? secim.alias : `hata:${secim.code}`;
}

describe("pick", () => {
  test("auto ilk uygun modeli secer (LM Studio kucuk model dahil)", () => {
    expect(ref(pick(reg, istek({ stream: true })))).toBe("lmstudio/gemma-3-2b-it");
  });

  test("anahtarsiz yerel saglayici kayitta kalir", () => {
    const s = pick(reg, istek());
    expect("cfg" in s ? s.cfg.keyEnv : "?").toBe("");
    expect("cfg" in s ? s.cfg.key : undefined).toBeUndefined();
  });

  test("gorsel istegi gorsel yetenekli modele gider", () => {
    const r = istek({ messages: [{ role: "user", content: [{ type: "image", url: "https://x/a.jpg" }] }] });
    expect(ref(pick(reg, r))).toBe("x/gorsel");
  });

  test("karsilayan model yoksa unsupported", () => {
    const r = istek({ messages: [{ role: "user", content: [{ type: "audio", url: "https://x/a.mp3" }] }] });
    expect(ref(pick(reg, r))).toBe("hata:unsupported");
  });

  test("bilinmeyen ref yok", () => {
    expect(resolve(reg, "yok/yok")).toBeNull();
  });
});
