import { describe, expect, test } from "bun:test";
import { MAKS_PANE } from "../apps/web/src/pane-grid";
import {
  DUZEN_MIN,
  DUZEN_TOPLAM,
  duzenGeometri,
  duzenPaneEkle,
  duzenPaneKaldir,
  duzenPaneYerDegistir,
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
  test("geometry maps panes and dividers to absolute percentages", () => {
    const duzen: Duzen = {
      tip: "satir",
      cocuklar: [
        { oran: 24, duzen: { tip: "pane", paneId: "p1" } },
        {
          oran: 24,
          duzen: {
            tip: "sutun",
            cocuklar: [
              { oran: 16, duzen: { tip: "pane", paneId: "p2" } },
              { oran: 32, duzen: { tip: "pane", paneId: "p3" } },
            ],
          },
        },
      ],
    };
    const { dikdortgenler, ayiricilar } = duzenGeometri(duzen);
    expect(dikdortgenler.p1).toEqual({ x: 0, y: 0, w: 50, h: 100 });
    expect(dikdortgenler.p2!.x).toBe(50);
    expect(dikdortgenler.p2!.y).toBe(0);
    expect(dikdortgenler.p2!.w).toBe(50);
    expect(dikdortgenler.p2!.h).toBeCloseTo(100 / 3, 5);
    expect(dikdortgenler.p3!.x).toBe(50);
    expect(dikdortgenler.p3!.y).toBeCloseTo(100 / 3, 5);
    expect(dikdortgenler.p3!.w).toBe(50);
    expect(ayiricilar).toHaveLength(2);
    expect(ayiricilar[0]).toMatchObject({ yol: [], idx: 0, yatay: true, x: 50, w: 100, h: 100 });
    expect(ayiricilar[1]).toMatchObject({ yol: [1], idx: 0, yatay: false, x: 50, w: 50, h: 100 });
    expect(ayiricilar[1]!.y).toBeCloseTo(100 / 3, 5);
  });

  test("swapping panes only swaps their rectangles, keeping pane ids", () => {
    let duzen: Duzen = { tip: "pane", paneId: "p1" };
    duzen = duzenPaneEkle(duzen, "p1", "p2", "sag");
    const once = duzenGeometri(duzen);
    const sonra = duzenGeometri(duzenPaneYerDegistir(duzen, "p1", "p2"));
    expect(sonra.dikdortgenler.p1).toEqual(once.dikdortgenler.p2);
    expect(sonra.dikdortgenler.p2).toEqual(once.dikdortgenler.p1);
  });
});
