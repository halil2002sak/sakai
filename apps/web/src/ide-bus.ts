// ide-bus.ts - AI Chat ile IDE arasinda kuyrukli olay yolu (IDE kapaliyken de kaybolmaz).

export type IdeOlay =
  | { id: string; tip: "open"; path?: string; line?: number }
  | { id: string; tip: "command"; command: string }
  | { id: string; tip: "refresh" };

export type IdeOlayGirdi =
  | { tip: "open"; path?: string; line?: number }
  | { tip: "command"; command: string }
  | { tip: "refresh" };

let kuyruk: IdeOlay[] = [];
const islenen = new Set<string>();

export function ideOlayGonder(olay: IdeOlayGirdi): void {
  const tam = { ...olay, id: `ide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` } as IdeOlay;
  kuyruk.push(tam);
  window.dispatchEvent(new CustomEvent<IdeOlay>("sakai:ide-event", { detail: tam }));
}

export function ideKuyrukAl(): IdeOlay[] {
  return [...kuyruk];
}

export function ideIslendiMi(id: string): boolean {
  return islenen.has(id);
}

export function ideIslendi(id: string): void {
  islenen.add(id);
  kuyruk = kuyruk.filter((o) => o.id !== id);
  if (islenen.size > 300) {
    const ilk = islenen.values().next().value;
    if (ilk) islenen.delete(ilk);
  }
}
