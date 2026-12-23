import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Circle, Download, Square, Trash2, Type } from "lucide-react";
import { Button, Input } from "../design/primitives";
import { useSettings } from "../state/settings";
import type { AppProps } from "./types";

type Shape =
  | { id: string; kind: "rect"; x: number; y: number; w: number; h: number; fill: string }
  | { id: string; kind: "ellipse"; x: number; y: number; w: number; h: number; fill: string }
  | { id: string; kind: "text"; x: number; y: number; text: string; fill: string; size: number };

const CANVAS = { width: 720, height: 460 };

function newId(): string {
  return `sh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
}

function shapeSvg(shape: Shape) {
  if (shape.kind === "rect") {
    return <rect key={shape.id} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={6} fill={shape.fill} />;
  }
  if (shape.kind === "ellipse") {
    return (
      <ellipse
        key={shape.id}
        cx={shape.x + shape.w / 2}
        cy={shape.y + shape.h / 2}
        rx={shape.w / 2}
        ry={shape.h / 2}
        fill={shape.fill}
      />
    );
  }
  return (
    <text key={shape.id} x={shape.x} y={shape.y} fill={shape.fill} fontSize={shape.size} fontFamily="Inter, sans-serif">
      {shape.text}
    </text>
  );
}

export function StudioApp(_props: AppProps) {
  const { t } = useSettings();
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fill, setFill] = useState("#7aa7e6");
  const dragRef = useRef<{ id: string; startX: number; startY: number; x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const selected = shapes.find((shape) => shape.id === selectedId) ?? null;

  const addRect = () => {
    const shape: Shape = { id: newId(), kind: "rect", x: 120, y: 100, w: 160, h: 100, fill };
    setShapes((current) => [...current, shape]);
    setSelectedId(shape.id);
  };
  const addEllipse = () => {
    const shape: Shape = { id: newId(), kind: "ellipse", x: 300, y: 140, w: 120, h: 120, fill };
    setShapes((current) => [...current, shape]);
    setSelectedId(shape.id);
  };
  const addText = () => {
    const shape: Shape = { id: newId(), kind: "text", x: 180, y: 280, text: "Sakai", fill, size: 32 };
    setShapes((current) => [...current, shape]);
    setSelectedId(shape.id);
  };
  const removeSelected = () => {
    if (!selectedId) return;
    setShapes((current) => current.filter((shape) => shape.id !== selectedId));
    setSelectedId(null);
  };

  const startDrag = (event: ReactPointerEvent<SVGElement>, shape: Shape) => {
    event.stopPropagation();
    setSelectedId(shape.id);
    dragRef.current = { id: shape.id, startX: event.clientX, startY: event.clientY, x: shape.x, y: shape.y };
    const move = (ev: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = ev.clientX - drag.startX;
      const dy = ev.clientY - drag.startY;
      setShapes((current) =>
        current.map((item) => (item.id === drag.id ? { ...item, x: drag.x + dx, y: drag.y + dy } : item)),
      );
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const exportSvg = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const body = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([body], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "sakai-studio.svg";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const outline = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === "text") {
      return { x: selected.x - 4, y: selected.y - selected.size, w: selected.text.length * selected.size * 0.58 + 8, h: selected.size + 8 };
    }
    return { x: selected.x, y: selected.y, w: selected.w, h: selected.h };
  }, [selected]);

  return (
    <div className="studio-app">
      <div className="studio-toolbar">
        <Button size="sm" icon={<Square size={12} />} onClick={addRect}>
          {t("studio.rect")}
        </Button>
        <Button size="sm" icon={<Circle size={12} />} onClick={addEllipse}>
          {t("studio.ellipse")}
        </Button>
        <Button size="sm" icon={<Type size={12} />} onClick={addText}>
          {t("studio.text")}
        </Button>
        <span className="statusbar__sep" />
        <label className="capture-toggle">
          <input type="color" value={fill} onChange={(event) => setFill(event.target.value)} />
          {t("studio.fill")}
        </label>
        <span style={{ flex: 1 }} />
        <Button size="sm" variant="ghost" icon={<Trash2 size={12} />} disabled={!selectedId} onClick={removeSelected}>
          {t("files.delete")}
        </Button>
        <Button size="sm" variant="primary" icon={<Download size={12} />} disabled={shapes.length === 0} onClick={exportSvg}>
          {t("studio.export")}
        </Button>
      </div>

      <div className="studio-main">
        <div className="studio-canvas-wrap">
          <svg
            ref={svgRef}
            className="studio-canvas"
            width={CANVAS.width}
            height={CANVAS.height}
            viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}
            xmlns="http://www.w3.org/2000/svg"
            onPointerDown={() => setSelectedId(null)}
          >
            <rect width={CANVAS.width} height={CANVAS.height} fill="var(--bg-2)" />
            {shapes.map((shape) => (
              <g key={shape.id} onPointerDown={(event) => startDrag(event, shape)} style={{ cursor: "move" }}>
                {shapeSvg(shape)}
              </g>
            ))}
            {outline && (
              <rect
                x={outline.x}
                y={outline.y}
                width={outline.w}
                height={outline.h}
                fill="none"
                stroke="var(--accent)"
                strokeDasharray="5 4"
                strokeWidth={1.5}
                pointerEvents="none"
              />
            )}
          </svg>
        </div>

        <aside className="studio-side">
          <div className="section-label">{t("studio.layers")}</div>
          {shapes.length === 0 ? (
            <div className="files-empty">{t("studio.empty")}</div>
          ) : (
            shapes.map((shape) => (
              <button
                key={shape.id}
                type="button"
                className="files-item"
                data-active={shape.id === selectedId ? "true" : undefined}
                onClick={() => setSelectedId(shape.id)}
              >
                {shape.kind === "rect" ? <Square size={12} /> : shape.kind === "ellipse" ? <Circle size={12} /> : <Type size={12} />}
                <span>{shape.kind === "text" ? shape.text : shape.kind}</span>
              </button>
            ))
          )}
          {selected && (
            <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="section-label">{t("studio.properties")}</div>
              <label className="capture-field">
                <span className="capture-field__label">X / Y</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <Input
                    type="number"
                    value={Math.round(selected.x)}
                    onChange={(event) =>
                      setShapes((current) =>
                        current.map((item) => (item.id === selected.id ? { ...item, x: Number(event.target.value) } : item)),
                      )
                    }
                  />
                  <Input
                    type="number"
                    value={Math.round(selected.y)}
                    onChange={(event) =>
                      setShapes((current) =>
                        current.map((item) => (item.id === selected.id ? { ...item, y: Number(event.target.value) } : item)),
                      )
                    }
                  />
                </div>
              </label>
              {selected.kind === "text" && (
                <label className="capture-field">
                  <span className="capture-field__label">{t("studio.text")}</span>
                  <Input
                    value={selected.text}
                    onChange={(event) =>
                      setShapes((current) =>
                        current.map((item) =>
                          item.id === selected.id && item.kind === "text" ? { ...item, text: event.target.value } : item,
                        ),
                      )
                    }
                  />
                </label>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
