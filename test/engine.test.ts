// yerel motor testi: yol siniri, calisan motorda runtime kurulumu, ayar sinirlari
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Engine, type EngineDeps } from "../apps/gateway/src/engine";

const kok = mkdtempSync(join(tmpdir(), "sakai-engine-"));
mkdirSync(join(kok, "data", "engine", "llama"), { recursive: true });
mkdirSync(join(kok, "data", "models"), { recursive: true });
writeFileSync(join(kok, "data", "engine", "llama", "llama-server.exe"), "");

const deps: EngineDeps = {
  providers: [],
  models: [],
  havuzYaz: async () => {},
  modelleriKur: () => {},
  kayit: () => {},
};

afterAll(() => {
  rmSync(kok, { recursive: true, force: true });
});

describe("yerel motor", () => {
  test("model yolu data/models disina cikamaz", async () => {
    const e = new Engine(deps, kok);
    const s = await e.modelYukle({ model: "../kacak.gguf" });
    expect(s.server.state).toBe("error");
    expect(s.server.hata ?? "").toContain("data/models");
  });

  test("olmayan model hata doner", async () => {
    const e = new Engine(deps, kok);
    const s = await e.modelYukle({ model: "yok/model.gguf" });
    expect(s.server.state).toBe("error");
    expect(s.server.hata ?? "").toContain("GGUF");
  });

  test("motor calisirken runtime kurulmaz", async () => {
    const e = new Engine(deps, kok);
    e.server = { state: "running", port: 8765 };
    const s = await e.runtimeKur("vulkan");
    expect(s.kurulum?.aktif).toBe(false);
    expect(s.kurulum?.hata ?? "").toContain("Once");
  });

  test("ayarlar guvenli sinirlara kirpilir", async () => {
    const e = new Engine(deps, kok);
    const s = await e.configKaydet({ ctx: 1, gpuLayers: -5, port: 80, autoLoad: false });
    expect(s.config.ctx).toBe(512);
    expect(s.config.gpuLayers).toBe(0);
    expect(s.config.port).toBe(1024);
    expect(s.config.autoLoad).toBe(false);
  });
});
