// duzen.ts - workbench yerlesimi: satir (yan yana) ve sutun (alt alta) agaci.
export const DUZEN_TOPLAM = 48;
export const DUZEN_MIN = 4;

export type DuzenParca = { oran: number; duzen: Duzen };
export type Duzen =
  | { tip: "pane"; paneId: string }
  | { tip: "satir" | "sutun"; cocuklar: DuzenParca[] };

export function duzenPanelleri(d: Duzen): string[] {
  if (d.tip === "pane") return [d.paneId];
  return d.cocuklar.flatMap((c) => duzenPanelleri(c.duzen));
}

export function duzenDogrula(ham: unknown, gecerliIdler: Set<string>): Duzen | null {
  const gorulen = new Set<string>();
  const oku = (x: unknown): Duzen | null => {
    if (!x || typeof x !== "object") return null;
    const r = x as Record<string, unknown>;
    if (r.tip === "pane") {
      if (typeof r.paneId !== "string" || !gecerliIdler.has(r.paneId) || gorulen.has(r.paneId)) return null;
      gorulen.add(r.paneId);
      return { tip: "pane", paneId: r.paneId };
    }
    if (r.tip !== "satir" && r.tip !== "sutun") return null;
    if (!Array.isArray(r.cocuklar) || r.cocuklar.length < 2) return null;
    const cocuklar: DuzenParca[] = [];
    for (const c of r.cocuklar) {
      if (!c || typeof c !== "object") return null;
      const cr = c as Record<string, unknown>;
      if (typeof cr.oran !== "number" || !Number.isFinite(cr.oran) || cr.oran <= 0) return null;
      const duzen = oku(cr.duzen);
      if (!duzen) return null;
      cocuklar.push({ oran: cr.oran, duzen });
    }
    return { tip: r.tip, cocuklar: oranlariNormallestir(cocuklar) };
  };
  const sonuc = oku(ham);
  if (!sonuc) return null;
  if (gorulen.size !== gecerliIdler.size) return null;
  return sonuc;
}

function oranlariNormallestir(cocuklar: DuzenParca[]): DuzenParca[] {
  const toplam = cocuklar.reduce((a, c) => a + c.oran, 0) || 1;
  let kalan = DUZEN_TOPLAM;
  const oranlar = cocuklar.map((c, i) => {
    if (i === cocuklar.length - 1) return Math.max(1, kalan);
    const v = Math.max(1, Math.round((c.oran / toplam) * DUZEN_TOPLAM));
    kalan -= v;
    return v;
  });
  return cocuklar.map((c, i) => ({ ...c, oran: oranlar[i]! }));
}

export function duzenDugumAl(d: Duzen, yol: number[]): Duzen | null {
  let cur: Duzen = d;
  for (const idx of yol) {
    if (cur.tip === "pane") return null;
    const c = cur.cocuklar[idx];
    if (!c) return null;
    cur = c.duzen;
  }
  return cur;
}

export function duzenOranAyarla(d: Duzen, yol: number[], idx: number, a: number, b: number): Duzen {
  if (yol.length === 0) {
    if (d.tip === "pane") return d;
    return {
      ...d,
      cocuklar: d.cocuklar.map((c, i) => (i === idx ? { ...c, oran: a } : i === idx + 1 ? { ...c, oran: b } : c)),
    };
  }
  if (d.tip === "pane") return d;
  const [ilk, ...kalan] = yol;
  return {
    ...d,
    cocuklar: d.cocuklar.map((c, i) => (i === ilk ? { ...c, duzen: duzenOranAyarla(c.duzen, kalan, idx, a, b) } : c)),
  };
}

