// overlay-layer.ts - DOM ust katmanlari (menu/modal) acikken native tarayici gorunumunu gizlemek icin ortak durum.
const katmanlar = new Set<string>();

export function ustKatmanAyarla(id: string, acik: boolean): void {
  if (acik) katmanlar.add(id);
  else katmanlar.delete(id);
  window.dispatchEvent(new CustomEvent("sakai:ust-katman", { detail: katmanlar.size > 0 }));
}

export function ustKatmanVarMi(): boolean {
  return katmanlar.size > 0;
}
