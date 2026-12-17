// geometri4/Editor.tsx - vektor editor: SVG-Edit cekirdegi (@svgedit/svgcanvas, MIT) gomlu — bezier, dugum, boolean, katman
import { useEffect, useRef } from "react";
import SvgCanvas from "@svgedit/svgcanvas";

type Ctx = { destroy?: () => void };

export function Editor(_props: { t?: (k: string) => string }) {
  const kapsayiciRef = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<Ctx | null>(null);

  useEffect(() => {
    const kap = kapsayiciRef.current;
    if (!kap) return;
    // temiz baslangic
    kap.innerHTML = "";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("id", "svgcontent");
    svg.setAttribute("width", "1024");
    svg.setAttribute("height", "1024");
    svg.setAttribute("viewBox", "0 0 1024 1024");
    kap.appendChild(svg);
    try {
      const cv = new SvgCanvas(kap, {
        initFill: { color: "4a7fc0", opacity: 1 },
        initStroke: { color: "1b1b19", opacity: 1, width: 2 },
        text: { stroke_width: 0, font_size: 24, font_family: "sans-serif" },
        initOpacity: 1,
        dimensions: [1024, 1024],
        baseUnit: "px",
        initTool: "select",
        selectNew: true,
      } as never);
      cvRef.current = cv as unknown as Ctx;
    } catch (e) {
      console.error("svgcanvas init", e);
    }
    return () => {
      try { cvRef.current?.destroy?.(); } catch { /* */ }
      cvRef.current = null;
    };
  }, []);

  return (
    <div className="geo-edit" style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column", background: "var(--bg)" }}>
      <div className="geo-svgcanvas-kabcuk" style={{ position: "relative", flex: 1, minHeight: 0, overflow: "auto" }}>
        <div ref={kapsayiciRef} style={{ width: "100%", height: "100%" }} />
      </div>
    </div>
  );
}

export default Editor;