export function duzenPaneEkle(duzen: Duzen, hedefId: string, yeniId: string, yon: "sag" | "alt"): Duzen {
  const tip = yon === "sag" ? "satir" : "sutun";
  const yeniParca: Duzen = { tip: "pane", paneId: yeniId };
  const ekle = (d: Duzen): Duzen => {
    if (d.tip === "pane") {
      if (d.paneId !== hedefId) return d;
      return {
        tip,
        cocuklar: [
          { oran: 24, duzen: d },
          { oran: 24, duzen: yeniParca },
        ],
      };
    }
    if (d.tip === tip) {
      const idx = d.cocuklar.findIndex((c) => c.duzen.tip === "pane" && c.duzen.paneId === hedefId);
      if (idx >= 0) {
        const c = d.cocuklar[idx]!;
        if (c.oran >= DUZEN_MIN * 2) {
          const yarim = Math.floor(c.oran / 2);
          const yeniCocuklar = [...d.cocuklar];
          yeniCocuklar.splice(idx, 1, { oran: yarim, duzen: c.duzen }, { oran: c.oran - yarim, duzen: yeniParca });
          return { ...d, cocuklar: yeniCocuklar };
        }
      }
    }
    let bulundu = false;
    const cocuklar = d.cocuklar.map((c) => {
      if (bulundu) return c;
      if (!duzenPanelleri(c.duzen).includes(hedefId)) return c;
      bulundu = true;
      return { ...c, duzen: ekle(c.duzen) };
    });
    return { ...d, cocuklar };
  };
  return ekle(duzen);
}

export function duzenPaneKaldir(d: Duzen, paneId: string): Duzen | null {
  if (d.tip === "pane") return d.paneId === paneId ? null : d;
  const cocuklar: DuzenParca[] = [];
  for (const c of d.cocuklar) {
    const kalan = duzenPaneKaldir(c.duzen, paneId);
    if (kalan) cocuklar.push({ ...c, duzen: kalan });
  }
  if (!cocuklar.length) return null;
  if (cocuklar.length === 1) return cocuklar[0]!.duzen;
  return { tip: d.tip, cocuklar: oranlariNormallestir(cocuklar) };
}

export function duzenPaneYerDegistir(d: Duzen, a: string, b: string): Duzen {
  if (d.tip === "pane") {
    if (d.paneId === a) return { ...d, paneId: b };
    if (d.paneId === b) return { ...d, paneId: a };
    return d;
  }
  return { ...d, cocuklar: d.cocuklar.map((c) => ({ ...c, duzen: duzenPaneYerDegistir(c.duzen, a, b) })) };
}

