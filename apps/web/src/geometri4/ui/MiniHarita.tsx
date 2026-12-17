// geometri4/ui/MiniHarita.tsx - minimap (React + SVG): tum dunya (sayfalar + icerik) + gorunum cercevesi
import type { Doc } from "../core/model";
import { activePage, wallEnds } from "../core/model";
import type { Camera } from "../core/view";
import { miniTransform } from "../canvas/minimap";
import { temaRenk } from "./sahne-tipler";

export const MINI_W = 230, MINI_H = 140;

/** Minimap'e okuyan: ekran (tiklama) → dunya koor (mini icinde) */
export function miniTikla(e: { clientX: number; clientY: number; currentTarget: Element }, doc: Doc, cam: Camera, W: number, H: number): { x: number; y: number } {
  const r = e.currentTarget.getBoundingClientRect();
  const mx = ((e.clientX - r.left) / r.width) * MINI_W;
  const my = ((e.clientY - r.top) / r.height) * MINI_H;
  const { sc, ox, oy } = miniTransform(doc, MINI_W, MINI_H, cam, W, H);
  return { x: (mx - ox) / sc, y: (my - oy) / sc };
}

export function MiniHarita(props: { doc: Doc; cam: Camera; W: number; H: number }) {
  const { doc, cam, W, H } = props;
  const T = temaRenk();
  const { sc, ox, oy } = miniTransform(doc, MINI_W, MINI_H, cam, W, H);
  const page = activePage(doc);

  // gorunum cercevesi (ekranin dunyadaki karsiligi)
  const vx = (-cam.ox / cam.zoom) * sc + ox, vy = (-cam.oy / cam.zoom) * sc + oy;
  const vw = (W / cam.zoom) * sc, vh = (H / cam.zoom) * sc;

  return (
    <svg className="geo-mini-svg" width={MINI_W} height={MINI_H} viewBox={`0 0 ${MINI_W} ${MINI_H}`} style={{ display: "block", width: MINI_W, height: MINI_H }}>
      <defs>
        <clipPath id="geo-mini-clip"><rect x={0} y={0} width={MINI_W} height={MINI_H} /></clipPath>
      </defs>
      <rect x={0} y={0} width={MINI_W} height={MINI_H} fill={T.bg} />
      {doc.pages.map((pg) => {
        const act = pg.id === page.id;
        const px = ox + pg.x * sc, py = oy + pg.y * sc;
        return (
          <g key={pg.id}>
            <rect x={px} y={py} width={pg.w * sc} height={pg.h * sc}
              fill={pg.bg === "white" ? "#f4f2ec" : T.pageDark} stroke={act ? T.accent : T.line} strokeWidth={act ? 1.2 : 0.8} />
            {pg.walls.map((w) => {
              const pp = wallEnds(pg, w); if (!pp) return null;
              const d = w.ctrl
                ? `M ${ox + (pg.x + pp.a.x) * sc} ${oy + (pg.y + pp.a.y) * sc} Q ${ox + (pg.x + w.ctrl[0]) * sc} ${oy + (pg.y + w.ctrl[1]) * sc} ${ox + (pg.x + pp.b.x) * sc} ${oy + (pg.y + pp.b.y) * sc}`
                : `M ${ox + (pg.x + pp.a.x) * sc} ${oy + (pg.y + pp.a.y) * sc} L ${ox + (pg.x + pp.b.x) * sc} ${oy + (pg.y + pp.b.y) * sc}`;
              return <path key={w.id} d={d} fill="none" stroke={pg.bg === "white" ? "#333" : T.text} strokeWidth={0.8} />;
            })}
          </g>
        );
      })}
      {/* gorunum cercevesi — mini sinirlarina kirpilir */}
      <g clipPath="url(#geo-mini-clip)">
        <rect x={vx} y={vy} width={vw} height={vh} fill="none" stroke="#ff5da2" strokeWidth={1} />
      </g>
    </svg>
  );
}
