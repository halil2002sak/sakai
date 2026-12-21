// parca.ts - duzenleme modundaki parcalar: bitisik parcalar kenar paylasir,
// acikta kalan koseler yuvarlatilir, temas eden koseler duz kalir.
import type { CSSProperties } from "react";

export type Komsu = { sol?: boolean; sag?: boolean; ust?: boolean; alt?: boolean };

/** Border radius for a part: exposed corners rounded, touching corners square. */
export function parcaKose(k: Komsu, r = 10): string {
  const tl = !k.sol && !k.ust ? r : 0;
  const tr = !k.sag && !k.ust ? r : 0;
  const br = !k.sag && !k.alt ? r : 0;
  const bl = !k.sol && !k.alt ? r : 0;
  return `${tl}px ${tr}px ${br}px ${bl}px`;
}

/** Inline style for flex layouts: adjacent parts overlap their 1px border. */
export function parcaStil(k: Komsu, r = 10): CSSProperties {
  const stil: CSSProperties = { borderRadius: parcaKose(k, r) };
  if (k.sol) stil.marginLeft = -1;
  if (k.ust) stil.marginTop = -1;
  return stil;
}
