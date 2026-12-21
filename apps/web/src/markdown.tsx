// markdown.tsx - guvenli markdown (monocolor Prose); kod bloklarina dil etiketi + kopyala, tablolara yatay kaydirma.
// memoized: ayni metin yeniden parse edilmez. Ham HTML DOMPurify'dan gecer; model ciktisi calistirilmaz.
import { memo, useEffect, useMemo, useRef } from "react";
import { marked } from "marked";
import DOMPurify from "dompurify";
import { Prose } from "monocolor/react";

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
      if (table.parentElement?.classList.contains("mc-tablo-sar")) return;
      table.classList.add("m-0");
      const wrap = document.createElement("div");
      wrap.className = "mc-tablo-sar mb-2.5 overflow-x-auto rounded-lg border border-border";
      table.parentNode?.insertBefore(wrap, table);
      wrap.appendChild(table);
    });

    el.querySelectorAll("pre").forEach((pre) => {
      const code = pre.querySelector("code");
      if (!code) return;
      let wrap = pre.parentElement?.classList.contains("mc-kod-blok") ? pre.parentElement : null;
      let ust: HTMLElement | null = wrap?.querySelector(".mc-kod-ust") ?? null;
      if (!wrap || !ust) {
        const lang = /language-([\w+#.-]+)/.exec(code.className)?.[1] ?? "";
        wrap = document.createElement("div");
        wrap.className = "mc-kod-blok mb-2.5 overflow-hidden rounded-lg border border-border bg-surface";
        ust = document.createElement("div");
        ust.className = "mc-kod-ust flex h-7 items-center justify-between gap-2 border-b border-border px-2.5";
        const dil = document.createElement("span");
        dil.className = "mc-kod-dil font-mono text-[10px] uppercase tracking-eyebrow text-faint";
        dil.textContent = lang || t("md.code");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mc-kod-kopya h-5 rounded-md px-1.5 text-[10px] text-muted transition-colors hover:bg-surface-2 hover:text-text";
        ust.append(dil, btn);
        pre.parentNode?.insertBefore(wrap, pre);
        wrap.append(ust, pre);
      }
      pre.classList.add("m-0", "rounded-none", "border-0", "bg-surface-2", "px-3", "py-2.5", "text-[11px]", "leading-relaxed");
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

  return (
    <Prose
      ref={ref}
      font="sans"
      className="mc-sohbet-metin text-sm leading-relaxed"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
});
