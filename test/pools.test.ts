// havuz testi: yapi ve baglanti tutarliligi
import { describe, expect, test } from "bun:test";
import { loadPools, loadTiers } from "@sakai/pools";

const pools = await loadPools();
const tiers = await loadTiers();

describe("havuzlar dolu", () => {
  test("her havuzda kayit var", () => {
    expect(pools.providers.length).toBeGreaterThan(0);
    expect(pools.models.length).toBeGreaterThan(0);
    expect(pools.tools.length).toBeGreaterThan(0);
    expect(pools.tasks.length).toBeGreaterThan(0);
    expect(pools.agents.length).toBeGreaterThan(0);
    expect(pools.workflows.length).toBeGreaterThan(0);
    expect(pools.swarms.length).toBeGreaterThan(0);
  });
});

describe("siklet", () => {
  test("her ref modelde var, tekrar yok", () => {
    const refs = new Set(pools.models.map((m) => m.ref));
    const gorulen = new Set<string>();

    for (const grup of Object.values(tiers?.tiers ?? {})) {
      for (const ref of grup.models) {
        expect(refs.has(ref)).toBe(true);
        expect(gorulen.has(ref)).toBe(false);
        gorulen.add(ref);
      }
    }
  });

  test("modalite yardimcilari modelde var", () => {
    const refs = new Set(pools.models.map((m) => m.ref));
    const mod = tiers?.modality;
    const hepsi = [
      ...Object.values(mod?.read ?? {}).flatMap((r) => [r.low, r.high]),
      mod?.write,
    ].filter((x): x is string => typeof x === "string");

    expect(hepsi.length).toBeGreaterThan(0);
    for (const ref of hepsi) expect(refs.has(ref)).toBe(true);
  });
});

describe("ajanlar", () => {
  test("benzersiz id, gecerli arac ve model", () => {
    const araclar = new Set(pools.tools.map((t) => t.name));
    const refs = new Set(pools.models.map((m) => m.ref));
    const idler = new Set<string>();

    for (const a of pools.agents) {
      expect(idler.has(a.id)).toBe(false);
      idler.add(a.id);
      expect(a.instructions.trim().length).toBeGreaterThan(0);
      for (const t of a.tools ?? []) expect(araclar.has(t)).toBe(true);
      if (a.model) expect(refs.has(a.model)).toBe(true);
    }
  });
});

describe("is akislari", () => {
  test("adimlar ajanlara bagli, id benzersiz", () => {
    const ajanlar = new Set(pools.agents.map((a) => a.id));

    for (const w of pools.workflows) {
      expect(w.steps.length).toBeGreaterThan(0);
      const adimlar = new Set<string>();
      for (const s of w.steps) {
        expect(adimlar.has(s.id)).toBe(false);
        adimlar.add(s.id);
        if (s.agent) expect(ajanlar.has(s.agent)).toBe(true);
      }
    }
  });
});

describe("suru", () => {
  test("strateji gecerli, ajanlar tanimli", () => {
    const ajanlar = new Set(pools.agents.map((a) => a.id));

    for (const s of pools.swarms) {
      expect(["sequential", "parallel", "consensus"]).toContain(s.strategy);
      expect(s.agents.length).toBeGreaterThan(1);
      for (const a of s.agents) expect(ajanlar.has(a)).toBe(true);
      if (s.judge) expect(ajanlar.has(s.judge)).toBe(true);
    }
  });
});

describe("araclar", () => {
  test("gorev araclari gorev havuzunda", () => {
    const gorevler = new Set(pools.tasks.map((t) => t.name));
    for (const t of pools.tools) {
      if (t.kind === "task") expect(gorevler.has(t.task ?? "")).toBe(true);
    }
  });
});
