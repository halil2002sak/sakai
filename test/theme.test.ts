import { describe, expect, test } from "bun:test";
import {
  HAZIR_TEMALAR,
  TEMA_RENKLERI,
  renkGecerli,
  temaDuzelt,
  temalariOku,
} from "../apps/web/src/theme";

describe("tema", () => {
  test("hazir temalar butun renkleri tasir", () => {
    for (const tema of HAZIR_TEMALAR) {
      for (const k of TEMA_RENKLERI) {
        expect(renkGecerli(tema.colors[k]!)).toBe(true);
      }
    }
  });

  test("bozuk renk graphite ile tamamlanir", () => {
    const t = temaDuzelt({ bg: "#ffffff", text: "bozuk" }, "t-1", "Deneme", false);
    expect(t.colors.bg).toBe("#ffffff");
    expect(t.colors.text).toBe("#f9f9f9");
    expect(t.dark).toBe(false);
    expect(t.ad).toBe("Deneme");
  });

  test("bos ad Custom olur", () => {
    expect(temaDuzelt({}, "t-2", "   ", true).ad).toBe("Custom");
  });

  test("okuma yalniz t- kimlikli kayitlari alir", () => {
    const liste = temalariOku([
      { id: "graphite", colors: {} },
      { id: "t-a", ad: "A", colors: { bg: "#111111" } },
      null,
      { id: "t-b", ad: "B" },
    ]);
    expect(liste.length).toBe(2);
    expect(liste[0]!.id).toBe("t-a");
    expect(liste[0]!.colors.bg).toBe("#111111");
    expect(liste[1]!.colors.bg).toBe("#000000");
  });

  test("renk dogrulama", () => {
    expect(renkGecerli("#a1b2c3")).toBe(true);
    expect(renkGecerli("#ABCDEF")).toBe(true);
    expect(renkGecerli("#abc")).toBe(false);
    expect(renkGecerli("red")).toBe(false);
  });
});
