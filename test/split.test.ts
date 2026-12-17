import { describe, expect, it } from "bun:test";
import { splitCrossings } from "../apps/web/src/geometri4/core/split";
import type { Page } from "../apps/web/src/geometri4/core/model";

const pg = (): Page => ({
  id: "p", name: "S", x: 0, y: 0, w: 1000, h: 1000, bg: "black", layers: [],
  points: [
    { id: "a1", x: 0, y: 0 }, { id: "a2", x: 100, y: 100 },
    { id: "b1", x: 0, y: 100 }, { id: "b2", x: 100, y: 0 },
  ],
  walls: [
    { id: "w1", a: "a1", b: "a2" },
    { id: "w2", a: "b1", b: "b2" },
  ],
});

describe("splitCrossings (kesişim noktasında bölme)", () => {
  it("X kesişimini 4 parçaya böler, 5. nokta oluşur", () => {
    const out = splitCrossings(pg());
    expect(out.walls.length).toBe(4);
    expect(out.points.length).toBe(5);
    // her parça bir ucu kesişim noktası (50,50) olan duvar
    const mid = out.points.find((p) => Math.abs(p.x - 50) < 0.01 && Math.abs(p.y - 50) < 0.01);
    expect(mid).toBeTruthy();
    expect(out.walls.filter((w) => w.a === mid!.id || w.b === mid!.id).length).toBe(4);
  });

  it("kesişmeyen duvarlara dokunmaz (aynı referans)", () => {
    const p: Page = { ...pg(), walls: [{ id: "w1", a: "a1", b: "a2" }, { id: "w3", a: "b1", b: "b2" }], points: [
      { id: "a1", x: 0, y: 0 }, { id: "a2", x: 100, y: 100 }, { id: "b1", x: 200, y: 0 }, { id: "b2", x: 300, y: 100 },
    ] };
    expect(splitCrossings(p)).toBe(p);
  });

  it("X'e yeni kol eklenince (3 duvar) tüm kesişimler bölünür", () => {
    const p = splitCrossings(pg());
    const mid = p.points.find((q) => Math.abs(q.x - 50) < 0.01 && Math.abs(q.y - 50) < 0.01)!;
    const p3: Page = { ...p, points: [...p.points, { id: "c1", x: 50, y: 50 }, { id: "c2", x: 50, y: 150 }], walls: [...p.walls, { id: "w3", a: "c1", b: "c2" }] };
    const out = splitCrossings(p3);
    expect(out.walls.length).toBe(5); // 4 parça + yeni kol (kesişim noktasından başlıyor)
    void mid;
  });
});
