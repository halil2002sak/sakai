// geometri2/snap.ts - mıknatıs: kutu kenar/merkez hizalama (sayfa + grid + diger sekiller) + kilavuz
import type { Pt } from "./model";

export type Box = { x: number; y: number; w: number; h: number };
export type SnapLine = { axis: "x" | "y"; at: number };
export type SnapTarget = { id: string; x: number; y: number; w: number; h: number };

export function snapBox(b: Box, targets: SnapTarget[], tol: number): { dx: number; dy: number; lines: SnapLine[] } {
  const xs: number[] = [], ys: number[] = [];
  for (const t of targets) { xs.push(t.x, t.x + t.w / 2, t.x + t.w); ys.push(t.y, t.y + t.h / 2, t.y + t.h); }
  const own = [b.x, b.x + b.w / 2, b.x + b.w], ownY = [b.y, b.y + b.h / 2, b.y + b.h];
  let dx = 0, bdx = tol + 1, byX = 0;
  for (const o of own) for (const t of xs) { const d = t - o; if (Math.abs(d) < Math.abs(bdx)) { bdx = d; byX = t; dx = d; } }
  let dy = 0, bdy = tol + 1, byY = 0;
  for (const o of ownY) for (const t of ys) { const d = t - o; if (Math.abs(d) < Math.abs(bdy)) { bdy = d; byY = t; dy = d; } }
  const lines: SnapLine[] = [];
  if (Math.abs(bdx) <= tol) lines.push({ axis: "x", at: byX });
  if (Math.abs(bdy) <= tol) lines.push({ axis: "y", at: byY });
  return { dx: Math.abs(bdx) <= tol ? dx : 0, dy: Math.abs(bdy) <= tol ? dy : 0, lines };
}

// nokta snap: kenar/merkez hedeflerine yakin nokta (kalem uclari icin)
export function snapPoint(p: Pt, targets: SnapTarget[], tol: number): { p: Pt; lines: SnapLine[] } {
  const r = snapBox({ x: p[0], y: p[1], w: 0, h: 0 }, targets, tol);
  return { p: [p[0] + r.dx, p[1] + r.dy], lines: r.lines };
}
