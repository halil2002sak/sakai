// MonacoEditor.tsx - Monaco Editor React sarmalayicisi (yerel AMD yukleyici; hata olursa textarea'ya duser).
import { useEffect, useRef, useState } from "react";
import type * as Monaco from "monaco-editor";
import { dilBul, monacoTema, monacoYukle } from "./monaco";

export function MonacoEditor(props: {
  value: string;
  language?: string;
  /** Dosya yolu: model URI'si uzantiyi tasisin (TSX/JSX ayrimi icin) */
  path?: string;
  onChange: (v: string) => void;
  onSave?: () => void;
  className?: string;
}) {
  const { value, language, path, onChange, onSave, className } = props;
  const yolRef = useRef(path);
  const kap = useRef<HTMLDivElement>(null);
  const edRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const ilkRef = useRef(value);
  const dilRef = useRef(language ?? "plaintext");
  const [hata, setHata] = useState(false);
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;

  useEffect(() => {
    let iptal = false;
    let model: Monaco.editor.ITextModel | null = null;
    let abonelik: Monaco.IDisposable | null = null;
    let gozlemci: MutationObserver | null = null;
    let zaman: number | undefined;

    monacoYukle()
      .then((m) => {
        if (iptal || !kap.current) return;
        monacoRef.current = m;
        const uri = m.Uri.parse("file:///" + (yolRef.current ?? "untitled.txt").replace(/\\/g, "/").replace(/^\/+/, ""));
        model = m.editor.createModel(ilkRef.current, dilRef.current, uri);
        const ed = m.editor.create(kap.current, {
          model,
          automaticLayout: true,
          fontFamily: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, Consolas, monospace",
          fontSize: 12.5,
          lineHeight: 21,
          fontLigatures: true,
          tabSize: 2,
          insertSpaces: true,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          smoothScrolling: true,
          cursorBlinking: "smooth",
          renderLineHighlight: "all",
          padding: { top: 12, bottom: 12 },
          lineNumbersMinChars: 3,
          glyphMargin: false,
          folding: true,
          bracketPairColorization: { enabled: true },
          guides: { indentation: true, bracketPairs: true },
          overviewRulerBorder: false,
          hideCursorInOverviewRuler: true,
          scrollbar: { verticalScrollbarSize: 10, horizontalScrollbarSize: 10, useShadows: false },
          suggest: { showStatusBar: false },
        });
        edRef.current = ed;
        monacoTema(m);
        abonelik = ed.onDidChangeModelContent(() => onChangeRef.current(ed.getValue()));
        ed.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => onSaveRef.current?.());
        gozlemci = new MutationObserver(() => {
          window.clearTimeout(zaman);
          zaman = window.setTimeout(() => {
            if (monacoRef.current) monacoTema(monacoRef.current);
          }, 30);
        });
        gozlemci.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class", "data-theme"] });
      })
      .catch((e) => {
        console.warn("Monaco yuklenemedi, metin duzenleyiciye dusuldu:", e);
        if (!iptal) setHata(true);
      });

    return () => {
      iptal = true;
      window.clearTimeout(zaman);
      gozlemci?.disconnect();
      abonelik?.dispose();
      edRef.current?.dispose();
      model?.dispose();
      edRef.current = null;
    };
  }, []);

  useEffect(() => {
    const ed = edRef.current;
    if (!ed) {
      ilkRef.current = value;
      return;
    }
    if (ed.getValue() !== value) ed.setValue(value);
  }, [value]);

  useEffect(() => {
    const m = monacoRef.current;
    const model = edRef.current?.getModel();
    const dil = language ?? "plaintext";
    dilRef.current = dil;
    if (m && model && model.getLanguageId() !== dil) m.editor.setModelLanguage(model, dil);
  }, [language]);

  if (hata) {
    return (
      <textarea
        className={`dosya-editor ${className ?? ""}`}
        value={value}
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            onSaveRef.current?.();
          }
        }}
      />
    );
  }

  return <div ref={kap} className={`monaco-kap ${className ?? ""}`} data-dil={language ?? "plaintext"} />;
}

export { dilBul };
