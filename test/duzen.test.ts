import { describe, expect, test } from "bun:test";
import {
  IZGARA,
  KENAR,
  KOMPONENTLER,
  MIN_BOYUT,
  VARSAYILAN_BOYUT,
  YAPISMA,
  YERLESIM_PARCA,
  bosKonum,
  boyutla,
  komsuluk,
  oranSec,
  snapKonum,
  varsayilanDuzen,
  type DuzenParca,
} from "../apps/web/src/duzen";
import { parcaKose } from "../apps/web/src/parca";

const alan = { w: 1600, h: 900 };
const boyutlar = VARSAYILAN_BOYUT;

function hepsi(parcalar: DuzenParca[]) {
  return parcalar.map((p) => ({ ...p, ...boyutlar[p.kind] }));
}

describe("duzen varsayilan", () => {
  test("logo and controls start flush against each other", () => {
    const def = varsayilanDuzen();
    expect(def.map((p) => p.kind)).toEqual(["logo", "kontrol"]);
    const all = hepsi(def);
    const logo = all.find((p) => p.kind === "logo")!;
    const kontrol = all.find((p) => p.kind === "kontrol")!;
    expect(kontrol.x).toBe(logo.x + logo.w - 1);
    expect(kontrol.y).toBe(logo.y);
  });
});

describe("temel bilesenler", () => {
  test("library ships empty layout primitives plus window and content parts", () => {
    expect(YERLESIM_PARCA).toEqual(["alan", "satir", "sutun", "bosluk"]);
    expect(KOMPONENTLER).toEqual(["alan", "satir", "sutun", "bosluk", "logo", "kontrol", "saat", "not", "sohbet"]);
    for (const kind of KOMPONENTLER) {
      expect(VARSAYILAN_BOYUT[kind].w).toBeGreaterThan(30);
      expect(VARSAYILAN_BOYUT[kind].h).toBeGreaterThan(30);
      expect(MIN_BOYUT[kind].w).toBeLessThanOrEqual(VARSAYILAN_BOYUT[kind].w);
      expect(MIN_BOYUT[kind].h).toBeLessThanOrEqual(VARSAYILAN_BOYUT[kind].h);
    }
  });

  test("bosKonum finds a non-overlapping spot inside the canvas", () => {
    const ilk = bosKonum("saat", varsayilanDuzen(), VARSAYILAN_BOYUT, alan);
    const ikinci = bosKonum("not", [...varsayilanDuzen(), { kind: "saat", ...ilk }], VARSAYILAN_BOYUT, alan);
    const cakisma =
      ilk.x < ikinci.x + VARSAYILAN_BOYUT.not.w &&
      ilk.x + VARSAYILAN_BOYUT.saat.w > ikinci.x &&
      ilk.y < ikinci.y + VARSAYILAN_BOYUT.not.h &&
      ilk.y + VARSAYILAN_BOYUT.saat.h > ikinci.y;
    expect(cakisma).toBe(false);
    expect(ikinci.x).toBeGreaterThanOrEqual(KENAR);
    expect(ikinci.y).toBeGreaterThanOrEqual(KENAR);
  });
});

describe("komsuluk", () => {
  test("adjacent parts share their touching edge and round outer corners", () => {
    const all = hepsi(varsayilanDuzen());
    const logo = all.find((p) => p.kind === "logo")!;
    const kontrol = all.find((p) => p.kind === "kontrol")!;
    const lk = komsuluk(logo, all);
    const kk = komsuluk(kontrol, all);
    expect(lk).toEqual({ sag: true });
    expect(kk).toEqual({ sol: true });
    expect(parcaKose(lk)).toBe("10px 0px 0px 10px");
    expect(parcaKose(kk)).toBe("0px 10px 10px 0px");
  });

  test("parts with a gap are not neighbours", () => {
    const all = [
      { kind: "logo" as const, x: 16, y: 16, ...boyutlar.logo },
      { kind: "kontrol" as const, x: 200, y: 16, ...boyutlar.kontrol },
    ];
    expect(komsuluk(all[0]!, all)).toEqual({});
    expect(parcaKose(komsuluk(all[0]!, all))).toBe("10px 10px 10px 10px");
  });

  test("stacked parts touch vertically", () => {
    const all = [
      { kind: "logo" as const, x: 16, y: 16, ...boyutlar.logo },
      { kind: "kontrol" as const, x: 16, y: 16 + 36 - 1, ...boyutlar.kontrol },
    ];
    expect(komsuluk(all[0]!, all)).toEqual({ alt: true });
    expect(komsuluk(all[1]!, all)).toEqual({ ust: true });
    expect(parcaKose(komsuluk(all[0]!, all))).toBe("10px 10px 0px 0px");
  });
});

