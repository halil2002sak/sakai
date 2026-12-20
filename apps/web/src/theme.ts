// themes.ts - renk temalari. yerlesim degismez, yalniz degiskenler.
export type Tema = { id: string; ad: string; dark: boolean; colors: Record<string, string> };

export const TEMA_RENKLERI = [
  "bg",
  "bg-2",
  "panel",
  "panel-2",
  "panel-3",
  "line",
  "line-2",
  "text",
  "muted",
  "faint",
  "accent",
  "accent-soft",
  "ok",
  "bad",
  "warn",
  "ok-bg",
  "ok-line",
  "bad-bg",
  "bad-line",
  "danger-bg",
  "danger-solid",
  "scroll",
  "scroll-hover",
] as const;

/* Hazir temalar monocolor paletinden turetilmistir (projects/monocolor):
   - yuzeyler/metinler: black/gray/white tonlari
   - vurgu: blue/sky tonlari (accent-soft = ilgili tonun %18'i + panel, OKLab karisim)
   - durum: green/red/amber tonlari (ok-bg/bad-bg vb. ayni sekilde karisim)
   Ozel temalar (temaUret) kullanici baz renginden uretilmeye devam eder. */
const GRAPHITE: Record<string, string> = {
  bg: "#000000", // black-1
  "bg-2": "#0a0a0a", // black-2
  panel: "#141414", // black-3
  "panel-2": "#1f1f1f", // black-4
  "panel-3": "#2b2b2b", // black-5
  line: "#383838", // black-6
  "line-2": "#4d4d4d", // gray-1
  text: "#f9f9f9", // white-3
  muted: "#a3a3a3", // gray-5
  faint: "#737373", // gray-3
  accent: "#4a91f8", // blue-3
  "accent-soft": "#1e2837", // mix(blue-3 18%, black-3)
  ok: "#3bac56", // green-3
  bad: "#f05653", // red-3
  warn: "#c68206", // amber-3
  "ok-bg": "#1d291f", // mix(green-3 16%, black-3)
  "ok-line": "#2b5332", // mix(green-3 45%, black-3)
  "bad-bg": "#33201e", // mix(red-3 16%, black-3)
  "bad-line": "#6f3330", // mix(red-3 45%, black-3)
  "danger-bg": "#37211f", // mix(red-3 18%, black-3)
  "danger-solid": "#b42027", // red-2
  scroll: "#2b2b2b", // black-5
  "scroll-hover": "#4d4d4d", // gray-1
};

const SLATE: Record<string, string> = {
  bg: "#0a0a0a", // black-2
  "bg-2": "#141414", // black-3
  panel: "#1f1f1f", // black-4
  "panel-2": "#2b2b2b", // black-5
  "panel-3": "#383838", // black-6
  line: "#4d4d4d", // gray-1
  "line-2": "#5e5e5e", // gray-2
  text: "#f9f9f9", // white-3
  muted: "#bdbdbd", // gray-6
  faint: "#8a8a8a", // gray-4
  accent: "#15a0ce", // sky-3
  "accent-soft": "#26343b", // mix(sky-3 18%, black-4)
  ok: "#3bac56", // green-3
  bad: "#f05653", // red-3
  warn: "#c68206", // amber-3
  "ok-bg": "#273328", // mix(green-3 16%, black-4)
  "ok-line": "#325a38", // mix(green-3 45%, black-4)
  "bad-bg": "#3e2a28", // mix(red-3 16%, black-4)
  "bad-line": "#773b37", // mix(red-3 45%, black-4)
  "danger-bg": "#412b29", // mix(red-3 18%, black-4)
  "danger-solid": "#b42027", // red-2
  scroll: "#383838", // black-6
  "scroll-hover": "#5e5e5e", // gray-2
};

const PAPER: Record<string, string> = {
  bg: "#f6f6f6", // white-2
  "bg-2": "#f2f2f2", // white-1
  panel: "#ffffff", // white-6
  "panel-2": "#fcfcfc", // white-4
  "panel-3": "#e8e8e8", // gray-8
  line: "#d4d4d4", // gray-7
  "line-2": "#a3a3a3", // gray-5
  text: "#141414", // black-3
  muted: "#5e5e5e", // gray-2
  faint: "#737373", // gray-3
  accent: "#1a5fbe", // blue-2
  "accent-soft": "#dfecff", // mix(blue-3 18%, white-6)
  ok: "#03782e", // green-2
  bad: "#b42027", // red-2
  warn: "#875809", // amber-2
  "ok-bg": "#e2f2e4", // mix(green-3 16%, white-6)
  "ok-line": "#aedab3", // mix(green-3 45%, white-6)
  "bad-bg": "#ffe6e3", // mix(red-3 16%, white-6)
  "bad-line": "#ffb7b1", // mix(red-3 45%, white-6)
  "danger-bg": "#ffdfdc", // mix(red-3 20%, white-6)
  "danger-solid": "#b42027", // red-2
  scroll: "#bdbdbd", // gray-6
  "scroll-hover": "#a3a3a3", // gray-5
};

