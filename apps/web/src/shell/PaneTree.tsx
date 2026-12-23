import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { clampRatio } from "../state/tree";
import { shellStore } from "../state/shellStore";
import type { PaneNode } from "../state/types";
import { PaneView } from "./Pane";

export function PaneTree(props: {
  workspaceId: string;
  tabId: string;
  node: PaneNode;
  canClosePane?: boolean;
}) {
  const { workspaceId, tabId, node, canClosePane = false } = props;
  if (node.type === "leaf") {
    return (
      <PaneView
        workspaceId={workspaceId}
        tabId={tabId}
        pane={node.pane}
        canClosePane={canClosePane}
      />
    );
  }
  return <SplitView workspaceId={workspaceId} tabId={tabId} node={node} path={[]} />;
}

function SplitView(props: {
  workspaceId: string;
  tabId: string;
  node: Extract<PaneNode, { type: "split" }>;
  path: number[];
}) {
  const { workspaceId, tabId, node, path } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const ratio = node.ratio;

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const total = node.direction === "row" ? rect.width : rect.height;
    const start = node.direction === "row" ? event.clientX : event.clientY;
    const startRatio = ratio;
    const move = (ev: PointerEvent) => {
      const current = node.direction === "row" ? ev.clientX : ev.clientY;
      const next = clampRatio(startRatio + (current - start) / total);
      shellStore.setRatio(workspaceId, tabId, path, next);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="pane-split" data-direction={node.direction} ref={containerRef}>
      <div style={{ display: "flex", minWidth: 0, minHeight: 0, flex: `${ratio} 1 0%`, overflow: "hidden" }}>
        {node.a.type === "leaf" ? (
          <PaneTree workspaceId={workspaceId} tabId={tabId} node={node.a} canClosePane />
        ) : (
          <SplitView workspaceId={workspaceId} tabId={tabId} node={node.a} path={[...path, 0]} />
        )}
      </div>
      <div className="pane-divider" onPointerDown={startDrag} />
      <div style={{ display: "flex", minWidth: 0, minHeight: 0, flex: `${1 - ratio} 1 0%`, overflow: "hidden" }}>
        {node.b.type === "leaf" ? (
          <PaneTree workspaceId={workspaceId} tabId={tabId} node={node.b} canClosePane />
        ) : (
          <SplitView workspaceId={workspaceId} tabId={tabId} node={node.b} path={[...path, 1]} />
        )}
      </div>
    </div>
  );
}
