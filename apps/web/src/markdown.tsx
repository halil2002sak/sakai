// markdown.tsx - guvenli markdown; kod bloklarina dil etiketi + kopyala, tablolara yatay kaydirma.
// memoized: ayni metin yeniden parse edilmez. Ham HTML DOMPurify'dan gecer; model ciktisi calistirilmaz.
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
        FORBID_ATTR: ["style"],
      }),
    [text],
  );

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    el.querySelectorAll("table").forEach((table) => {
      if (table.parentElement?.classList.contains("tablo-sar")) return;
      const wrap = document.createElement("div");
      wrap.className = "tablo-sar";
      table.parentNode?.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    el.querySelectorAll("pre").forEach((pre) => {
      const code = pre.querySelector("code");
      if (!code) return;
      let wrap = pre.parentElement?.classList.contains("kod-blok") ? pre.parentElement : null;
      let ust: HTMLElement | null = wrap?.querySelector(".kod-ust") ?? null;
      if (!wrap || !ust) {
        const lang = /language-([\w+#.-]+)/.exec(code.className)?.[1] ?? "";
        wrap = document.createElement("div");
        wrap.className = "kod-blok";
        ust = document.createElement("div");
        ust.className = "kod-ust";
        const dil = document.createElement("span");
        dil.className = "kod-dil";
        dil.textContent = lang || t("md.code");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "kod-kopya";
        ust.append(dil, btn);
        pre.parentNode?.insertBefore(wrap, pre);
        wrap.append(ust, pre);
      }
      const btn = ust.querySelector("button");
      if (!btn) return;
      btn.textContent = t("md.copy");
      btn.onclick = () => {
        void navigator.clipboard
          .writeText(code.textContent ?? "")
          .then(() => {
            btn.textContent = t("md.copied");
            window.setTimeout(() => {
              btn.textContent = t("md.copy");
            }, 1200);
          })
          .catch(() => {});
      };
    });
  }, [html, t]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tikla = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (!a) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      e.preventDefault();
      if (/^https?:/i.test(href) || href.startsWith("mailto:")) {
        window.open(href, "_blank", "noopener,noreferrer");
      }
    };
    el.addEventListener("click", tikla);
    return () => el.removeEventListener("click", tikla);
  }, [html]);

  return <div className="md" ref={ref} dangerouslySetInnerHTML={{ __html: html }} />;
});
