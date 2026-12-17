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

// ---- eğri (daire yayı) kesişimi: ctrl korunur ----
import { circleItem, rectItem } from "../apps/web/src/geometri4/core/doc";
import { curveAt } from "../apps/web/src/geometri4/core/model";
import { splitCtrl } from "../apps/web/src/geometri4/core/split";

const mk = (points: { id: string; x: number; y: number }[], walls: { id: string; a: string; b: string; ctrl?: [number, number] }[]): Page => ({
  id: "p", name: "S", x: 0, y: 0, w: 1000, h: 1000, bg: "black", layers: [], points, walls,
});

describe("eğri kesişimi (daire / yay)", () => {
  it("daireyi kesen çizgi: yaylar bölünür ve ctrl korunur (daire bozulmaz)", () => {
    const c = circleItem(0, 0, 100, 2);
    const base = mk(c.points, c.walls);
    // x=30 dikey çizgi: daire düğümlerinden geçmez, yayları ortadan keser (iki kesişim)
    const line = { points: [{ id: "l1", x: 30, y: -150 }, { id: "l2", x: 30, y: 150 }], walls: [{ id: "lw", a: "l1", b: "l2" }] };
    const page: Page = { ...base, points: [...base.points, ...line.points], walls: [...base.walls, ...line.walls] };
    const out = splitCrossings(page);
    expect(out.walls.length).toBeGreaterThan(page.walls.length); // yaylar bölündü
    const curved = out.walls.filter((w) => w.ctrl);
    expect(curved.length).toBe(10); // 2 yay bölündü → 8+2=10 eğri parça (hepsi ctrl'li)
    // dairenin sınırı hâlâ r=100 çemberi: her nokta merkeze 100 uzaklıkta (kesişim noktaları dahil)
    const allOnCircle = out.points.filter((q) => !["l1", "l2"].includes(q.id));
    for (const q of allOnCircle) expect(Math.abs(Math.hypot(q.x, q.y) - 100)).toBeLessThan(0.5);
  });

  it("de Casteljau: bölünen yaylar orijinal daireyi korur (örnek noktalar)", () => {
    const A: [number, number] = [100, 0], B: [number, number] = [70.71, 70.71];
    const ctrl: [number, number] = [100, 41.42]; // 45° yay için yaklaşık kare kontrol
    const s = splitCtrl(A, ctrl, B, 0.5);
    const [qx, qy] = curveAt({ id: "a", x: A[0], y: A[1] }, { id: "b", x: B[0], y: B[1] }, ctrl, 0.5);
    // sol parça: A→Q, ctrl c1 ; Q noktasında curveAt(..., 1) === Q
    const [q1x, q1y] = curveAt({ id: "a", x: A[0], y: A[1] }, { id: "q", x: qx, y: qy }, s.c1, 1);
    expect(Math.abs(q1x - qx)).toBeLessThan(1e-6); expect(Math.abs(q1y - qy)).toBeLessThan(1e-6);
    // ara nokta (t=0.5) orijinal eğri üzerinde
    const [mx, my] = curveAt({ id: "a", x: A[0], y: A[1] }, { id: "q", x: qx, y: qy }, s.c1, 0.5);
    const [ox, oy] = curveAt({ id: "a", x: A[0], y: A[1] }, { id: "b", x: B[0], y: B[1] }, ctrl, 0.25);
    expect(Math.hypot(mx - ox, my - oy)).toBeLessThan(1e-6);
  });

  it("dikdörtgeni kesen çizgi de dört duvarı böler", () => {
    const r = rectItem(0, 0, 100, 100, 2);
    const base = mk(r.points, r.walls);
    const line = { points: [{ id: "l1", x: -50, y: 50 }, { id: "l2", x: 150, y: 50 }], walls: [{ id: "lw", a: "l1", b: "l2" }] };
    const page: Page = { ...base, points: [...base.points, ...line.points], walls: [...base.walls, ...line.walls] };
    const out = splitCrossings(page);
    expect(out.walls.length).toBe(9); // 2 kenar bölündü (2→4) + kalan 2 kenar + çizgi 3 parça = 9
  });
});
