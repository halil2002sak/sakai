// terminal-sessions.ts - terminal paneleri arasinda sekme (oturum) tasimak icin ortak bellek ici depo.
export type TermOturum = { id: string; shell: string; nesil: number };
export type TermDurum = { oturumlar: TermOturum[]; aktifId: string };

const store = new Map<string, TermDurum>();
const dinleyiciler = new Set<() => void>();
let sayac = 0;

export function yeniTermOturumId(): string {
  sayac += 1;
  return `term-${Date.now().toString(36)}-${sayac}`;
}

function bildir() {
  for (const d of dinleyiciler) d();
}

export function terminalAbone(dinle: () => void): () => void {
  dinleyiciler.add(dinle);
  return () => {
    dinleyiciler.delete(dinle);
  };
}

export function terminalDurumAl(key: string, shell: string): TermDurum {
  const varOlan = store.get(key);
  if (varOlan) return varOlan;
  const ilk: TermOturum = { id: yeniTermOturumId(), shell, nesil: 0 };
  const durum: TermDurum = { oturumlar: [ilk], aktifId: ilk.id };
  store.set(key, durum);
  return durum;
}

export function terminalDurumYaz(key: string, durum: TermDurum): void {
  store.set(key, durum);
  bildir();
}

export function terminalTasi(kaynakKey: string, hedefKey: string, oturumId: string): boolean {
  if (kaynakKey === hedefKey) return false;
  const kaynak = store.get(kaynakKey);
  const hedef = store.get(hedefKey);
  if (!kaynak || !hedef) return false;
  const idx = kaynak.oturumlar.findIndex((o) => o.id === oturumId);
  if (idx < 0 || hedef.oturumlar.some((o) => o.id === oturumId)) return false;
  const oturum = kaynak.oturumlar[idx]!;
  let kalan = kaynak.oturumlar.filter((o) => o.id !== oturumId);
  let kaynakAktif = kaynak.aktifId;
  if (!kalan.length) {
    const yeni: TermOturum = { id: yeniTermOturumId(), shell: oturum.shell, nesil: 0 };
    kalan = [yeni];
    kaynakAktif = yeni.id;
  } else if (kaynakAktif === oturumId) {
    kaynakAktif = kalan[Math.min(idx, kalan.length - 1)]!.id;
  }
  store.set(kaynakKey, { oturumlar: kalan, aktifId: kaynakAktif });
  store.set(hedefKey, { oturumlar: [...hedef.oturumlar, oturum], aktifId: oturum.id });
  bildir();
  return true;
}
