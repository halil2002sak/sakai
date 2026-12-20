// monaco.ts - Monaco Editor'u yerel AMD paketinden (/monaco/vs) yukler, sakai temasini uygular.
import type * as Monaco from "monaco-editor";

type MonacoApi = typeof Monaco;

let yukleme: Promise<MonacoApi> | null = null;

/** /monaco/vs/loader.js + vs/editor/editor.main'i yukler; tek seferlik (promise cache). */
export function monacoYukle(): Promise<MonacoApi> {
  if (yukleme) return yukleme;
  yukleme = new Promise((resolve, reject) => {
    const w = window as unknown as {
      require?: { config: (o: unknown) => void } & ((deps: string[], cb: () => void, err?: (e: unknown) => void) => void);
      monaco?: MonacoApi;
    };
    const baslat = () => {
      const req = w.require;
      if (!req) {
        reject(new Error("Monaco require yok"));
        return;
      }
      req.config({ paths: { vs: "/monaco/vs" } });
      req(
        ["vs/editor/editor.main"],
        () => {
          if (w.monaco) {
            monacoAyarla(w.monaco);
            resolve(w.monaco);
          } else reject(new Error("Monaco yuklenemedi"));
        },
        (e) => reject(e instanceof Error ? e : new Error("Monaco yuklenemedi")),
      );
    };
    if (w.require && typeof w.require === "function") {
      baslat();
      return;
    }
    const s = document.createElement("script");
    s.src = "/monaco/vs/loader.js";
    s.async = true;
    s.onload = baslat;
    s.onerror = () => reject(new Error("Monaco loader yuklenemedi"));
    document.head.appendChild(s);
  });
  return yukleme;
}

