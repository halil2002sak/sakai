import { describe, expect, test } from "bun:test";
import { parcaStil } from "../apps/web/src/parca";

describe("parcaStil", () => {
  test("single part rounds all corners", () => {
    expect(parcaStil({}, 12).borderRadius).toBe("12px 12px 12px 12px");
  });

  test("row of four: outer corners rounded, touching corners square", () => {
    expect(parcaStil({ sag: true }, 12).borderRadius).toBe("12px 0px 0px 12px");
    expect(parcaStil({ sol: true, sag: true }, 12).borderRadius).toBe("0px 0px 0px 0px");
    expect(parcaStil({ sol: true }, 12).borderRadius).toBe("0px 12px 12px 0px");
  });

  test("adjacent parts overlap borders", () => {
    expect(parcaStil({ sol: true }).marginLeft).toBe(-1);
    expect(parcaStil({ ust: true }).marginTop).toBe(-1);
    expect(parcaStil({ sag: true }).marginLeft).toBeUndefined();
  });

  test("2x2 group: only outer corners are rounded", () => {
    expect(parcaStil({ sag: true, alt: true }, 8).borderRadius).toBe("8px 0px 0px 0px");
    expect(parcaStil({ sol: true, alt: true }, 8).borderRadius).toBe("0px 8px 0px 0px");
    expect(parcaStil({ sag: true, ust: true }, 8).borderRadius).toBe("0px 0px 0px 8px");
    expect(parcaStil({ sol: true, ust: true }, 8).borderRadius).toBe("0px 0px 8px 0px");
  });
});
