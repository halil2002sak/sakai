// duzen-tuval.tsx - duzenleme modu: parcalar serbest tasinir ve boyutlandirilir,
// kenarlara/izgaraya yapisir, sag tik menusu bilesen ekleme/kaldirma ve pencere kontrollerini sunar.
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  BASLIK_PARCA,
  ICERIK_PARCA,
  VARSAYILAN_BOYUT,
  YERLESIM_KUMESI,
  YERLESIM_PARCA,
  bosKonum,
  boyutla,
  komsuluk,
  snapKonum,
  varsayilanDuzen,
  type Boyut,
  type DuzenParca,
  type ParcaKind,
  type Yon,
} from "./duzen";
import { parcaKose } from "./parca";
import { winApi } from "./win";

type Menu = { x: number; y: number; kind?: ParcaKind };

const TUTAMACLAR: { yon: Yon; sinif: string }[] = [
  { yon: "nw", sinif: "-left-1 -top-1 cursor-nwse-resize" },
  { yon: "n", sinif: "left-1/2 -top-1 -translate-x-1/2 cursor-ns-resize" },
  { yon: "ne", sinif: "-right-1 -top-1 cursor-nesw-resize" },
  { yon: "w", sinif: "-left-1 top-1/2 -translate-y-1/2 cursor-ew-resize" },
  { yon: "e", sinif: "-right-1 top-1/2 -translate-y-1/2 cursor-ew-resize" },
  { yon: "sw", sinif: "-left-1 -bottom-1 cursor-nesw-resize" },
  { yon: "s", sinif: "left-1/2 -bottom-1 -translate-x-1/2 cursor-ns-resize" },
  { yon: "se", sinif: "-right-1 -bottom-1 cursor-nwse-resize" },
];

function MenuSatir(props: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
      onClick={props.onClick}
    >
      {props.children}
    </button>
  );
}