export const HAZIR_TEMALAR: Tema[] = [
  { id: "graphite", ad: "Graphite", dark: true, colors: GRAPHITE },
  { id: "slate", ad: "Slate", dark: true, colors: SLATE },
  { id: "paper", ad: "Paper", dark: false, colors: PAPER },
];

const HEX = /^#[0-9a-f]{6}$/i;

export function renkGecerli(v: string): boolean {
  return HEX.test(v);
}

/** eksik/bozuk renkleri graphite ile tamamlar. */
export function temaDuzelt(ham: unknown, id: string, ad: string, dark: boolean): Tema {
  const kaynak = typeof ham === "object" && ham !== null ? (ham as Record<string, unknown>) : {};
  const colors: Record<string, string> = {};
  for (const k of TEMA_RENKLERI) {
    const v = kaynak[k];
    colors[k] = typeof v === "string" && renkGecerli(v) ? v : GRAPHITE[k]!;
  }
  return { id, ad: ad.trim() || "Custom", dark, colors };
}

/** localStorage listesini okur; bozuk kayitlari atar. */
export function temalariOku(ham: unknown): Tema[] {
  if (!Array.isArray(ham)) return [];
  const out: Tema[] = [];
  for (const x of ham) {
    if (typeof x !== "object" || x === null) continue;
    const v = x as Record<string, unknown>;
    if (typeof v.id !== "string" || !v.id.startsWith("t-")) continue;
    const ad = typeof v.ad === "string" ? v.ad : "Custom";
    out.push(temaDuzelt(v.colors, v.id, ad, v.dark !== false));
  }
  return out;
}

export function temaUygula(t: Tema): void {
  const kok = document.documentElement;
  for (const k of TEMA_RENKLERI) kok.style.setProperty(`--${k}`, t.colors[k]!);
  kok.style.colorScheme = t.dark ? "dark" : "light";
}


