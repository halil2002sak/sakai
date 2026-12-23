// shell/AppRail.tsx - Discord tarzi sol ray: ustte logo, ortada calisma alanlari (klasorlenebilir), altta profil.
import { useEffect, useRef, useState, type DragEvent as ReactDragEvent, type ReactNode } from "react";
import { PlusIcon, UserIcon, XIcon } from "monocolor/react";
import { ustKatmanAyarla } from "../overlay-layer";

export type RailAlan = { id: string; ad: string };
export type RailGrup = { id: string; ad: string; uyeler: string[] };

function harf(ad: string): string {
  const s = ad.trim();
  return s ? s[0]!.toLocaleUpperCase("tr-TR") : "?";
}

function WalletButton(props: {
  alan: RailAlan;
  aktif: boolean;
  surukId: string | null;
  onSec: () => void;
  onMenu: (x: number, y: number) => void;
  onSurukBas: (e: ReactDragEvent<HTMLButtonElement>) => void;
  onSurukSon: () => void;
  onBirak: (e: ReactDragEvent<HTMLButtonElement>) => void;
  setSurukId: (id: string) => void;
}) {
  return (
    <div className="relative flex w-full shrink-0 justify-center">
      {props.aktif && (
        <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-accent" />
      )}
      <button
        type="button"
        draggable
        title={props.alan.ad}
        aria-label={props.alan.ad}
        aria-pressed={props.aktif}
        onClick={props.onSec}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          props.onMenu(e.clientX, e.clientY);
        }}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/sakai-workspace", props.alan.id);
          e.dataTransfer.effectAllowed = "move";
          props.setSurukId(props.alan.id);
          props.onSurukBas(e);
        }}
        onDragEnd={props.onSurukSon}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("text/sakai-workspace")) e.preventDefault();
        }}
        onDrop={props.onBirak}
        className={`grid size-9 shrink-0 place-items-center rounded-xl border text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
          props.aktif
            ? "border-border-strong bg-surface-2 text-text"
            : "border-border bg-surface text-muted hover:border-border-strong hover:bg-surface-2 hover:text-text"
        } ${props.surukId === props.alan.id ? "opacity-40" : ""}`}
      >
        {harf(props.alan.ad)}
      </button>
    </div>
  );
}

