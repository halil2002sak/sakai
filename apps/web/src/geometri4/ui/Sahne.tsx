// geometri4/ui/Sahne.tsx - cizim alani (React + SVG: tek uzay, vektor, DOM hit-test yerine input'un bolge testleri)
import type { Doc, Page, Point } from "../core/model";
import { activePage, wallEnds } from "../core/model";
import type { Camera } from "../core/view";
import { toScreen } from "../core/view";
import { gridStep } from "../core/grid";
import { findLoops } from "../core/loops";
import type { Overlay } from "./sahne-tipler";
import { COL, temaRenk } from "./sahne-tipler";

/** Sayfa basligi tab kutusu (ekran koosil): tiklayinca ayarlar paneli acilir */
export function baslikTabKutu(pg: Page, cam: Camera): { x: number; y: number; w: number; h: number } {
  const s = Math.max(0.65, Math.min(2.5, cam.zoom));
  const sp = toScreen(cam, pg.x, pg.y);
  const pad = 12 * s;
  const metin = `${pg.name} ${pg.w}×${pg.h}`;
  const w = Math.min((metin.length * 7.2 + pad * 2) * s, 420 * s);
  return { x: sp.x, y: sp.y - 30 * s, w, h: 30 * s };
}

/** Duvari SVG path parcasina cevir: M a [Q ctrl b | L b] */
function duvarD(a: Point, b: Point, ctrl: [number, number] | null | undefined): string {
  return ctrl
    ? `M ${a.x} ${a.y} Q ${ctrl[0]} ${ctrl[1]} ${b.x} ${b.y}`
    : `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
}

/** Kapali dongu path'i (SVG path d) — dolu/seçili bölgeler */
function loopD(page: Page, loop: string[]): string {
  let d = "";
  let first = true;
  for (const wid of loop) {
    const w = page.walls.find((q) => q.id === wid);
    if (!w) continue;
    const pp = wallEnds(page, w);
    if (!pp) continue;
    if (first) { d += `M ${pp.a.x} ${pp.a.y} `; first = false; }
    d += w.ctrl ? `Q ${w.ctrl[0]} ${w.ctrl[1]} ${pp.b.x} ${pp.b.y} ` : `L ${pp.b.x} ${pp.b.y} `;
  }
  return d ? d + "Z" : "";
}

function sayfaDongu(page: Page, lp: string[]): { d: string; fill: string } | null {
  let d = ""; let first = true; let col: string | null = null;
  for (let i = 0; i < lp.length; i++) {
    const a = lp[i]!, b = lp[(i + 1) % lp.length]!;
    const w = page.walls.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a));
    if (!w || !w.fill) return null;
    col = w.fill;
    const pp = wallEnds(page, w); if (!pp) return null;
    if (first) { d += `M ${pp.a.x} ${pp.a.y} `; first = false; }
    d += w.ctrl ? `Q ${w.ctrl[0]} ${w.ctrl[1]} ${pp.b.x} ${pp.b.y} ` : `L ${pp.b.x} ${pp.b.y} `;
  }
  return d ? { d: d + "Z", fill: col! } : null;
}

import type { ComponentProps, Ref } from "react";

export function Sahne(props: {
  W: number; H: number;
  doc: Doc; cam: Camera;
  ov: Overlay;
  ref?: Ref<SVGSVGElement>;
} & Omit<ComponentProps<"svg">, "children" | "width" | "height" | "viewBox">) {
  const { W, H, doc, cam, ov, ref, ...svgProps } = props;
  const T = temaRenk();
  const page = activePage(doc);
  const z = cam.zoom;
  const ps = toScreen(cam, page.x, page.y);

  // noktali kagit: ekran pattern (dunya degil), sayfa-ici pattern (dunya)
  const disStep = gridStep(doc.grid.cell, z, 18) * z; // ekran px
  const icStep = gridStep(doc.grid.cell, z, 18); // dunya birimi
  const lw = (px: number) => px / z;

  const sayfalar = doc.pages.map((pg) => {
    const s = toScreen(cam, pg.x, pg.y), e = toScreen(cam, pg.x + pg.w, pg.y + pg.h);
    const act = pg.id === page.id;
    return { pg, s, e, act, w: e.x - s.x, h: e.y - s.y };
  });

  // sayfa araci basligi: tab genisligi (ekran px, olcek s ile)
  const sTab = Math.max(0.65, Math.min(2.5, z));
  const tabH = 30 * sTab;
  const tabPad = 12 * sTab;
  const pheadMetin = (pg: Page) => `${pg.name} ${pg.w}×${pg.h}`;
  const tabWOf = (pg: Page) => Math.min((pheadMetin(pg).length * 7.2 + tabPad * 2) * sTab, 420 * sTab);

  const dolgular = findLoops(page).map((lp) => sayfaDongu(page, lp)).filter(Boolean) as { d: string; fill: string }[];
  const seciliDonguler = ov.selectedLoops?.length
    ? ov.selectedLoops.map((lp) => loopD(page, lp)).filter(Boolean)
    : [];

  // secili duvarlar
  const secili = ov.selected ?? new Set<string>();
  const seciliSet = secili.size ? page.walls.filter((w) => secili.has(w.id) && wallEnds(page, w)) : [];

  const tutamaclar: { id: string; x: number; y: number }[] = [];
  {
    const seen = new Set<string>();
    for (const w of seciliSet) {
      const pp = wallEnds(page, w)!;
      for (const p of [pp.a, pp.b]) { if (seen.has(p.id)) continue; seen.add(p.id); tutamaclar.push({ id: p.id, x: p.x, y: p.y }); }
    }
  }

  return (
    <svg ref={ref} className="geo-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} {...svgProps}>
      <defs>
        {doc.grid.on && (
          <pattern id="geo-dis-nokta" width={disStep} height={disStep} patternUnits="userSpaceOnUse" x={((cam.ox % disStep) + disStep) % disStep} y={((cam.oy % disStep) + disStep) % disStep}>
            <rect x={-1.1} y={-1.1} width={2.2} height={2.2} fill={T.text} opacity={0.2} />
          </pattern>
        )}
        {doc.grid.on && (
          <pattern id="geo-ic-nokta" width={icStep} height={icStep} patternUnits="userSpaceOnUse">
            <rect x={-1.4} y={-1.4} width={2.8} height={2.8} fill={page.bg === "white" ? "#000" : T.text} opacity={page.bg === "white" ? 0.28 : 0.22} />
          </pattern>
        )}
      </defs>

      {/* zemin */}
      <rect x={0} y={0} width={W} height={H} fill={T.bg} />
      {doc.grid.on && <rect x={0} y={0} width={W} height={H} fill="url(#geo-dis-nokta)" />}

      {/* SAYFALAR */}
      {sayfalar.map(({ pg, s, e, act, w, h }) => {
        const tabW = act && ov.pageTool ? tabWOf(pg) : 0;
        return (
          <g key={pg.id}>
            <rect x={s.x} y={s.y} width={w} height={h}
              fill={pg.bg === "white" ? T.pageLight : T.pageDark} opacity={act ? 1 : 0.55}
              stroke={act ? "#5b6a86" : "#2a2e37"} strokeWidth={act ? 1.5 : 1} />
            {/* baslik tab'i: sayfa ust kenari tab genisligince kesilir → ust cizgi tab'dan sonra devam eder */}
            {tabW > 0 && (
              <g>
                <rect x={s.x} y={s.y} width={tabW} height={2} fill={pg.bg === "white" ? T.pageLight : T.pageDark} />
                <path d={`M ${s.x} ${s.y} L ${s.x} ${s.y - tabH + 8 * sTab} Q ${s.x} ${s.y - tabH} ${s.x + 8 * sTab} ${s.y - tabH} L ${s.x + tabW - 8 * sTab} ${s.y - tabH} Q ${s.x + tabW} ${s.y - tabH} ${s.x + tabW} ${s.y - tabH + 8 * sTab} L ${s.x + tabW} ${s.y}`}
                  fill={pg.bg === "white" ? T.pageLight : T.pageDark} stroke="#5b6a86" strokeWidth={1.5} />
                <text x={s.x + tabPad} y={s.y - tabH / 2 + 0.5 * sTab} fontSize={12 * sTab} fontWeight={600}
                  fill={T.text} dominantBaseline="middle">{pheadMetin(pg)}</text>
              </g>
            )}
          </g>
        );
      })}

      {/* AKTIF SAYFA ICERIGI (sayfa-yerel) */}
      <g transform={`translate(${ps.x} ${ps.y}) scale(${z})`}>
        {doc.grid.on && <rect x={0} y={0} width={page.w} height={page.h} fill="url(#geo-ic-nokta)" />}

        {/* dolu kapali donguler */}
        {dolgular.map((f, i) => <path key={`f${i}`} d={f.d} fill={f.fill} fillRule="evenodd" opacity={0.5} />)}
        {/* secili bolge vurgusu */}
        {seciliDonguler.map((d, i) => (
          <g key={`sl${i}`}>
            <path d={d} fill={COL.sel} fillRule="evenodd" opacity={0.16} />
            <path d={d} fill="none" stroke={COL.sel} strokeWidth={1.6 / z} opacity={0.9} />
          </g>
        ))}

        {/* duvarlar (dolgulu olanlar cerceve cizmez) */}
        {page.walls.map((w) => {
          const pp = wallEnds(page, w); if (!pp || w.fill) return null;
          const sel = secili.has(w.id), hov = ov.hoverWall === w.id;
          return (
            <path key={w.id} d={duvarD(pp.a, pp.b, w.ctrl)} fill="none"
              stroke={sel ? T.accent : hov ? T.warn : T.text}
              strokeWidth={w.sw && w.sw > 0 ? w.sw : doc.sw} strokeLinecap="round" />
          );
        })}

        {/* secili duvarin tutma cizgisi (ince, paralel ustte) */}
        {seciliSet.map((w) => {
          const pp = wallEnds(page, w)!;
          const off = 4.5 / z;
          const a = { x: pp.a.x, y: pp.a.y - off }, b = { x: pp.b.x, y: pp.b.y - off };
          const d = w.ctrl ? `M ${a.x} ${a.y} Q ${w.ctrl[0]} ${w.ctrl[1] - off} ${b.x} ${b.y}` : `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
          return (
            <g key={`t${w.id}`} opacity={0.55}>
              <path d={d} fill="none" stroke={COL.sel} strokeWidth={1.2 / z} strokeLinecap="round" />
              {[a, b].map((q, i) => <circle key={i} cx={q.x} cy={q.y} r={2.2 / z} fill={COL.sel} opacity={0.9} />)}
            </g>
          );
        })}

        {/* secili duvarin uc tutamaclar (halka) */}
        {tutamaclar.map((p) => (
          <g key={`h${p.id}`}>
            <circle cx={p.x} cy={p.y} r={lw(5.5)} fill="#0e1116" stroke={COL.sel} strokeWidth={lw(1.8)} />
            <circle cx={p.x} cy={p.y} r={lw(2.2)} fill="#ffffff" />
          </g>
        ))}

        {/* duvar orta tutamagi (kare) */}
        {seciliSet.map((w) => {
          const pp = wallEnds(page, w)!;
          const m: [number, number] = w.ctrl ? [w.ctrl[0], w.ctrl[1]] : [(pp.a.x + pp.b.x) / 2, (pp.a.y + pp.b.y) / 2];
          return (
            <g key={`m${w.id}`}>
              {w.ctrl && <path d={`M ${pp.a.x} ${pp.a.y} L ${w.ctrl[0]} ${w.ctrl[1]} L ${pp.b.x} ${pp.b.y}`} fill="none" stroke={COL.sel} strokeWidth={lw(1)} opacity={0.45} />}
              <rect x={m[0] - lw(4)} y={m[1] - lw(4)} width={lw(8)} height={lw(8)}
                fill={w.ctrl ? COL.sel : "#0e1116"} stroke="#ffffff" strokeWidth={lw(1.4)} />
            </g>
          );
        })}

        {/* snap halkasi: ince, hafif + merkez noktasi (yapisirken hedef) */}
        {ov.snapPoint && (
          <g opacity={0.8}>
            <circle cx={ov.snapPoint.x} cy={ov.snapPoint.y} r={lw(7)} fill="none" stroke={COL.snap} strokeWidth={lw(1.1)} />
            <circle cx={ov.snapPoint.x} cy={ov.snapPoint.y} r={lw(1.8)} fill={COL.snap} />
          </g>
        )}

        {/* onizlemeler */}
        {ov.draftShape && (() => {
          const d = ov.draftShape;
          const x = Math.min(d.x0, d.x1), y = Math.min(d.y0, d.y1), w = Math.abs(d.x1 - d.x0), h = Math.abs(d.y1 - d.y0);
          const dash = `${6 / z} ${4 / z}`;
          if (d.kind === "circle") {
            const rx = w / 2, ry = h / 2, rr = Math.min(rx, ry), cx = x + rx, cy = y + ry;
            return (
              <g>
                <circle cx={cx} cy={cy} r={rr} fill="rgba(255,93,162,0.07)" stroke={COL.snap} strokeWidth={lw(1.5)} strokeDasharray={dash} />
                <rect x={x} y={y} width={w} height={h} fill="none" stroke={COL.snap} strokeWidth={lw(1.2)} strokeDasharray={`${3 / z} ${3 / z}`} opacity={0.5} />
              </g>
            );
          }
          return <rect x={x} y={y} width={w} height={h} fill="rgba(255,93,162,0.07)" stroke={COL.snap} strokeWidth={lw(1.5)} strokeDasharray={dash} />;
        })()}
        {ov.wallStart && (
          <g opacity={0.7}>
            <path d={`M ${ov.wallStart.x} ${ov.wallStart.y} L ${ov.cursor?.x ?? ov.wallStart.x} ${ov.cursor?.y ?? ov.wallStart.y}`}
              fill="none" stroke={COL.snap} strokeWidth={lw(1.2)} strokeDasharray={`${5 / z} ${4 / z}`} />
            <circle cx={ov.wallStart.x} cy={ov.wallStart.y} r={lw(4)} fill={COL.snap} />
          </g>
        )}
        {ov.draftLine && (
          <path d={`M ${ov.draftLine.x0} ${ov.draftLine.y0} L ${ov.draftLine.x1} ${ov.draftLine.y1}`}
            fill="none" stroke={COL.snap} strokeWidth={lw(1.5)} strokeDasharray={`${6 / z} ${4 / z}`} />
        )}
        {ov.rubber && (() => {
          const r = ov.rubber;
          const x = Math.min(r.x0, r.x1), y = Math.min(r.y0, r.y1), ww = Math.abs(r.x1 - r.x0), hh = Math.abs(r.y1 - r.y0);
          return <rect x={x} y={y} width={ww} height={hh} fill="rgba(127,180,255,0.08)" stroke={COL.sel} strokeWidth={lw(1.2)} strokeDasharray={`${5 / z} ${4 / z}`} />;
        })()}
      </g>

      {/* yeni sayfa surukleme (dunya → ekran) */}
      {ov.pageDraft && (() => {
        const { x0, y0, x1, y1 } = ov.pageDraft;
        const a = toScreen(cam, Math.min(x0, x1), Math.min(y0, y1));
        const b = toScreen(cam, Math.max(x0, x1), Math.max(y0, y1));
        return (
          <g>
            <rect x={a.x} y={a.y} width={b.x - a.x} height={b.y - a.y} fill="none" stroke={COL.sel} strokeWidth={1.6} strokeDasharray="8 5" />
            <text x={a.x + 4} y={a.y - 6} fontSize={11} fill={COL.sel}>{`${Math.round(Math.abs(x1 - x0))}×${Math.round(Math.abs(y1 - y0))}`}</text>
          </g>
        );
      })()}
    </svg>
  );
}