// ---- TEMA ÜRETİMİ: bir baz renkten 8 ton (koyu→açık) + siyahtan beyaza 8 gri ton ----
type HSL = { h: number; s: number; l: number };
function hexHsl(hex: string): HSL {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return { h: 0, s: 0, l: 0 };
  const n = parseInt(m[1]!, 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0; const l = (mx + mn) / 2, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return { h, s, l };
}
function hslHex({ h, s, l }: HSL): string {
  const c = (1 - Math.abs(2 * l - 1)) * s, hp = ((h % 360) + 360) % 360 / 60, x = c * (1 - Math.abs((hp % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (hp < 1) { r = c; g = x; } else if (hp < 2) { r = x; g = c; } else if (hp < 3) { g = c; b = x; } else if (hp < 4) { g = x; b = c; } else if (hp < 5) { r = x; b = c; } else { r = c; b = x; }
  const to = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

/** Baz renkten 8 varyant (koyu → açık): [0]=en koyu, [7]=en açık. Doygunluk da hafifçe ayarlanır. */
export function tonPaleti(taban: string, n = 8): string[] {
  const { h, s } = hexHsl(taban);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1); // 0..1
    const l = 0.08 + t * 0.84; // %8 → %92
    const sat = Math.max(0.06, Math.min(0.9, s * (0.55 + 0.45 * Math.sin(Math.PI * t))));
    out.push(hslHex({ h, s: sat, l }));
  }
  return out;
}
/** Siyah → beyaz 8 gri tonu (0 = siyah, 7 = beyaz). */
export function griPalet(n = 8): string[] {
  return Array.from({ length: n }, (_, i) => { const v = Math.round((i / (n - 1)) * 255).toString(16).padStart(2, "0"); return `#${v}${v}${v}`; });
}

/** Bir baz renkten TAM tema üret: temel yüzeyler gri paletten, vurgu + durum renkleri ton paletinden. */
/** Göreli parlaklık (WCAG). */
function lum(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim()); if (!m) return 0;
  const n = parseInt(m[1]!, 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
/** İki renk arası kontrast oranı (1..21). */
export function kontrast(a: string, b: string): number { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/** Hedef kontrasta ulaşana dek tonu yönlendir (açık hedefe doğru / zeminin zıddına doğru). */
function kontrastAyarla(hex: string, zemin: string, oran: number): string {
  let cur = hex;
  for (let i = 0; i < 24; i++) {
    if (kontrast(cur, zemin) >= oran) return cur;
    const { h, s, l } = hexHsl(cur);
    const zL = hexHsl(zemin).l;
    // zemin koyuysa açığa, açıksa koyuya doğru
    const dir = zL < 0.5 ? 1 : -1;
    const nl = Math.max(0.02, Math.min(0.98, l + dir * 0.03));
    const next = hslHex({ h, s, l: nl });
    if (next === cur) break;
    cur = next;
  }
  return cur;
}

/**
 * Kurallı tema üretimi: baz renkten 8 ton (koyu→açık) + siyahtan beyaza 8 gri ton.
 * Kurallar:
 *  - Yüzeyler (bg, panel*, line*) baz rengin DÜŞÜK doygunluklu griye yakın tonları — zemin sakin.
 *  - Metinler zeminle WCAG kontrast garantili (text ≥ 12:1, muted ≥ 4.5:1, faint ≥ 3:1).
 *  - Vurgu (accent) baz rengin CANLI tonu, zeminde ≥ 3:1 kontrast; accent-soft ondan soluk.
 *  - Durum renkleri (ok/bad/warn) sabit güvenli tonlar.
 */
export function temaUret(ad: string, tabanHex: string, dark: boolean): Tema {
  const { h, s } = hexHsl(tabanHex);
  const S = Math.max(0.25, Math.min(0.95, s)); // baz rengin doygunluğu
  const tone = (l: number, k = S) => hslHex({ h, s: k, l });
  // Açıklık merdiveni (koyu 0.055 → açık 0.62); açık temada ters (zemin açık)
  const niveles = dark ? [0.055, 0.08, 0.105, 0.135, 0.17, 0.28, 0.42, 0.62] : [0.965, 0.94, 0.915, 0.885, 0.85, 0.72, 0.5, 0.2];
  const surf = (i: number) => tone(niveles[i]!, Math.min(0.12, S * 0.22)); // yüzeyler düşük doygunluk (griye yakın) → sakin zemin
  const bg = surf(0), bg2 = surf(1), panel = surf(1), panel2 = surf(2), panel3 = surf(3);
  // metin: zemine göre zıt kutup, kontrast garantili
  const text = kontrastAyarla(dark ? "#f4f4f1" : "#111112", bg, 12);
  const muted = kontrastAyarla(tone(dark ? 0.72 : 0.3, Math.min(0.18, S * 0.4)), bg, 4.5);
  const faint = kontrastAyarla(tone(dark ? 0.56 : 0.45, Math.min(0.16, S * 0.35)), bg, 3);
  // accent: canlı ton, zeminde yeterince kontrastlı
  const accentRaw = tone(dark ? 0.68 : 0.42, S);
  const accent = kontrastAyarla(accentRaw, bg, 3);
  const accentSoft = dark ? tone(0.16, S * 0.4) : tone(0.88, S * 0.35);

  const lightZ = dark ? tone(0.35, 12) : tone(0.75, 12);
  void lightZ;
  const line = dark ? tone(0.16, Math.min(0.2, S * 0.35)) : tone(0.86, Math.min(0.2, S * 0.35));
  const line2 = dark ? tone(0.24, Math.min(0.24, S * 0.45)) : tone(0.78, Math.min(0.24, S * 0.45));

  const colors: Record<string, string> = {
    bg, "bg-2": bg2, panel, "panel-2": panel2, "panel-3": panel3,
    line, "line-2": line2,
    text, muted, faint,
    accent, "accent-soft": accentSoft,
    ok: kontrastAyarla("#3fae6c", bg, 3), bad: kontrastAyarla("#e05a5a", bg, 3), warn: kontrastAyarla("#d9a530", bg, 3),
    "ok-bg": dark ? "#10241a" : "#e3f2e8", "ok-line": dark ? "#1f4a2c" : "#bfdccb",
    "bad-bg": dark ? "#2a1518" : "#f8e4e2", "bad-line": dark ? "#52242a" : "#e6c3bf",
    "danger-bg": dark ? "#2b1a1d" : "#f7e3e1", "danger-solid": kontrastAyarla("#b3261e", bg, 3),
    scroll: dark ? tone(0.3, Math.min(0.2, S * 0.4)) : tone(0.78, Math.min(0.2, S * 0.4)),
    "scroll-hover": dark ? tone(0.38, Math.min(0.22, S * 0.45)) : tone(0.7, Math.min(0.22, S * 0.45)),
  };
  return { id: `t-${Date.now().toString(36)}${Math.floor(Math.random() * 1e3).toString(36)}`, ad, dark, colors };
}

/** İşletim sistemi açık temada mı? */
export function osAcikTema(): boolean {
  try { return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches; } catch { return false; }
}
