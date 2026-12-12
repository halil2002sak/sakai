import { describe, expect, test } from "bun:test";
import type { ProviderDef } from "@sakai/protocol";
import {
  amaclariDogrula,
  chatSinirla,
  gorevModeli,
  refAyir,
  sohbetAdaylari,
  varsayilanAmaclar,
} from "../packages/pools/src/purposes";

const saglayicilar = [{ id: "nvidia" }, { id: "go" }] as ProviderDef[];

describe("amac havuzu", () => {
  test("chat bos ise kisit yok", () => {
    const cfg = varsayilanAmaclar();
    expect(sohbetAdaylari(cfg, ["go/a", "go/b"])).toEqual([]);
  });

  test("chat yalniz atanmis ve mevcut modelleri dondurur", () => {
    const cfg = varsayilanAmaclar();
    cfg.purposes.chat = { label: "chat", models: ["go/a", "go/b", "yok/c"] };
    expect(sohbetAdaylari(cfg, ["go/a", "go/b", "go/c"])).toEqual(["go/a", "go/b"]);
  });

  test("gorev modeli provider ve modeli ayirir", () => {
    const cfg = varsayilanAmaclar();
    cfg.purposes.embed = { label: "e", models: ["nvidia/nvidia/nemotron-3.5-embed-8b"] };
    expect(gorevModeli(cfg, "embed", saglayicilar)).toEqual({
      providerId: "nvidia",
      model: "nvidia/nemotron-3.5-embed-8b",
    });
  });

  test("bilinmeyen saglayici null doner", () => {
    const cfg = varsayilanAmaclar();
    cfg.purposes.embed = { label: "e", models: ["yok/model"] };
    expect(gorevModeli(cfg, "embed", saglayicilar)).toBeNull();
  });

  test("ref ayirma egik cizgili modeli korur", () => {
    expect(refAyir("nvidia/fastino/gliner2-pii")).toEqual({
      provider: "nvidia",
      model: "fastino/gliner2-pii",
    });
    expect(refAyir("bozuk")).toBeNull();
  });

  test("dogrulama bozuk refi reddeder", () => {
    const r = amaclariDogrula({ purposes: { chat: { models: ["bozuk"] } } });
    expect(r.ok).toBe(false);
  });

  test("dogrulama bilinmeyen amaci reddeder", () => {
    const r = amaclariDogrula({ purposes: { uydurma: { models: [] } } });
    expect(r.ok).toBe(false);
  });

  test("gorev amaci tek model tutar, tekrari atar", () => {
    const r = amaclariDogrula({
      purposes: { embed: { models: ["go/a", "go/a", "go/b"] } },
    });
    if (!r.ok) throw new Error(r.message);
    expect(r.cfg.purposes.embed!.models).toEqual(["go/a"]);
  });

  test("chat sinirlama: enabled ile kesistirir", () => {
    const cfg = varsayilanAmaclar();
    cfg.purposes.chat = { label: "chat", models: ["go/a", "go/b", "go/c"] };
    expect(chatSinirla(cfg, ["go/a", "go/b", "go/c"], ["go/a", "go/c", "go/x"])).toEqual([
      "go/a",
      "go/c",
    ]);
    expect(chatSinirla(cfg, ["go/a"], undefined)).toEqual(["go/a"]);
    expect(chatSinirla(cfg, ["go/a"], ["go/x"])).toEqual([]);
  });

  test("chat sinirlama: amac bos ise null", () => {
    const cfg = varsayilanAmaclar();
    expect(chatSinirla(cfg, ["go/a"], ["go/a"])).toBeNull();
  });

  test("dogrulama eksik amaclari varsayilanla doldurur", () => {
    const r = amaclariDogrula({ purposes: { chat: { models: [] } } });
    if (!r.ok) throw new Error(r.message);
    expect(r.cfg.purposes.chat!.models).toEqual([]);
    expect(r.cfg.purposes.embed!.models).toEqual([]);
    expect(Object.keys(r.cfg.purposes).length).toBe(7);
  });

  test("kismi govde diger amaclari korur", () => {
    const taban = varsayilanAmaclar();
    taban.purposes.rerank = { label: "r", models: ["nvidia/nvidia/x"] };
    const r = amaclariDogrula({ purposes: { chat: { models: ["go/a"] } } }, taban);
    if (!r.ok) throw new Error(r.message);
    expect(r.cfg.purposes.chat!.models).toEqual(["go/a"]);
    expect(r.cfg.purposes.rerank!.models).toEqual(["nvidia/nvidia/x"]);
  });
});
