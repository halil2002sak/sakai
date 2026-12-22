import { describe, expect, test } from "bun:test";
import { MAKS_PANE } from "../apps/web/src/pane-grid";
import {
  DUZEN_MIN,
  DUZEN_TOPLAM,
  duzenPaneEkle,
  duzenPaneKaldir,
  duzenPanelleri,
  type Duzen,
} from "../apps/web/src/workbench-duzen";

function oranlarGecerli(d: Duzen): boolean {
  if (d.tip === "pane") return true;
  const toplam = d.cocuklar.reduce((a, c) => a + c.oran, 0);
  if (toplam !== DUZEN_TOPLAM) return false;
  if (d.cocuklar.some((c) => c.oran < DUZEN_MIN)) return false;
  return d.cocuklar.every((c) => oranlarGecerli(c.duzen));
}

describe("workbench pane layout", () => {
  test("pane limit is 12 and adding/splitting keeps 48-unit ratios valid", () => {
    expect(MAKS_PANE).toBe(12);
    let duzen: Duzen = { tip: "pane", paneId: "p1" };
    for (let i = 2; i <= MAKS_PANE; i++) {
      const yon = i % 2 === 0 ? "sag" : "alt";
      duzen = duzenPaneEkle(duzen, `p${i - 1}`, `p${i}`, yon);
      expect(duzenPanelleri(duzen)).toHaveLength(i);
      expect(oranlarGecerli(duzen)).toBe(true);
    }
    expect(new Set(duzenPanelleri(duzen)).size).toBe(MAKS_PANE);
  });

  test("removing panes collapses the tree and preserves ratios", () => {
    let duzen: Duzen = { tip: "pane", paneId: "p1" };
    for (let i = 2; i <= MAKS_PANE; i++) {
      duzen = duzenPaneEkle(duzen, `p${i - 1}`, `p${i}`, i % 2 === 0 ? "sag" : "alt");
    }
    for (let i = MAKS_PANE; i >= 2; i--) {
      const kalan = duzenPaneKaldir(duzen, `p${i}`);
      expect(kalan).not.toBeNull();
      duzen = kalan!;
      expect(duzenPanelleri(duzen)).toHaveLength(i - 1);
      expect(oranlarGecerli(duzen)).toBe(true);
    }
    expect(duzenPaneKaldir(duzen, "p1")).toBeNull();
  });
});
