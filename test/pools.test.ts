// havuz testi: sade yapi (providers + models) ve LM Studio varligi
import { describe, expect, test } from "bun:test";
import { loadPools } from "@sakai/pools";

const pools = await loadPools();

describe("havuzlar", () => {
  test("saglayici ve model var; yalniz yerel motor", () => {
    expect(pools.providers.length).toBeGreaterThan(0);
    expect(pools.models.length).toBeGreaterThan(0);
    expect(pools.providers.map((p) => p.id)).toEqual(["local"]);
  });

  test("yerel motor saglayicisi anahtarsiz ve local isaretli", () => {
    const lm = pools.providers.find((p) => p.id === "local");
    expect(lm).toBeDefined();
    expect(lm!.baseUrl).toContain("/v1");
    expect(lm!.keyEnv ?? "").toBe("");
    expect(lm!.options?.local).toBe(true);
  });

  test("her modelin saglayicisi ve text yetenegi var, ref tekrar etmez", () => {
    const sag = new Set(pools.providers.map((p) => p.id));
    const gorulen = new Set<string>();
    for (const m of pools.models) {
      expect(sag.has(m.provider)).toBe(true);
      expect(m.provider).toBe("local");
      expect(m.caps.includes("text")).toBe(true);
      expect(gorulen.has(m.ref)).toBe(false);
      gorulen.add(m.ref);
    }
  });
});
