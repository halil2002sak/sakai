// workbench.tsx - bos pencere + serbest yerlestirilebilir paneller (pencere icinde pencere).
// Normal modda paneller kullanilir; duzenleme modunda basliktan suruklenir, koseden boyutlanir.
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { useRef, useState } from "react";
import {
  Button,
  IconButton,
  LayoutGridIcon,
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
  PlusIcon,
  Text,
  XIcon,
} from "monocolor/react";
import { PANEL_BOYUT, UST_YUKSEKLIK, panolariDose, sinirlaPanel, type Panel, type PanelKind } from "./canvas-state";
import { PencereKontrol } from "./shell/PencereKontrol";
import { Wordmark } from "./icons";

export type EkleOge = { kind: PanelKind; ad: string; ikon: ReactNode };

function EkleMenu(props: {
  ogeler: EkleOge[];
  onEkle: (kind: PanelKind) => void;
  t: (k: string) => string;
  trigger: ReactNode;
}) {
  const [acik, setAcik] = useState(false);
  return (
    <Menu open={acik} onOpenChange={setAcik}>
      <MenuTrigger asChild>{props.trigger}</MenuTrigger>
      <MenuContent align="start" side="bottom" className="w-48">
        <MenuLabel>{props.t("canvas.add")}</MenuLabel>
        {props.ogeler.map((o) => (
          <MenuItem key={o.kind} icon={o.ikon} onSelect={() => props.onEkle(o.kind)}>
            {o.ad}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

function PanelFrame(props: {
  p: Panel;
  duzenleme: boolean;
  secili: boolean;
  baslik: string;
  ikon: ReactNode;
  t: (k: string) => string;
  onChange: (next: Panel) => void;
  onSecili: () => void;
  onOne: () => void;
  onKaldir: () => void;
  onDuzenleme: (v: boolean) => void;
  children: ReactNode;
}) {
  const { p, duzenleme } = props;
  const surukRef = useRef<{ tip: "tasima" | "boyut"; basX: number; basY: number; p: Panel } | null>(null);

  function basla(e: ReactPointerEvent<HTMLElement>, tip: "tasima" | "boyut") {
    if (!duzenleme) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    props.onSecili();
    surukRef.current = { tip, basX: e.clientX, basY: e.clientY, p };
  }

  function git(e: ReactPointerEvent<HTMLElement>) {
    const s = surukRef.current;
    if (!s) return;
    const dx = e.clientX - s.basX;
    const dy = e.clientY - s.basY;
    if (s.tip === "tasima") {
      props.onChange(sinirlaPanel({ ...s.p, x: s.p.x + dx, y: s.p.y + dy }));
      return;
    }
    const alanW = Math.max(320, window.innerWidth);
    const alanH = Math.max(240, window.innerHeight - UST_YUKSEKLIK);
    const b = PANEL_BOYUT[s.p.kind];
    const w = Math.max(b.minW, Math.min(alanW - s.p.x, s.p.w + dx));
    const h = Math.max(b.minH, Math.min(alanH - s.p.y, s.p.h + dy));
    props.onChange({ ...s.p, w, h });
  }

  function bitir(e: ReactPointerEvent<HTMLElement>) {
    surukRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* */
    }
  }

  return (
    <div
      className={`absolute flex flex-col overflow-hidden rounded-lg border bg-bg ${
        props.secili && duzenleme ? "border-accent" : "border-border"
      }`}
      style={{ left: p.x, top: p.y, width: p.w, height: p.h, zIndex: p.z }}
      onPointerDownCapture={!duzenleme ? props.onOne : undefined}
      onPointerDown={duzenleme ? (e) => basla(e, "tasima") : undefined}
      onPointerMove={duzenleme ? git : undefined}
      onPointerUp={duzenleme ? bitir : undefined}
      onPointerCancel={duzenleme ? bitir : undefined}
    >
      <div
        className={`flex h-7 shrink-0 items-center gap-1.5 border-b border-border px-2 text-[11px] text-muted ${
          duzenleme ? "cursor-move bg-surface" : "bg-surface/60"
        }`}
        onDoubleClick={() => {
          if (!duzenleme) props.onDuzenleme(true);
        }}
      >
        <span className="shrink-0 text-faint">{props.ikon}</span>
        <span className="min-w-0 flex-1 truncate">{props.baslik}</span>
        {duzenleme && (
          <IconButton
            label={props.t("action.close")}
            size="sm"
            variant="ghost"
            className="size-5 rounded-md hover:bg-red-1/30 hover:text-red-3"
            onClick={(e) => {
              e.stopPropagation();
              props.onKaldir();
            }}
          >
            <XIcon size={11} />
          </IconButton>
        )}
      </div>
      <div
        className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-bg ${
          duzenleme ? "pointer-events-none select-none opacity-90" : ""
        }`}
      >
        {props.children}
      </div>
      {duzenleme && (
        <div
          className="absolute bottom-0 right-0 z-30 grid size-4 cursor-nwse-resize place-items-end p-0.5"
          onPointerDown={(e) => basla(e, "boyut")}
        >
          <span className="size-2 border-b-2 border-r-2 border-accent" />
        </div>
      )}
    </div>
  );
}

export function Workbench(props: {
  t: (k: string) => string;
  panolar: Panel[];
  duzenleme: boolean;
  seciliId: string | null;
  ekleOgeleri: EkleOge[];
  panelBaslik: (p: Panel) => string;
  panelIkon: (p: Panel) => ReactNode;
  panelIcerik: (p: Panel) => ReactNode;
  onPanolar: (next: Panel[]) => void;
  onDuzenleme: (v: boolean) => void;
  onSecili: (id: string | null) => void;
  onEkle: (kind: PanelKind) => void;
}) {
  const { t, panolar, duzenleme } = props;
  const [logoAcik, setLogoAcik] = useState(false);

  function panelDegis(next: Panel) {
    props.onPanolar(panolar.map((p) => (p.id === next.id ? next : p)));
  }
  function panelOne(id: string) {
    const enUst = Math.max(0, ...panolar.map((p) => p.z));
    const p = panolar.find((x) => x.id === id);
    if (!p) return;
    if (p.z < enUst) props.onPanolar(panolar.map((x) => (x.id === id ? { ...x, z: enUst + 1 } : x)));
  }
  function panelKaldir(id: string) {
    props.onPanolar(panolar.filter((p) => p.id !== id));
    if (props.seciliId === id) props.onSecili(null);
  }
  function dose() {
    props.onPanolar(panolariDose(panolar));
  }

  const ekleMenu = (trigger: ReactNode) => (
    <EkleMenu ogeler={props.ekleOgeleri} onEkle={props.onEkle} t={t} trigger={trigger} />
  );

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-bg text-text">
      {/* bos pencere basligi: solda logo, ortada (yalniz duzenleme modunda) arac cubugu, sagda pencere kontrolleri */}
      <header className="relative z-50 flex h-9 shrink-0 items-center justify-between px-2 [-webkit-app-region:drag]">
        <Menu open={logoAcik} onOpenChange={setLogoAcik}>
          <MenuTrigger asChild>
            <button
              type="button"
              className="flex items-center rounded-md px-1.5 py-1 text-text transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [-webkit-app-region:no-drag]"
              title={t("home.title")}
            >
              <Wordmark width={80} />
            </button>
          </MenuTrigger>
          <MenuContent align="start" side="bottom" className="w-52">
            <MenuLabel>{t("canvas.add")}</MenuLabel>
            {props.ekleOgeleri.map((o) => (
              <MenuItem key={o.kind} icon={o.ikon} onSelect={() => props.onEkle(o.kind)}>
                {o.ad}
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onSelect={() => props.onDuzenleme(!duzenleme)}>
              {duzenleme ? t("canvas.done") : t("canvas.edit")}
            </MenuItem>
            {panolar.length > 0 && <MenuItem onSelect={dose}>{t("canvas.tile")}</MenuItem>}
            {panolar.length > 0 && (
              <MenuItem
                className="text-red-3 hover:text-red-3"
                onSelect={() => {
                  props.onPanolar([]);
                  props.onSecili(null);
                }}
              >
                {t("canvas.clear")}
              </MenuItem>
            )}
          </MenuContent>
        </Menu>

        {duzenleme && (
          <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 rounded-lg border border-border bg-surface px-1.5 py-0.5 [-webkit-app-region:no-drag]">
            <Text as="span" size="2xs" tone="faint" className="hidden px-1.5 sm:block">
              {t("canvas.editing")}
            </Text>
            {ekleMenu(
              <Button variant="ghost" size="sm" className="h-6 gap-1 px-2 text-[11px] font-normal text-muted hover:text-text">
                <PlusIcon size="xs" />
                <span>{t("canvas.add")}</span>
              </Button>,
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-6 gap-1 px-2 text-[11px] font-normal text-muted hover:text-text"
              disabled={!panolar.length}
              onClick={dose}
            >
              <LayoutGridIcon size="xs" />
              <span>{t("canvas.tile")}</span>
            </Button>
            <Button variant="secondary" size="sm" className="h-6 px-2 text-[11px]" onClick={() => props.onDuzenleme(false)}>
              {t("canvas.done")}
            </Button>
          </div>
        )}

        <div className="ml-auto flex items-center [-webkit-app-region:no-drag]">
          <PencereKontrol t={t} />
        </div>
      </header>

      {/* bos tuval */}
      <div
        className="relative min-h-0 flex-1 overflow-hidden bg-bg"
        onPointerDown={(e) => {
          if (duzenleme && e.target === e.currentTarget) props.onSecili(null);
        }}
      >
        {panolar.map((p) => (
          <PanelFrame
            key={p.id}
            p={p}
            duzenleme={duzenleme}
            secili={props.seciliId === p.id}
            baslik={props.panelBaslik(p)}
            ikon={props.panelIkon(p)}
            t={t}
            onChange={panelDegis}
            onSecili={() => props.onSecili(p.id)}
            onOne={() => panelOne(p.id)}
            onKaldir={() => panelKaldir(p.id)}
            onDuzenleme={props.onDuzenleme}
          >
            {props.panelIcerik(p)}
          </PanelFrame>
        ))}

        {panolar.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
            <Text as="p" size="xs" tone="faint">
              {t("canvas.empty")}
            </Text>
            {ekleMenu(
              <Button variant="outline" size="sm" className="h-7 gap-1.5 text-[11px]">
                <PlusIcon size="xs" />
                <span>{t("canvas.add")}</span>
              </Button>,
            )}
          </div>
        )}
      </div>
    </div>
  );
}