export function DuzenTuvali(props: {
  t: (k: string) => string;
  parcalar: DuzenParca[];
  icerik: Partial<Record<ParcaKind, ReactNode>>;
  onParcalar: (next: DuzenParca[]) => void;
  onBitir: () => void;
}) {
  const { t, parcalar } = props;
  const api = winApi();
  const suruk = useRef<{ kind: ParcaKind; basX: number; basY: number; p: DuzenParca; tasindi: boolean } | null>(null);
  const boyutRef = useRef<{
    kind: ParcaKind;
    yon: Yon;
    basX: number;
    basY: number;
    p: DuzenParca & Boyut;
  } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [surukte, setSurukte] = useState<ParcaKind | null>(null);
  const [boyutlanan, setBoyutlanan] = useState<ParcaKind | null>(null);
  const [oran, setOran] = useState<string | null>(null);
  const [secili, setSecili] = useState<ParcaKind | null>(null);
  const [giden, setGiden] = useState<ParcaKind | null>(null);
  const parcalarRef = useRef(parcalar);
  parcalarRef.current = parcalar;
  const gidenZaman = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (gidenZaman.current !== null) window.clearTimeout(gidenZaman.current);
    };
  }, []);

  // Close the context menu on outside click, Escape or window blur.
  useEffect(() => {
    if (!menu) return;
    const kapat = (e: PointerEvent) => {
      const el = document.querySelector("[data-duzen-menu]");
      if (el && e.target instanceof Node && el.contains(e.target)) return;
      setMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    const bulanik = () => setMenu(null);
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", bulanik);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", bulanik);
    };
  }, [menu]);

  const hepsi = parcalar.map((p) => ({
    ...p,
    w: p.w ?? VARSAYILAN_BOYUT[p.kind].w,
    h: p.h ?? VARSAYILAN_BOYUT[p.kind].h,
  }));

  function bas(e: ReactPointerEvent<HTMLDivElement>, p: DuzenParca) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    suruk.current = { kind: p.kind, basX: e.clientX, basY: e.clientY, p: { ...p }, tasindi: false };
    setSurukte(p.kind);
    setSecili(p.kind);
    setMenu(null);
  }

  function git(e: ReactPointerEvent<HTMLDivElement>) {
    const s = suruk.current;
    if (!s) return;
    const dx = e.clientX - s.basX;
    const dy = e.clientY - s.basY;
    if (!s.tasindi && Math.hypot(dx, dy) < 4) return;
    s.tasindi = true;
    const b = { w: s.p.w ?? VARSAYILAN_BOYUT[s.kind].w, h: s.p.h ?? VARSAYILAN_BOYUT[s.kind].h };
    const nokta = snapKonum(
      { x: s.p.x + dx, y: s.p.y + dy },
      b,
      s.kind,
      hepsi,
      { w: window.innerWidth, h: window.innerHeight },
    );
    props.onParcalar(parcalar.map((q) => (q.kind === s.kind ? { ...q, x: nokta.x, y: nokta.y } : q)));
  }

  function bitir(e: ReactPointerEvent<HTMLDivElement>) {
    const s = suruk.current;
    if (!s) return;
    suruk.current = null;
    setSurukte(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* */
    }
    if (!s.tasindi && s.kind === "logo") props.onBitir();
  }

  function iptal() {
    suruk.current = null;
    setSurukte(null);
  }

  function boyutBas(e: ReactPointerEvent<HTMLDivElement>, p: DuzenParca & Boyut, yon: Yon) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    boyutRef.current = { kind: p.kind, yon, basX: e.clientX, basY: e.clientY, p: { ...p } };
    setBoyutlanan(p.kind);
    setMenu(null);
  }

  function boyutGit(e: ReactPointerEvent<HTMLDivElement>, yon: Yon) {
    const s = boyutRef.current;
    if (!s || s.yon !== yon) return;
    const dx = e.clientX - s.basX;
    const dy = e.clientY - s.basY;
    const n = boyutla(s.p, s.yon, dx, dy, s.kind, hepsi, { w: window.innerWidth, h: window.innerHeight });
    setOran((eski) => (eski === n.oran ? eski : n.oran));
    props.onParcalar(
      parcalar.map((q) => (q.kind === s.kind ? { ...q, x: n.x, y: n.y, w: n.w, h: n.h } : q)),
    );
  }

  function boyutBitir(e: ReactPointerEvent<HTMLDivElement>) {
    if (!boyutRef.current) return;
    boyutRef.current = null;
    setBoyutlanan(null);
    setOran(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* */
    }
  }

  function boyutIptal() {
    boyutRef.current = null;
    setBoyutlanan(null);
    setOran(null);
  }

  function sagMenu(e: ReactMouseEvent, kind?: ParcaKind) {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, kind });
  }

  function ekle(kind: ParcaKind) {
    const nokta = bosKonum(kind, parcalar, VARSAYILAN_BOYUT, { w: window.innerWidth, h: window.innerHeight });
    props.onParcalar([...parcalar, { kind, ...nokta }]);
  }

  function parcaDegistir(kind: ParcaKind) {
    if (parcalar.some((p) => p.kind === kind)) {
      setGiden(kind);
      if (gidenZaman.current !== null) window.clearTimeout(gidenZaman.current);
      gidenZaman.current = window.setTimeout(() => {
        props.onParcalar(parcalarRef.current.filter((p) => p.kind !== kind));
        setGiden(null);
        gidenZaman.current = null;
      }, 140);
    } else {
      ekle(kind);
    }
    setMenu(null);
  }

  function sifirla() {
    props.onParcalar(varsayilanDuzen());
    setMenu(null);
  }

  function menuBolumu(liste: ParcaKind[]) {
    return liste.map((kind) => {
      const varMi = parcalar.some((p) => p.kind === kind);
      const ad = t(`part.${kind}`);
      return (
        <MenuSatir key={kind} onClick={() => parcaDegistir(kind)}>
          {`${varMi ? t("canvas.menuRemove") : t("canvas.menuAdd")} · ${ad}`}
        </MenuSatir>
      );
    });
  }

  const menuSol = menu ? Math.max(8, Math.min(menu.x, window.innerWidth - 248)) : 0;
  const menuUst = menu ? Math.max(8, Math.min(menu.y, window.innerHeight - 520)) : 0;

  return (
    <div
      className="canvas-parcalar relative h-full w-full overflow-hidden"
      onContextMenu={(e) => sagMenu(e)}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setSecili(null);
      }}
    >
      {hepsi.map((p, i) => {
        const komsu = komsuluk(p, hepsi);
        const suruluyor = surukte === p.kind;
        const boyutluyor = boyutlanan === p.kind;
        const aktif = suruluyor || boyutluyor;
        const gidiyor = giden === p.kind;
        const seciliMi = secili === p.kind;
        const baslik = BASLIK_PARCA.includes(p.kind);
        const yerlesim = YERLESIM_KUMESI.includes(p.kind);
        return (
          <div
            key={p.kind}
            className={`canvas-parca group absolute flex cursor-grab touch-none select-none border bg-black-1 active:cursor-grabbing ${
              yerlesim ? "border-dashed" : ""
            } ${gidiyor ? "duzen-gider" : ""} ${
              aktif || seciliMi
                ? `z-10 border-accent ${aktif ? "" : "transition-[left,top,width,height,border-radius,border-color] duration-200 ease-out"}`
                : "border-border transition-[left,top,width,height,border-radius,border-color] duration-200 ease-out"
            }`}
            style={{
              left: p.x,
              top: p.y,
              width: p.w,
              height: p.h,
              borderRadius: parcaKose(komsu),
              animationDelay: `${i * 45}ms`,
            }}
            onPointerDown={(e) => bas(e, p)}
            onPointerMove={git}
            onPointerUp={bitir}
            onPointerCancel={iptal}
            onContextMenu={(e) => sagMenu(e, p.kind)}
          >
            <div
              className={`pointer-events-none flex h-full w-full items-center overflow-hidden rounded-[inherit] ${
                baslik ? (p.kind === "logo" ? "pl-1.5 pr-2" : "px-1.5") : ""
              }`}
            >
              {props.icerik[p.kind]}
            </div>
            {boyutluyor && oran && (
              <div className="pointer-events-none absolute right-2 top-2 z-30 rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted">
                {oran}
              </div>
            )}
            {!gidiyor &&
              TUTAMACLAR.map((tu) => (
                <div
                  key={tu.yon}
                  className={`tutamac absolute z-20 size-2 rounded-[2px] border border-accent bg-black-1 transition-opacity duration-150 hover:bg-accent ${tu.sinif} ${
                    boyutluyor || seciliMi ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                  }`}
                  onPointerDown={(e) => boyutBas(e, p, tu.yon)}
                  onPointerMove={(e) => boyutGit(e, tu.yon)}
                  onPointerUp={boyutBitir}
                  onPointerCancel={boyutIptal}
                />
              ))}
          </div>
        );
      })}

      {menu && (
        <div
          data-duzen-menu
          className="duzen-menu fixed z-50 max-h-[calc(100vh-16px)] w-60 overflow-y-auto rounded-lg border border-border bg-surface p-1 text-text"
          style={{ left: menuSol, top: menuUst }}
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        >
          <MenuSatir
            onClick={() => {
              setMenu(null);
              props.onBitir();
            }}
          >
            {t("canvas.done")}
          </MenuSatir>
          <div className="my-1 h-px bg-border" />
          <div className="px-2 pb-1 pt-1 text-[10px] uppercase tracking-wider text-faint">
            {t("canvas.layout")}
          </div>
          {menuBolumu(YERLESIM_PARCA)}
          <div className="my-1 h-px bg-border" />
          <div className="px-2 pb-1 pt-1 text-[10px] uppercase tracking-wider text-faint">
            {t("canvas.content")}
          </div>
          {menuBolumu(ICERIK_PARCA)}
          <div className="my-1 h-px bg-border" />
          <div className="px-2 pb-1 pt-1 text-[10px] uppercase tracking-wider text-faint">
            {t("canvas.window")}
          </div>
          <MenuSatir
            onClick={() => {
              setMenu(null);
              api?.minimize();
            }}
          >
            {t("window.minimize")}
          </MenuSatir>
          <MenuSatir
            onClick={() => {
              setMenu(null);
              api?.toggleMax();
            }}
          >
            {t("window.maximize")}
          </MenuSatir>
          <MenuSatir
            onClick={() => {
              setMenu(null);
              api?.close();
            }}
          >
            {t("window.close")}
          </MenuSatir>
          <div className="my-1 h-px bg-border" />
          <MenuSatir onClick={sifirla}>{t("canvas.resetLayout")}</MenuSatir>
        </div>
      )}
    </div>
  );
}