export function AppRail(props: {
  t: (k: string) => string;
  logo: ReactNode;
  alanlar: RailAlan[];
  gruplar: RailGrup[];
  aktifId: string;
  avatar?: string;
  isim?: string;
  profilAktif?: boolean;
  onSec: (id: string) => void;
  onEkle: () => void;
  onSil: (id: string) => void;
  onGrupla: (kaynakId: string, hedefId: string) => void;
  onGruptanCikar: (id: string) => void;
  onGrubuDagit: (grupId: string) => void;
  onYenidenAdlandir: (id: string, ad: string) => void;
  onProfil: () => void;
}) {
  const { t } = props;
  const [surukId, setSurukId] = useState<string | null>(null);
  const [grupAcik, setGrupAcik] = useState<{ id: string; x: number; y: number } | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; alanId: string } | null>(null);
  const [ayar, setAyar] = useState<{ id: string; ad: string } | null>(null);
  useEffect(() => {
    ustKatmanAyarla("rail-menu", Boolean(menu || grupAcik || ayar));
  }, [menu, grupAcik, ayar]);
  const grupRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!grupAcik && !menu) return;
    const kapat = (e: Event) => {
      if (e instanceof PointerEvent && e.button === 2) return;
      const hedef = e.target instanceof Element ? e.target : null;
      if (hedef?.closest("[data-rail-folder]")) return;
      if (grupRef.current && e.target instanceof Node && grupRef.current.contains(e.target)) return;
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      setGrupAcik(null);
      setMenu(null);
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setGrupAcik(null);
        setMenu(null);
      }
    };
    window.addEventListener("pointerdown", kapat, true);
    window.addEventListener("keydown", tus);
    window.addEventListener("blur", kapat);
    return () => {
      window.removeEventListener("pointerdown", kapat, true);
      window.removeEventListener("keydown", tus);
      window.removeEventListener("blur", kapat);
    };
  }, [grupAcik, menu]);

  const alanBul = (id: string) => props.alanlar.find((a) => a.id === id);
  const grupBul = (alanId: string) => props.gruplar.find((g) => g.uyeler.includes(alanId));

  const ogeler: ({ tip: "alan"; id: string } | { tip: "grup"; id: string })[] = [];
  const grupGorulen = new Set<string>();
  for (const a of props.alanlar) {
    const g = grupBul(a.id);
    if (g) {
      if (!grupGorulen.has(g.id)) {
        grupGorulen.add(g.id);
        ogeler.push({ tip: "grup", id: g.id });
      }
    } else {
      ogeler.push({ tip: "alan", id: a.id });
    }
  }

  const birak = (e: ReactDragEvent, hedefId: string) => {
    e.preventDefault();
    const kaynak = e.dataTransfer.getData("text/sakai-workspace") || surukId;
    setSurukId(null);
    if (kaynak && kaynak !== hedefId) props.onGrupla(kaynak, hedefId);
  };

  return (
    <nav aria-label={t("rail.apps")} className="relative flex w-14 shrink-0 flex-col items-center border-r border-border bg-bg">
      {/* 1) ust bolum: yalniz logo */}
      <div className="flex h-10 w-full shrink-0 items-center justify-center border-b border-border">{props.logo}</div>

      {/* 2) orta bolum: calisma alanlari (ve klasorler) */}
      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-1.5 overflow-y-auto py-2">
        {ogeler.map((o) => {
          if (o.tip === "alan") {
            const a = alanBul(o.id);
            if (!a) return null;
            return (
              <WalletButton
                key={a.id}
                alan={a}
                aktif={a.id === props.aktifId}
                surukId={surukId}
                onSec={() => props.onSec(a.id)}
                onMenu={(x, y) => setMenu((m) => (m?.alanId === a.id ? null : { x, y, alanId: a.id }))}
                onSurukBas={() => undefined}
                onSurukSon={() => setSurukId(null)}
                onBirak={(e) => birak(e, a.id)}
                setSurukId={setSurukId}
              />
            );
          }
          const g = props.gruplar.find((x) => x.id === o.id);
          if (!g) return null;
          const acik = grupAcik?.id === g.id;
          const icindeAktif = g.uyeler.includes(props.aktifId);
          return (
            <div key={g.id} className="relative flex w-full shrink-0 justify-center">
              {icindeAktif && (
                <span className="absolute left-0 top-1/2 h-5 w-0.5 -translate-y-1/2 rounded-r-full bg-accent" />
              )}
              <button
                type="button"
                data-rail-folder={g.id}
                title={g.ad}
                aria-label={g.ad}
                aria-expanded={acik}
                onClick={(e) => {
                  if (acik) {
                    setGrupAcik(null);
                    return;
                  }
                  const r = e.currentTarget.getBoundingClientRect();
                  setMenu(null);
                  setGrupAcik({ id: g.id, x: r.right + 8, y: Math.min(r.top, window.innerHeight - 240) });
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes("text/sakai-workspace")) e.preventDefault();
                }}
                onDrop={(e) => {
                  const ilk = g.uyeler[0];
                  if (ilk) birak(e, ilk);
                }}
                className={`relative grid size-9 shrink-0 grid-cols-2 place-items-center gap-0.5 rounded-xl border p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  acik || icindeAktif
                    ? "border-border bg-surface-2 text-text"
                    : "border-border bg-surface text-muted hover:border-border-strong hover:bg-surface-2 hover:text-text"
                }`}
              >
                {g.uyeler.slice(0, 4).map((id) => {
                  const a = alanBul(id);
                  return (
                    <span
                      key={id}
                      className="grid size-2.5 place-items-center rounded-[3px] bg-bg-2 text-[6px] font-bold leading-none text-muted"
                    >
                      {a ? harf(a.ad) : "?"}
                    </span>
                  );
                })}
              </button>
            </div>
          );
        })}
        <button
          type="button"
          title={t("workspace.add")}
          aria-label={t("workspace.add")}
          onClick={props.onEkle}
          className="grid size-9 shrink-0 place-items-center rounded-xl border border-border bg-surface text-muted transition-colors hover:border-border-strong hover:bg-surface-2 hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <PlusIcon size="sm" />
        </button>
      </div>

      {/* 3) alt bolum: profil */}
      <div className="flex w-full shrink-0 justify-center border-t border-border py-2">
        <button
          type="button"
          title={t("tab.profile")}
          aria-label={t("tab.profile")}
          onClick={props.onProfil}
          className={`grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border text-[12px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
            props.profilAktif
              ? "border-accent bg-surface-2 text-text"
              : "border-border bg-surface-2 text-muted hover:border-border-strong hover:text-text"
          }`}
        >
          {props.avatar ? (
            <img src={props.avatar} alt="" className="size-full object-cover" />
          ) : props.isim?.trim() ? (
            <span>{props.isim.trim()[0]!.toLocaleUpperCase("tr-TR")}</span>
          ) : (
            <UserIcon size="sm" />
          )}
        </button>
      </div>

      {/* klasor popover */}
      {grupAcik && (() => {
        const g = props.gruplar.find((x) => x.id === grupAcik.id);
        if (!g) return null;
        const sol = Math.max(8, Math.min(grupAcik.x, window.innerWidth - 248));
        const ust = Math.max(8, Math.min(grupAcik.y, window.innerHeight - 280));
        return (
          <div
            ref={grupRef}
            data-rail-grup
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setGrupAcik(null);
            }}
            className="fixed z-[80] w-56 rounded-lg border border-border bg-surface p-1 text-text"
            style={{ left: sol, top: ust }}
          >
            <div className="flex items-center justify-between gap-2 px-2 py-1">
              <span className="truncate text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                {g.ad}
              </span>
              <button
                type="button"
                onClick={() => {
                  props.onGrubuDagit(g.id);
                  setGrupAcik(null);
                }}
                className="shrink-0 text-[10px] text-faint transition-colors hover:text-text"
              >
                {t("workspace.ungroup")}
              </button>
            </div>
            {g.uyeler.map((id) => {
              const a = alanBul(id);
              if (!a) return null;
              const aktif = id === props.aktifId;
              return (
                <div key={id} className="flex items-center gap-1 rounded-md pr-1 transition-colors hover:bg-surface-2">
                  <button
                    type="button"
                    onClick={() => {
                      props.onSec(id);
                      setGrupAcik(null);
                    }}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] ${
                      aktif ? "text-text" : "text-muted hover:text-text"
                    }`}
                  >
                    <span className="grid size-5 shrink-0 place-items-center rounded-md border border-border bg-bg-2 text-[9px] font-semibold">
                      {harf(a.ad)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{a.ad}</span>
                    {aktif && <span className="size-1.5 shrink-0 rounded-full bg-accent" />}
                  </button>
                  <button
                    type="button"
                    title={t("workspace.removeFromGroup")}
                    aria-label={t("workspace.removeFromGroup")}
                    onClick={() => props.onGruptanCikar(id)}
                    className="grid size-5 shrink-0 place-items-center rounded text-faint transition-colors hover:bg-bg-2 hover:text-text"
                  >
                    <XIcon size={10} />
                  </button>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* calisma alani sag tik menuesu */}
      {menu && (() => {
        const alan = alanBul(menu.alanId);
        if (!alan) return null;
        const grup = grupBul(alan.id);
        const sol = Math.max(8, Math.min(menu.x, window.innerWidth - 220));
        const ust = Math.max(8, Math.min(menu.y, window.innerHeight - 130));
        return (
          <div
            ref={menuRef}
            data-rail-menu
            className="fixed z-[80] w-52 rounded-lg border border-border bg-surface p-1 text-text"
            style={{ left: sol, top: ust }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setMenu(null);
            }}
          >
            <button
              type="button"
              onClick={() => {
                setAyar({ id: alan.id, ad: alan.ad });
                setMenu(null);
              }}
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              {t("workspace.settings")}
            </button>
            {grup && (
              <button
                type="button"
                onClick={() => {
                  props.onGruptanCikar(alan.id);
                  setMenu(null);
                }}
                className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
              >
                {t("workspace.removeFromGroup")}
              </button>
            )}
            <button
              type="button"
              disabled={props.alanlar.length <= 1}
              onClick={() => {
                props.onSil(alan.id);
                setMenu(null);
              }}
              className="flex w-full items-center rounded-md px-2 py-1.5 text-left text-[11.5px] text-bad transition-colors hover:bg-bad/10 disabled:pointer-events-none disabled:opacity-40"
            >
              {t("workspace.delete")}
            </button>
          </div>
        );
      })()}

      {ayar && (() => {
        const grup = grupBul(ayar.id);
        const kaydet = () => {
          const temiz = ayar.ad.trim();
          if (!temiz) return;
          props.onYenidenAdlandir(ayar.id, temiz);
          setAyar(null);
        };
        return (
          <div
            className="fixed inset-0 z-[90] grid place-items-center bg-black-1/60 p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setAyar(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setAyar(null);
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border border-border bg-surface p-4 text-text">
              <div className="flex flex-col gap-1">
                <span className="text-[13px] font-semibold tracking-tight">{t("workspace.settings")}</span>
                <p className="text-[11px] leading-relaxed text-muted">{t("workspace.settingsHint")}</p>
              </div>
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  kaydet();
                }}
              >
                <label className="flex flex-col gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.09em] text-faint">
                    {t("workspace.name")}
                  </span>
                  <input
                    autoFocus
                    value={ayar.ad}
                    onChange={(e) => setAyar({ ...ayar, ad: e.target.value })}
                    placeholder={t("workspace.name")}
                    className="h-8 rounded-lg border border-border bg-bg-2 px-2.5 text-[12px] text-text outline-none transition-colors focus:border-border-strong"
                  />
                </label>
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={props.alanlar.length <= 1}
                    onClick={() => {
                      props.onSil(ayar.id);
                      setAyar(null);
                    }}
                    className="h-7 rounded-md px-2 text-[11px] text-bad transition-colors hover:bg-bad/10 disabled:pointer-events-none disabled:opacity-40"
                  >
                    {t("workspace.delete")}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAyar(null)}
                      className="h-7 rounded-md px-2.5 text-[11px] text-muted transition-colors hover:bg-surface-2 hover:text-text"
                    >
                      {t("action.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={!ayar.ad.trim()}
                      className="h-7 rounded-md border border-border bg-surface-2 px-2.5 text-[11px] text-text transition-colors hover:bg-surface disabled:pointer-events-none disabled:opacity-40"
                    >
                      {t("action.save")}
                    </button>
                  </div>
                </div>
              </form>
              {grup && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-2 px-2.5 py-2 text-[11px]">
                  <span className="min-w-0 truncate text-faint">
                    {t("workspace.folder")}: <span className="text-muted">{grup.ad}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      props.onGruptanCikar(ayar.id);
                      setAyar(null);
                    }}
                    className="shrink-0 text-[11px] text-muted transition-colors hover:text-text"
                  >
                    {t("workspace.removeFromGroup")}
                  </button>
                </div>
              )}
              <p className="text-[10px] leading-relaxed text-faint">{t("workspace.deleteHint")}</p>
            </div>
          </div>
        );
      })()}
    </nav>
  );
}
