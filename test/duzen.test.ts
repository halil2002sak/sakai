import { describe, expect, test } from "bun:test";
import {
  IZGARA,
  KENAR,
  KOMPONENTLER,
  VARSAYILAN_BOYUT,
  YAPISMA,
  bosKonum,
  komsuluk,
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
  test("library ships logo, controls and basic widgets", () => {
    expect(KOMPONENTLER).toEqual(["logo", "kontrol", "saat", "not", "sohbet"]);
    for (const kind of KOMPONENTLER) {
      expect(VARSAYILAN_BOYUT[kind].w).toBeGreaterThan(50);
      expect(VARSAYILAN_BOYUT[kind].h).toBeGreaterThan(30);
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
