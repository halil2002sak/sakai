// duzen-tuval.tsx - duzenleme modu: parcalar serbest tasinir, kenarlara/izgaraya yapisir,
// sag tik menusu bilesen ekleme/kaldirma ve pencere kontrollerini sunar.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import {
  BASLIK_PARCA,
  KOMPONENTLER,
  VARSAYILAN_BOYUT,
  bosKonum,
  komsuluk,
  snapKonum,
  varsayilanDuzen,
  type Boyut,
  type DuzenParca,
  type ParcaKind,
} from "./duzen";
import { parcaKose } from "./parca";
import { winApi } from "./win";

type Menu = { x: number; y: number; kind?: ParcaKind };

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
  const [boyutlar, setBoyutlar] = useState<Record<ParcaKind, Boyut>>(() => ({ ...VARSAYILAN_BOYUT }));
  const elRef = useRef<Partial<Record<ParcaKind, HTMLDivElement | null>>>({});
  const suruk = useRef<{ kind: ParcaKind; basX: number; basY: number; p: DuzenParca; tasindi: boolean } | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [surukte, setSurukte] = useState<ParcaKind | null>(null);
  const [giden, setGiden] = useState<ParcaKind | null>(null);
  const parcalarRef = useRef(parcalar);
  parcalarRef.current = parcalar;
  const gidenZaman = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (gidenZaman.current !== null) window.clearTimeout(gidenZaman.current);
    };
  }, []);

  // Measure parts so snapping and adjacency use their real rendered size.
  useLayoutEffect(() => {
    const olc = () => {
      setBoyutlar((eski) => {
        let degisti = false;
        const yeni = { ...eski };
        for (const kind of KOMPONENTLER) {
          const el = elRef.current[kind];
          if (!el) continue;
          const w = el.offsetWidth;
          const h = el.offsetHeight;
          if (w && h && (eski[kind].w !== w || eski[kind].h !== h)) {
            yeni[kind] = { w, h };
            degisti = true;
          }
        }
        return degisti ? yeni : eski;
      });
    };
    olc();
    window.addEventListener("resize", olc);
    return () => window.removeEventListener("resize", olc);
  }, [parcalar]);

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

  const hepsi = parcalar.map((p) => ({ ...p, w: boyutlar[p.kind].w, h: boyutlar[p.kind].h }));

  function bas(e: ReactPointerEvent<HTMLDivElement>, p: DuzenParca) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    suruk.current = { kind: p.kind, basX: e.clientX, basY: e.clientY, p: { ...p }, tasindi: false };
    setSurukte(p.kind);
    setMenu(null);
  }

  function git(e: ReactPointerEvent<HTMLDivElement>) {
    const s = suruk.current;
    if (!s) return;
    const dx = e.clientX - s.basX;
    const dy = e.clientY - s.basY;
    if (!s.tasindi && Math.hypot(dx, dy) < 4) return;
    s.tasindi = true;
    const b = boyutlar[s.kind];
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

  function sagMenu(e: ReactMouseEvent, kind?: ParcaKind) {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, kind });
  }

  function ekle(kind: ParcaKind) {
    const nokta = bosKonum(kind, parcalar, boyutlar, { w: window.innerWidth, h: window.innerHeight });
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

  const menuSol = menu ? Math.max(8, Math.min(menu.x, window.innerWidth - 248)) : 0;
  const menuUst = menu ? Math.max(8, Math.min(menu.y, window.innerHeight - 440)) : 0;

  return (
    <div
      className="canvas-parcalar relative h-full w-full overflow-hidden"
      onContextMenu={(e) => sagMenu(e)}
    >
      {hepsi.map((p, i) => {
        const komsu = komsuluk(p, hepsi);
        const suruluyor = surukte === p.kind;
        const gidiyor = giden === p.kind;
        const baslik = BASLIK_PARCA.includes(p.kind);
        return (
          <div
            key={p.kind}
            ref={(el) => {
              elRef.current[p.kind] = el;
            }}
            className={`canvas-parca absolute flex cursor-grab touch-none select-none overflow-hidden border bg-black-1 active:cursor-grabbing ${
              baslik ? "h-9 items-center" : "items-stretch"
            } ${gidiyor ? "duzen-gider" : ""} ${
              suruluyor
                ? "z-10 border-accent"
                : "border-border transition-[left,top,border-radius,border-color] duration-200 ease-out"
            }`}
            style={{
              left: p.x,
              top: p.y,
              width: baslik ? undefined : p.w,
              height: baslik ? undefined : p.h,
              borderRadius: parcaKose(komsu),
              animationDelay: `${i * 45}ms`,
            }}
            onPointerDown={(e) => bas(e, p)}
            onPointerMove={git}
            onPointerUp={bitir}
            onPointerCancel={iptal}
            onContextMenu={(e) => sagMenu(e, p.kind)}
          >
            {baslik ? (
              <div
                className={`pointer-events-none flex items-center ${
                  p.kind === "logo" ? "pl-1.5 pr-2" : "px-1.5"
                }`}
              >
                {props.icerik[p.kind]}
              </div>
            ) : (
              <div className="pointer-events-none h-full w-full overflow-hidden">{props.icerik[p.kind]}</div>
            )}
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
            {t("canvas.components")}
          </div>
          {KOMPONENTLER.map((kind) => {
            const varMi = parcalar.some((p) => p.kind === kind);
            const ad = t(`part.${kind}`);
            return (
              <MenuSatir key={kind} onClick={() => parcaDegistir(kind)}>
                {`${varMi ? t("canvas.menuRemove") : t("canvas.menuAdd")} · ${ad}`}
              </MenuSatir>
            );
          })}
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
