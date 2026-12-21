// apps/web/server.ts - arayuz dosyalarini servis eder. Is mantigi yok.
// Port 8522.

import { join } from "node:path";

const PORT = Number(process.env.WEB_PORT ?? 8522);
const HOST = "127.0.0.1";
const KOK = process.env.SAKAI_PUBLIC ?? join(import.meta.dir, "public");
const DEV = process.env.SAKAI_DEV === "1";
// dev.ts tarafindan set edilir: () => Promise<boolean>
let derleFn: (() => Promise<boolean>) | null = null;
export function setBuild(fn: () => Promise<boolean>) { derleFn = fn; }

const TURLER: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

function tur(dosya: string): string {
  const nokta = dosya.lastIndexOf(".");
  const uzanti = nokta >= 0 ? dosya.slice(nokta).toLowerCase() : "";
  return TURLER[uzanti] ?? "application/octet-stream";
}

if (!(await Bun.file(join(KOK, "app.js")).exists())) {
  console.error("bundle yok. once: bun run build (apps/web)");
  process.exit(1);
}

const sunucu = Bun.serve({
  port: PORT,
  hostname: HOST,
  async fetch(req) {
    const yol = new URL(req.url).pathname;
    const istenen = yol === "/" ? "/index.html" : yol;

    if (DEV && yol === "/__ver") {
      const dosya = Bun.file(join(KOK, "app.js"));
      const varMi = await dosya.exists();
      return Response.json(
        { v: varMi ? `${dosya.lastModified}-${dosya.size}` : "0" },
        { headers: { "cache-control": "no-store" } },
      );
    }

    if (DEV && yol === "/__dev") {
      return Response.json({ dev: true }, { headers: { "cache-control": "no-store" } });
    }
    if (DEV && yol === "/__build" && req.method === "POST") {
      if (!derleFn) return Response.json({ ok: false, hata: "build yok" }, { status: 500 });
      const ok = await derleFn();
      return Response.json({ ok }, { headers: { "cache-control": "no-store" } });
    }

    if (DEV && istenen === "/index.html") {
      const html = await Bun.file(join(KOK, "index.html")).text();
      return new Response(html, {
        headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
      });
    }

    const dosya = Bun.file(join(KOK, istenen));

    if (await dosya.exists()) {
      return new Response(dosya, {
        headers: {
          "content-type": tur(istenen),
          ...(DEV ? { "cache-control": "no-store" } : {}),
        },
      });
    }

    return new Response("yok", { status: 404 });
  },
});

console.log(`web dinliyor: http://${HOST}:${sunucu.port}`);