/** Eski 4x4/48x48 slot yerlesimini satir/sutun agacina cevirir (guillotine bolme). */
export function slotlardanDuzen(
  paneler: { id: string; slot?: { x: number; y: number; w: number; h: number } }[],
  boyut = 48,
): Duzen | null {
  if (!paneler.length) return null;
  const parcalar = paneler.filter((p) => p.slot).map((p) => ({ id: p.id, r: p.slot! }));
  if (parcalar.length !== paneler.length) {
    const esit = Math.max(1, Math.floor(DUZEN_TOPLAM / paneler.length));
    const kalan = DUZEN_TOPLAM - esit * paneler.length;
    return {
      tip: "satir",
      cocuklar: paneler.map((p, i) => ({
        oran: esit + (i < kalan ? 1 : 0),
        duzen: { tip: "pane", paneId: p.id },
      })),
    };
  }
  const bol = (liste: typeof parcalar, x0: number, y0: number, w: number, h: number): Duzen => {
    if (liste.length === 1) return { tip: "pane", paneId: liste[0]!.id };
    // dikey kesim
    for (let kes = x0 + 1; kes < x0 + w; kes++) {
      const sol = liste.filter((p) => p.r.x + p.r.w <= kes && p.r.x >= x0);
      const sag = liste.filter((p) => p.r.x >= kes && p.r.x + p.r.w <= x0 + w);
      if (sol.length + sag.length === liste.length && sol.length > 0 && sag.length > 0) {
        const oranSol = Math.max(DUZEN_MIN, Math.min(DUZEN_TOPLAM - DUZEN_MIN, Math.round(((kes - x0) / w) * DUZEN_TOPLAM)));
        return {
          tip: "satir",
          cocuklar: [
            { oran: oranSol, duzen: bol(sol, x0, y0, kes - x0, h) },
            { oran: DUZEN_TOPLAM - oranSol, duzen: bol(sag, kes, y0, x0 + w - kes, h) },
          ],
        };
      }
    }
    // yatay kesim
    for (let kes = y0 + 1; kes < y0 + h; kes++) {
      const ust = liste.filter((p) => p.r.y + p.r.h <= kes && p.r.y >= y0);
      const alt = liste.filter((p) => p.r.y >= kes && p.r.y + p.r.h <= y0 + h);
      if (ust.length + alt.length === liste.length && ust.length > 0 && alt.length > 0) {
        const oranUst = Math.max(DUZEN_MIN, Math.min(DUZEN_TOPLAM - DUZEN_MIN, Math.round(((kes - y0) / h) * DUZEN_TOPLAM)));
        return {
          tip: "sutun",
          cocuklar: [
            { oran: oranUst, duzen: bol(ust, x0, y0, w, kes - y0) },
            { oran: DUZEN_TOPLAM - oranUst, duzen: bol(alt, x0, kes, w, y0 + h - kes) },
          ],
        };
      }
    }
    const esit = Math.max(1, Math.floor(DUZEN_TOPLAM / liste.length));
    const kalan = DUZEN_TOPLAM - esit * liste.length;
    return {
      tip: "satir",
      cocuklar: liste.map((p, i) => ({
        oran: esit + (i < kalan ? 1 : 0),
        duzen: { tip: "pane", paneId: p.id },
      })),
    };
  };
  return bol(parcalar, 0, 0, boyut, boyut);
}

export type DuzenDikdortgen = { x: number; y: number; w: number; h: number };
export type DuzenAyirici = {
  yol: number[];
  idx: number;
  yatay: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
};

/**
 * Satir/sutun agacini yuzde koordinatlarina cevirir. Paneller sabit DOM
 * dugumlerinde kaldigi icin yer degistirme/split islemlerinde state sifirlanmaz.
 */
export function duzenGeometri(d: Duzen): {
  dikdortgenler: Record<string, DuzenDikdortgen>;
  ayiricilar: DuzenAyirici[];
} {
  const dikdortgenler: Record<string, DuzenDikdortgen> = {};
  const ayiricilar: DuzenAyirici[] = [];
  const gez = (node: Duzen, yol: number[], r: DuzenDikdortgen) => {
    if (node.tip === "pane") {
      dikdortgenler[node.paneId] = r;
      return;
    }
    const yatay = node.tip === "satir";
    const toplam = node.cocuklar.reduce((a, c) => a + c.oran, 0) || 1;
    let ofset = 0;
    for (let i = 0; i < node.cocuklar.length; i++) {
      const c = node.cocuklar[i]!;
      const pay = c.oran / toplam;
      if (i > 0) {
        ayiricilar.push(
          yatay
            ? { yol: [...yol], idx: i - 1, yatay: true, x: r.x + r.w * ofset, y: r.y, w: r.w, h: r.h }
            : { yol: [...yol], idx: i - 1, yatay: false, x: r.x, y: r.y + r.h * ofset, w: r.w, h: r.h },
        );
      }
      const alt: DuzenDikdortgen = yatay
        ? { x: r.x + r.w * ofset, y: r.y, w: r.w * pay, h: r.h }
        : { x: r.x, y: r.y + r.h * ofset, w: r.w, h: r.h * pay };
      gez(c.duzen, [...yol, i], alt);
      ofset += pay;
    }
  };
  gez(d, [], { x: 0, y: 0, w: 100, h: 100 });
  return { dikdortgenler, ayiricilar };
}
