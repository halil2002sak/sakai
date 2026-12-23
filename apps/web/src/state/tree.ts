import type { Pane, PaneNode, SplitDirection } from "./types";

export function findPane(node: PaneNode, paneId: string): Pane | null {
  if (node.type === "leaf") return node.pane.id === paneId ? node.pane : null;
  return findPane(node.a, paneId) ?? findPane(node.b, paneId);
}

export function mapPane(node: PaneNode, paneId: string, update: (pane: Pane) => Pane): PaneNode {
  if (node.type === "leaf") {
    return node.pane.id === paneId ? { type: "leaf", pane: update(node.pane) } : node;
  }
  const a = mapPane(node.a, paneId, update);
  const b = mapPane(node.b, paneId, update);
  if (a === node.a && b === node.b) return node;
  return { ...node, a, b };
}

export function splitPaneNode(
  node: PaneNode,
  targetPaneId: string,
  direction: SplitDirection,
  newPane: Pane,
): PaneNode {
  if (node.type === "leaf") {
    if (node.pane.id !== targetPaneId) return node;
    return {
      type: "split",
      direction,
      ratio: 0.5,
      a: node,
      b: { type: "leaf", pane: newPane },
    };
  }
  const a = splitPaneNode(node.a, targetPaneId, direction, newPane);
  const b = splitPaneNode(node.b, targetPaneId, direction, newPane);
  if (a === node.a && b === node.b) return node;
  return { ...node, a, b };
}

export function removePaneNode(node: PaneNode, paneId: string): PaneNode | null {
  if (node.type === "leaf") return node.pane.id === paneId ? null : node;
  const a = removePaneNode(node.a, paneId);
  const b = removePaneNode(node.b, paneId);
  if (!a) return b;
  if (!b) return a;
  if (a === node.a && b === node.b) return node;
  return { ...node, a, b };
}

export function setSplitRatio(node: PaneNode, path: number[], ratio: number): PaneNode {
  if (node.type === "leaf" || path.length === 0) return node;
  const [head, ...rest] = path;
  if (rest.length === 0) {
    return { ...node, ratio: clampRatio(ratio) };
  }
  if (head === 0) return { ...node, a: setSplitRatio(node.a, rest, ratio) };
  return { ...node, b: setSplitRatio(node.b, rest, ratio) };
}

export function clampRatio(ratio: number): number {
  return Math.min(0.85, Math.max(0.15, ratio));
}

export function listPanes(node: PaneNode): Pane[] {
  if (node.type === "leaf") return [node.pane];
  return [...listPanes(node.a), ...listPanes(node.b)];
}

export function firstPane(node: PaneNode): Pane {
  return node.type === "leaf" ? node.pane : firstPane(node.a);
}
