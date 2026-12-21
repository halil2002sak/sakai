// studio-boolean.ts - Studio sekilleri icin Paper.js tabanli boolean islemleri.
import { studioYeniId, type StudioOge } from "./studio-state";

export type BooleanIslem = "birlestir" | "cikar" | "kesisim" | "disla";

type PaperMod = typeof import("paper");
let paperRef: PaperMod | null = null;

async function paperAl(): Promise<PaperMod> {
  if (paperRef) return paperRef;
  const mod = await import("paper");
  const paper = ((mod as unknown as { default?: PaperMod }).default ?? (mod as unknown as PaperMod)) as PaperMod;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  paper.setup(canvas);
  paperRef = paper;
  return paper;
}

/** Secili kapali sekillerden boolean sonucu uretir; ilk oge (arkadaki) bicim kaynagi olur. */
export async function booleanHesapla(secili: StudioOge[], islem: BooleanIslem): Promise<StudioOge | null> {
  const paper = await paperAl();
  const parcalar: paper.PathItem[] = [];
  for (const e of secili) {
    if (e.type === "rect") {
      if ((e.w ?? 0) <= 0 || (e.h ?? 0) <= 0) continue;
      parcalar.push(new paper.Path.Rectangle(new paper.Rectangle(e.x ?? 0, e.y ?? 0, e.w ?? 0, e.h ?? 0)));
    } else if (e.type === "ellipse") {
      if ((e.w ?? 0) <= 0 || (e.h ?? 0) <= 0) continue;
      parcalar.push(
        new paper.Path.Ellipse({ rectangle: new paper.Rectangle(e.x ?? 0, e.y ?? 0, e.w ?? 0, e.h ?? 0) }),
      );
    } else if (e.type === "path" && e.d) {
      const parca = new paper.CompoundPath(e.d);
      parca.translate(new paper.Point(e.x ?? 0, e.y ?? 0));
      const kapat = (item: paper.Item) => {
        const yol = item as paper.Path;
        if (typeof (yol as unknown as { closed?: boolean }).closed === "boolean") yol.closed = true;
        else if (item.children) for (const c of [...item.children]) kapat(c);
      };
      kapat(parca);
      parcalar.push(parca);
    }
  }
  if (parcalar.length < 2) return null;

  let sonuc: paper.PathItem;
  if (islem === "birlestir") {
    sonuc = parcalar[0]!.unite(parcalar[1]!);
    for (let i = 2; i < parcalar.length; i++) sonuc = sonuc.unite(parcalar[i]!);
  } else if (islem === "cikar") {
    let on = parcalar[1]!;
    for (let i = 2; i < parcalar.length; i++) on = on.unite(parcalar[i]!);
    sonuc = parcalar[0]!.subtract(on);
  } else if (islem === "kesisim") {
    sonuc = parcalar[0]!;
    for (let i = 1; i < parcalar.length; i++) sonuc = sonuc.intersect(parcalar[i]!);
  } else {
    sonuc = parcalar[0]!;
    for (let i = 1; i < parcalar.length; i++) sonuc = sonuc.exclude(parcalar[i]!);
  }

  const b = sonuc.bounds;
  if (!b || b.width <= 0 || b.height <= 0) return null;
  const kopya = sonuc.clone();
  kopya.translate(new paper.Point(-b.x, -b.y));
  let d = "";
  if (kopya instanceof paper.CompoundPath) {
    d = kopya.children
      .map((c) => {
        const yol = c as paper.Path;
        return (yol as unknown as { pathData?: string }).pathData ?? "";
      })
      .filter(Boolean)
      .join(" ");
  } else {
    d = (kopya as unknown as { pathData?: string }).pathData ?? "";
  }
  if (!d) return null;

  const arka = secili[0]!;
  return {
    id: studioYeniId(),
    type: "path",
    x: Math.round(b.x * 100) / 100,
    y: Math.round(b.y * 100) / 100,
    w: Math.round(b.width * 100) / 100,
    h: Math.round(b.height * 100) / 100,
    d,
    fill: arka.fill ?? "var(--color-blue-3)",
    stroke: arka.stroke ?? "transparent",
    strokeWidth: arka.strokeWidth ?? 0,
    opacity: arka.opacity ?? 1,
  };
}
