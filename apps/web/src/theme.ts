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
