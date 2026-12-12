// apps/web/server.ts - arayuz dosyalarini servis eder. Is mantigi yok.
// Port 8522.

import { join } from "node:path";

const PORT = Number(process.env.WEB_PORT ?? 8522);
const HOST = "127.0.0.1";
const KOK = process.env.SAKAI_PUBLIC ?? join(import.meta.dir, "public");
const DEV = process.env.SAKAI_DEV === "1";

const TURLER: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function tur(dosya: string): string {
  const nokta = dosya.lastIndexOf(".");
  const uzanti = nokta >= 0 ? dosya.slice(nokta).toLowerCase() : "";
  return TURLER[uzanti] ?? "application/octet-stream";
}

if (!(await Bun.file(join(KOK, "bundle.js")).exists())) {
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
      const dosya = Bun.file(join(KOK, "bundle.js"));
      const varMi = await dosya.exists();
      return Response.json(
        { v: varMi ? `${dosya.lastModified}-${dosya.size}` : "0" },
        { headers: { "cache-control": "no-store" } },
      );
    }

    if (DEV && istenen === "/index.html") {
      const html = await Bun.file(join(KOK, "index.html")).text();
      const eklenti = `<script>(function(){let v="";setInterval(async()=>{try{const r=await fetch("/__ver",{cache:"no-store"});const j=await r.json();if(v&&j.v!==v)location.reload();v=j.v}catch{}},700)})()</script>`;
      return new Response(html.replace("</body>", `${eklenti}</body>`), {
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