describe("oranSec", () => {
  test("picks the nearest standard ratio", () => {
    expect(oranSec(200, 100).ad).toBe("2:1");
    expect(oranSec(100, 100).ad).toBe("1:1");
    expect(oranSec(400, 300).ad).toBe("4:3");
    expect(oranSec(160, 90).ad).toBe("16:9");
    expect(oranSec(120, 180).ad).toBe("2:3");
  });

  test("default layout and widget sizes follow standard ratios", () => {
    for (const kind of ["alan", "satir", "sutun", "bosluk", "saat", "not", "sohbet"] as const) {
      const b = VARSAYILAN_BOYUT[kind];
      const r = oranSec(b.w, b.h);
      expect(Math.abs(b.w / b.h - r.deger)).toBeLessThan(0.01);
    }
  });
});

describe("boyutla", () => {
  const alanParca = { kind: "alan" as const, x: 100, y: 100, w: 240, h: 160 };

  test("corner resize keeps a standard ratio and anchors the opposite corner", () => {
    const n = boyutla(alanParca, "se", 76, 52, "alan", [], alan);
    expect(n.x).toBe(100);
    expect(n.y).toBe(100);
    expect(n.oran).toBe("3:2");
    expect(Math.abs(n.w / n.h - 1.5)).toBeLessThan(0.02);
    expect(n.w).toBeGreaterThan(240);
  });

  test("top-left corner keeps right/bottom fixed and keeps the ratio", () => {
    const n = boyutla(alanParca, "nw", -20, -13, "alan", [], alan);
    expect(n.x + n.w).toBe(alanParca.x + alanParca.w);
    expect(n.y + n.h).toBe(alanParca.y + alanParca.h);
    expect(n.oran).toBe("3:2");
    expect(Math.abs(n.w / n.h - 1.5)).toBeLessThan(0.02);
  });

  test("edge resize keeps the ratio", () => {
    const n = boyutla(alanParca, "e", 40, 0, "alan", [], alan);
    expect(n.oran).toBe("3:2");
    expect(n.x).toBe(100);
    expect(Math.abs(n.w / n.h - 1.5)).toBeLessThan(0.02);
  });

  test("snaps flush to another part while keeping the ratio", () => {
    const other = { kind: "saat" as const, x: 500, y: 100, w: 224, h: 112 };
    const n = boyutla(alanParca, "e", 501 - 340, 0, "alan", [other], alan);
    expect(n.x + n.w).toBe(other.x + 1);
    expect(Math.abs(n.w / n.h - 1.5)).toBeLessThan(0.02);
  });

  test("clock resize snaps width to the 8px grid and keeps its 2:1 ratio", () => {
    const saat = { kind: "saat" as const, x: 100, y: 100, w: 224, h: 112 };
    const n = boyutla(saat, "se", 20, 10, "saat", [], alan);
    expect(n.x).toBe(100);
    expect(n.y).toBe(100);
    expect(n.w % IZGARA).toBe(0);
    expect(n.w).toBe(248);
    expect(n.h).toBe(n.w / 2);
    expect(n.oran).toBe("2:1");
  });

  test("never shrinks below the minimum and stays inside the canvas", () => {
    const n = boyutla(alanParca, "se", -1000, -1000, "alan", [], alan);
    expect(n.w).toBeGreaterThanOrEqual(MIN_BOYUT.alan.w);
    expect(n.h).toBeGreaterThanOrEqual(MIN_BOYUT.alan.h);
    expect(n.x + n.w).toBeLessThanOrEqual(alan.w - KENAR);
    expect(n.y + n.h).toBeLessThanOrEqual(alan.h - KENAR);
  });
});

describe("snapKonum", () => {
  test("snaps to the grid when nothing is near", () => {
    const other = [{ kind: "logo" as const, x: 600, y: 500, ...boyutlar.logo }];
    const n = snapKonum({ x: 200, y: 120 }, boyutlar.kontrol, "kontrol", other, alan);
    expect(n.x % IZGARA).toBe(0);
    expect(n.y % IZGARA).toBe(0);
    expect(n).toEqual({ x: 200, y: 120 });
  });

  test("snaps flush against another part within threshold", () => {
    const logo = { kind: "logo" as const, x: 300, y: 200, ...boyutlar.logo };
    const ham = { x: logo.x + logo.w - 1 + YAPISMA - 1, y: logo.y + 2 };
    const n = snapKonum(ham, boyutlar.kontrol, "kontrol", [logo], alan);
    expect(n.x).toBe(logo.x + logo.w - 1);
    // y snaps to the neighbour's top when close enough (align)
    expect(n.y).toBe(logo.y);
  });

  test("snaps to canvas margin and clamps inside", () => {
    const n1 = snapKonum({ x: 3, y: 4 }, boyutlar.logo, "logo", [], alan);
    expect(n1).toEqual({ x: KENAR, y: KENAR });
    const n2 = snapKonum({ x: 5000, y: 5000 }, boyutlar.logo, "logo", [], alan);
    expect(n2).toEqual({ x: alan.w - boyutlar.logo.w - KENAR, y: alan.h - boyutlar.logo.h - KENAR });
  });
});