/** CSS degiskenini #rrggbb'e normalize eder (Monaco colors haritasi # ister). */
const HEX = (v: string, yedek: string) => {
  const t = v.trim();
  if (/^#[0-9a-f]{6}$/i.test(t)) return t.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(t)) return "#" + t.slice(1).split("").map((c) => c + c).join("").toLowerCase();
  const y = yedek.trim();
  return /^#[0-9a-f]{6}$/i.test(y) ? y.toLowerCase() : "#000000";
};
/** Monaco token kurallari foreground icin # olmadan ister. */
const H = (c: string) => c.replace(/^#/, "");

/** Sakai tema degiskenlerinden Monaco temasi uretir ve uygular (koyu/acik + ozel temalar). */
export function monacoTema(m: MonacoApi): string {
  const cs = getComputedStyle(document.documentElement);
  const v = (ad: string, yedek: string) => HEX(cs.getPropertyValue(ad), yedek);
  const bg = v("--bg", "#000000");
  const panel = v("--panel", "#141414");
  const panel2 = v("--panel-2", "#1f1f1f");
  const text = v("--text", "#f9f9f9");
  const muted = v("--muted", "#a3a3a3");
  const faint = v("--faint", "#737373");
  const line = v("--line", "#383838");
  const line2 = v("--line-2", "#4d4d4d");
  const accent = v("--accent", "#4a91f8");
  const accentSoft = v("--accent-soft", "#1e2837");
  const ok = v("--ok", "#3bac56");
  const bad = v("--bad", "#f05653");
  const warn = v("--warn", "#c68206");
  const koyu = getComputedStyle(document.documentElement).colorScheme !== "light";
  const ad = koyu ? "sakai-dark" : "sakai-light";

  m.editor.defineTheme(ad, {
    base: koyu ? "vs-dark" : "vs",
    inherit: true,
    rules: [
      { token: "comment", foreground: H(faint), fontStyle: "italic" },
      { token: "keyword", foreground: H(v("--color-violet-3", "#a174f0")) },
      { token: "keyword.control", foreground: H(v("--color-violet-3", "#a174f0")) },
      { token: "string", foreground: H(ok) },
      { token: "number", foreground: H(warn) },
      { token: "regexp", foreground: H(v("--color-rose-3", "#ea5974")) },
      { token: "type", foreground: H(v("--color-sky-3", "#15a0ce")) },
      { token: "type.identifier", foreground: H(v("--color-sky-3", "#15a0ce")) },
      { token: "delimiter", foreground: H(muted) },
      { token: "operator", foreground: H(muted) },
      { token: "tag", foreground: H(bad) },
      { token: "attribute.name", foreground: H(warn) },
      { token: "attribute.value", foreground: H(ok) },
      { token: "variable", foreground: H(text) },
      { token: "constant", foreground: H(warn) },
      { token: "identifier", foreground: H(text) },
    ],
    colors: {
      "editor.background": bg,
      "editor.foreground": text,
      "editorLineNumber.foreground": faint,
      "editorLineNumber.activeForeground": muted,
      "editor.lineHighlightBackground": panel,
      "editor.lineHighlightBorder": "#00000000",
      "editor.selectionBackground": accentSoft,
      "editor.inactiveSelectionBackground": panel2,
      "editor.selectionHighlightBackground": panel2,
      "editor.wordHighlightBackground": panel2,
      "editorCursor.foreground": accent,
      "editorIndentGuide.background1": line,
      "editorIndentGuide.activeBackground1": line2,
      "editorWhitespace.foreground": line,
      "editorGutter.background": bg,
      "editorBracketMatch.background": accentSoft,
      "editorBracketMatch.border": accent,
      "editorWidget.background": panel,
      "editorWidget.border": line2,
      "editorSuggestWidget.background": panel,
      "editorSuggestWidget.border": line2,
      "editorSuggestWidget.selectedBackground": panel2,
      "editorHoverWidget.background": panel,
      "editorHoverWidget.border": line2,
      "editorOverviewRuler.border": line,
      "scrollbarSlider.background": line,
      "scrollbarSlider.hoverBackground": line2,
      "scrollbarSlider.activeBackground": accent,
      "input.background": panel2,
      "input.border": line2,
      "focusBorder": accent,
      "list.hoverBackground": panel2,
      "list.activeSelectionBackground": accentSoft,
    },
  });
  m.editor.setTheme(ad);
  return ad;
}


/** TS/JS: JSX + modern modul ayarlari; anlamsal dogrulama kapali (proje tsconfig'i olmadigi icin yanlis kirmizi cizgileri onler). */
function monacoAyarla(m: MonacoApi) {
  try {
    type TsServis = {
      ScriptTarget: { ESNext: number };
      ModuleKind: { ESNext: number };
      ModuleResolutionKind: { NodeJs: number };
      JsxEmit: { ReactJSX: number };
      typescriptDefaults: {
        setCompilerOptions(o: Record<string, unknown>): void;
        setDiagnosticsOptions(o: { noSemanticValidation?: boolean; noSyntaxValidation?: boolean }): void;
      };
      javascriptDefaults: {
        setCompilerOptions(o: Record<string, unknown>): void;
        setDiagnosticsOptions(o: { noSemanticValidation?: boolean; noSyntaxValidation?: boolean }): void;
      };
    };
    const ts = (m.languages as unknown as { typescript?: TsServis }).typescript;
    if (!ts) return;
    const ortak = {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.NodeJs,
      jsx: ts.JsxEmit.ReactJSX,
      allowNonTsExtensions: true,
      esModuleInterop: true,
      skipLibCheck: true,
    };
    ts.typescriptDefaults.setCompilerOptions(ortak);
    ts.typescriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
    ts.javascriptDefaults.setCompilerOptions({ ...ortak, allowJs: true, checkJs: false });
    ts.javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });
  } catch {
    /* dil servisleri yoksa sessizce devam */
  }
}

const DILLER: Record<string, string> = {
  ts: "typescript", tsx: "typescript", mts: "typescript", cts: "typescript",
  js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
  json: "json", jsonc: "json",
  css: "css", scss: "scss", less: "less",
  html: "html", htm: "html", vue: "html", svelte: "html",
  md: "markdown", markdown: "markdown", mdx: "markdown",
  py: "python", rs: "rust", go: "go", rb: "ruby", php: "php", java: "java", kt: "kotlin", swift: "swift",
  c: "c", h: "c", cpp: "cpp", cc: "cpp", hpp: "cpp", cs: "csharp",
  sh: "shell", bash: "shell", zsh: "shell", ps1: "powershell", bat: "bat", cmd: "bat",
  yml: "yaml", yaml: "yaml", toml: "ini", ini: "ini", conf: "ini",
  xml: "xml", svg: "xml", sql: "sql", lua: "lua", r: "r", dart: "dart", dockerfile: "dockerfile",
};

/** Dosya uzantisindan Monaco dil kimligi. */
export function dilBul(yol: string): string {
  const ad = (yol.split(/[\\/]/).pop() ?? "").toLowerCase();
  if (ad === "dockerfile") return "dockerfile";
  const uz = ad.includes(".") ? ad.slice(ad.lastIndexOf(".") + 1) : "";
  return DILLER[uz] ?? "plaintext";
}
