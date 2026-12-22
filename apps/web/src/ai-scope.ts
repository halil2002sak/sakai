// ai-scope.ts - AI araclarinin kapsami: yalniz odakli calisma alani + odakli workbench + paneleri.
export type AiKapsamPane = { id: string; tur: string };

export type AiKapsam = {
  workspaceId: string;
  workspaceAd: string;
  workbenchId: string;
  panes: AiKapsamPane[];
  focusedPaneId?: string;
};

let kapsam: AiKapsam = { workspaceId: "", workspaceAd: "", workbenchId: "", panes: [] };

export function aiKapsamAyarla(k: AiKapsam): void {
  const ayniWorkbench = kapsam.workbenchId === k.workbenchId;
  const oncekiOdak = ayniWorkbench && kapsam.focusedPaneId && k.panes.some((p) => p.id === kapsam.focusedPaneId)
    ? kapsam.focusedPaneId
    : k.focusedPaneId;
  kapsam = {
    workspaceId: k.workspaceId,
    workspaceAd: k.workspaceAd,
    workbenchId: k.workbenchId,
    panes: k.panes.map((p) => ({ id: p.id, tur: p.tur })),
    ...(oncekiOdak ? { focusedPaneId: oncekiOdak } : {}),
  };
}

export function aiKapsamOdakAyarla(focusedPaneId: string): void {
  if (kapsam.focusedPaneId === focusedPaneId) return;
  kapsam = { ...kapsam, focusedPaneId };
}

export function aiKapsamAl(): AiKapsam {
  return kapsam;
}
