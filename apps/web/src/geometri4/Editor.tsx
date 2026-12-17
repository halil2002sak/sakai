// geometri4/Editor.tsx - editor: Excalidraw (MIT, gomulebilir) — ilk deneme
import { Excalidraw } from "@excalidraw/excalidraw";

export function Editor(_props: { t?: (k: string) => string }) {
  return (
    <div className="geo-edit" style={{ position: "relative", flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
        <Excalidraw />
      </div>
    </div>
  );
}

export default Editor;
