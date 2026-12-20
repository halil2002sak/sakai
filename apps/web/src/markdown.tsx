// markdown.tsx - guvenli markdown + kod bloklarinda kopyala (memoized: ayni metin yeniden parse edilmez)
import { memo, useEffect, useMemo, useRef } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";

marked.setOptions({ gfm: true, breaks: true });

export const Markdown = memo(function Markdown({ text, t }: { text: string; t: (k: string) => string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const html = useMemo(
    () =>
      DOMPurify.sanitize(marked.parse(text, { async: false }), {
        USE_PROFILES: { html: true },
      }),
    [text],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.querySelectorAll("pre").forEach((pre) => {
      if (pre.querySelector(".kod-kopya")) return;
      const code = pre.querySelector("code");
      if (!code) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kod-kopya";
      btn.textContent = t("md.copy");
      btn.onclick = () => {
        void navigator.clipboard.writeText(code.textContent ?? "").then(() => {
          btn.textContent = t("md.copied");
          window.setTimeout(() => {
            btn.textContent = t("md.copy");
          }, 1200);
        }).catch(() => {});
      };
      pre.appendChild(btn);
    });
  }, [html, t]);

  return <div className="md" ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
});
