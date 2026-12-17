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

const GRAPHITE: Record<string, string> = {
  bg: "#050505",
  "bg-2": "#0a0a0b",
  panel: "#0c0c0e",
  "panel-2": "#111114",
  "panel-3": "#17171b",
  line: "#1e1e22",
  "line-2": "#2a2a30",
  text: "#ececef",
  muted: "#8b8b93",
  faint: "#5f5f68",
  accent: "#b9b9c2",
  "accent-soft": "#2a2a33",
  ok: "#6fd08c",
  bad: "#ff7b72",
  warn: "#e3b341",
  "ok-bg": "#12241a",
  "ok-line": "#24452f",
  "bad-bg": "#241315",
  "bad-line": "#4a2027",
  "danger-bg": "#2a1a1c",
  "danger-solid": "#8a2424",
  scroll: "#272d36",
  "scroll-hover": "#333a45",
};

const SLATE: Record<string, string> = {
  bg: "#080a0e",
  "bg-2": "#0b0e13",
  panel: "#0d1117",
  "panel-2": "#121821",
  "panel-3": "#18202b",
  line: "#1d2634",
  "line-2": "#2a3648",
  text: "#e6ebf3",
  muted: "#93a0b4",
  faint: "#647184",
  accent: "#a9bcd8",
  "accent-soft": "#243044",
  ok: "#6fd08c",
  bad: "#ff8a80",
  warn: "#e3b341",
  "ok-bg": "#12241a",
  "ok-line": "#24452f",
  "bad-bg": "#2a1518",
  "bad-line": "#52242a",
  "danger-bg": "#2b1a1d",
  "danger-solid": "#8a2424",
  scroll: "#2a3546",
  "scroll-hover": "#38475d",
};

const PAPER: Record<string, string> = {
  bg: "#f3f3ef",
  "bg-2": "#ecece6",
  panel: "#fbfbf8",
  "panel-2": "#f6f6f1",
  "panel-3": "#eaeae3",
  line: "#deded4",
  "line-2": "#c9c9be",
  text: "#1b1b19",
  muted: "#5c5c55",
  faint: "#8a8a80",
  accent: "#2b2b27",
  "accent-soft": "#e2e2d8",
  ok: "#2f7d4a",
  bad: "#b3261e",
  warn: "#8a6100",
  "ok-bg": "#e3f2e8",
  "ok-line": "#bfdccb",
  "bad-bg": "#f8e4e2",
  "bad-line": "#e6c3bf",
  "danger-bg": "#f7e3e1",
  "danger-solid": "#b3261e",
  scroll: "#c9c9be",
  "scroll-hover": "#b5b5a8",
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
export function temaUret(ad: string, tabanHex: string, dark: boolean): Tema {
  const g = griPalet(8);            // g0 siyah ... g7 beyaz
  const t = tonPaleti(tabanHex, 8); // t0 koyu ... t7 açık
  const G = (i: number) => (dark ? g[i]! : g[7 - i]!); // koyu temada değer = i, açıkta ters
  const tOn = (i: number) => (dark ? t[i]! : t[7 - i]!);
  const colors: Record<string, string> = {
    bg: G(0), "bg-2": G(1), panel: G(1), "panel-2": G(2), "panel-3": G(3),
    line: G(2), "line-2": G(4),
    text: dark ? g[7]! : g[0]!, muted: dark ? g[4]! : g[3]!, faint: dark ? g[3]! : g[4]!,
    accent: tOn(6), "accent-soft": dark ? t[1]! : t[6]!,
    ok: "#3fae6c", bad: "#e05a5a", warn: "#d9a530",
    "ok-bg": dark ? "#10241a" : "#e3f2e8", "ok-line": dark ? "#1f4a2c" : "#bfdccb",
    "bad-bg": dark ? "#2a1518" : "#f8e4e2", "bad-line": dark ? "#52242a" : "#e6c3bf",
    "danger-bg": dark ? "#2b1a1d" : "#f7e3e1", "danger-solid": dark ? "#8a2424" : "#b3261e",
    scroll: G(4), "scroll-hover": G(5),
  };
  return { id: `t-${Date.now().toString(36)}${Math.floor(Math.random() * 1e3).toString(36)}`, ad, dark, colors };
}

/** İşletim sistemi açık temada mı? */
export function osAcikTema(): boolean {
  try { return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: light)").matches; } catch { return false; }
}
