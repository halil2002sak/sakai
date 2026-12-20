// @sakai/apps - Sakai uygulamalarina (dosyalar, terminal, tarayici, oturumlar, loglar) arac arayuzu.
// LLM tool-calling icin tanim + calistirici. Guvenlik: dosya erisimi calisma alani kokune sinirli.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Tool } from "@sakai/protocol";

export type StoreBenzeri = {
  threads(arsiv?: boolean): { id: string; title: string; updatedAt: number; count: number }[];
  ac(id: string): { thread: { id: string; title: string }; events: { role: string; content: { type: string; text?: string }[] }[] } | null;
};

export type AppInboxOgesi = { id: string; action: string; url?: string; at: number };

export type AppCtx = {
  workspaceRoot: () => string;
  store: StoreBenzeri;
  appInbox: AppInboxOgesi[];
  activity: () => string[];
  info: () => Record<string, unknown>;
  fetch?: typeof fetch;
  platform?: string;
};

export type AppTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>) => Promise<string>;
};

const metin = (v: unknown, yedek = ""): string => (typeof v === "string" ? v : yedek);
const sayi = (v: unknown, yedek: number): number => (typeof v === "number" && Number.isFinite(v) ? v : yedek);

function kirp(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + `\n…(${s.length - n} karakter kısaltıldı)` : s;
}

/** Calisma alani koku icinde guvenli yol cozumu (disari kacis yasak). */
export function yolCoz(kok: string, rel: string): string {
  const taban = resolve(kok);
  const hedef = isAbsolute(rel) ? resolve(rel) : resolve(taban, rel || ".");
  const win = process.platform === "win32";
  const a = win ? taban.toLowerCase() : taban;
  const b = win ? hedef.toLowerCase() : hedef;
  if (b !== a && !b.startsWith(a + sep)) {
    throw new Error(`yol çalışma alanı dışında: ${rel}`);
  }
  return hedef;
}

function okumaSiniri(taban: string, hedef: string): string {
  return relative(taban, hedef).replaceAll("\\", "/") || ".";
}

const VARSAYILAN_ATLA = new Set(["node_modules", ".git", "dist", ".next", ".turbo", "target", "__pycache__"]);

function yurume(_kok: string, bas: string, cb: (dosya: string) => boolean): void {
  const git = (d: string, derinlik: number): boolean => {
    if (derinlik > 6) return true;
    let ogeler: ReturnType<typeof readdirSync> = [];
    try {
      ogeler = readdirSync(d, { withFileTypes: true }) as unknown as ReturnType<typeof readdirSync>;
    } catch {
      return true;
    }
    for (const o of ogeler as unknown as { name: string; isDirectory(): boolean; isFile(): boolean }[]) {
      if (VARSAYILAN_ATLA.has(o.name)) continue;
      const tam = join(d, o.name);
      if (o.isDirectory()) {
        if (cb(tam) === false) return false;
        if (!git(tam, derinlik + 1)) return false;
      } else if (o.isFile()) {
        if (cb(tam) === false) return false;
      }
    }
    return true;
  };
  git(bas, 0);
}

export function appTools(ctx: AppCtx): AppTool[] {
  const kok = () => ctx.workspaceRoot();
  const getir = ctx.fetch ?? fetch;

  const araclar: AppTool[] = [
    {
      name: "files_list",
      description: "List files and folders in the Sakai Files workspace. Use relative paths (empty = root).",
      parameters: {
        type: "object",
        properties: { path: { type: "string", description: "Relative folder path (optional)" } },
      },
      async run(a) {
        const taban = kok();
        const hedef = yolCoz(taban, metin(a.path));
        const st = statSync(hedef);
        if (!st.isDirectory()) return `Klasör değil: ${a.path}`;
        const ogeler = (readdirSync(hedef, { withFileTypes: true }) as unknown as { name: string; isDirectory(): boolean }[])
          .map((o) => ({ ad: o.name, klasor: o.isDirectory() }))
          .sort((x, y) => Number(y.klasor) - Number(x.klasor) || x.ad.localeCompare(y.ad))
          .slice(0, 200);
        const satirlar = ogeler.map((o) => {
          const tam = join(hedef, o.ad);
          let boyut = "";
          if (!o.klasor) {
            try {
              boyut = ` (${statSync(tam).size} B)`;
            } catch {}
          }
          return `${o.klasor ? "d" : "f"} ${okumaSiniri(taban, tam)}${boyut}`;
        });
        return satirlar.length ? satirlar.join("\n") : "(boş klasör)";
      },
    },
    {
      name: "files_read",
      description: "Read a text file from the Sakai Files workspace (relative path).",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Relative file path" },
          max_chars: { type: "number", description: "Max characters to return (default 20000)" },
        },
        required: ["path"],
      },
      async run(a) {
        const taban = kok();
        const hedef = yolCoz(taban, metin(a.path));
        if (!existsSync(hedef)) return `Dosya yok: ${a.path}`;
        if (statSync(hedef).isDirectory()) return `Klasör: ${a.path} (files_list kullan)`;
        const ham = readFileSync(hedef);
        if (ham.includes(0)) return `İkili dosya okunamaz: ${a.path} (${ham.length} B)`;
        return kirp(ham.toString("utf8"), Math.max(500, Math.min(60000, sayi(a.max_chars, 20000))));
      },
    },
    {
      name: "files_write",
      description: "Create or overwrite a text file in the Sakai Files workspace (relative path). Parent folders are created.",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Relative file path" },
          content: { type: "string", description: "Full file content" },
        },
        required: ["path", "content"],
      },
      async run(a) {
        const taban = kok();
        const hedef = yolCoz(taban, metin(a.path));
        const icerik = metin(a.content);
        if (icerik.length > 300_000) return "İçerik çok büyük (max 300k karakter)";
        mkdirSync(dirname(hedef), { recursive: true });
        writeFileSync(hedef, icerik, "utf8");
        return `Yazıldı: ${okumaSiniri(taban, hedef)} (${icerik.length} karakter)`;
      },
    },
    {
      name: "files_search",
      description: "Search file names and text content in the Sakai Files workspace.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Text to search (case-insensitive)" },
          path: { type: "string", description: "Relative folder to search (optional)" },
        },
        required: ["query"],
      },
      async run(a) {
        const taban = kok();
        const q = metin(a.query).trim().toLowerCase();
        if (!q) return "query gerekli";
        const bas = yolCoz(taban, metin(a.path));
        const out: string[] = [];
        let bakilan = 0;
        yurume(taban, bas, (tam) => {
          if (out.length >= 40 || bakilan > 400) return false;
          bakilan++;
          const rel = okumaSiniri(taban, tam);
          if (rel.toLowerCase().includes(q)) out.push(`${rel} (dosya adı)`);
          if (out.length >= 40) return false;
          try {
            if (statSync(tam).size > 200_000) return true;
            const ham = readFileSync(tam);
            if (ham.includes(0)) return true;
            const satirlar = ham.toString("utf8").split(/\r?\n/);
            for (let i = 0; i < satirlar.length; i++) {
              if (satirlar[i]!.toLowerCase().includes(q)) {
                out.push(`${rel}:${i + 1}: ${satirlar[i]!.trim().slice(0, 140)}`);
                if (out.length >= 40) return false;
              }
            }
          } catch {}
          return true;
        });
        return out.length ? out.join("\n") : `Eşleşme yok: ${q}`;
      },
    },
    {
      name: "terminal_run",
      description: "Run a shell command in the Sakai workspace and return exit code, stdout and stderr (timeout 20s).",
      parameters: {
        type: "object",
        properties: {
          command: { type: "string", description: "Shell command to execute" },
          cwd: { type: "string", description: "Relative working directory (optional)" },
        },
        required: ["command"],
      },
      async run(a) {
        const komut = metin(a.command).trim();
        if (!komut) return "command gerekli";
        const taban = kok();
        const cwd = yolCoz(taban, metin(a.cwd));
        const win = (ctx.platform ?? process.platform) === "win32";
        const argv = win
          ? [Bun.which("pwsh") ?? Bun.which("powershell") ?? "powershell.exe", "-NoProfile", "-NonInteractive", "-Command", komut]
          : ["/bin/bash", "-lc", komut];
        const sinir = 12_000;
        let proc: ReturnType<typeof Bun.spawn>;
        try {
          proc = Bun.spawn(argv, { cwd, stdout: "pipe", stderr: "pipe", stdin: "ignore", env: { ...process.env, SAKAI_APP: "1" } });
        } catch (e) {
          return `Başlatılamadı: ${e instanceof Error ? e.message : String(e)}`;
        }
        const topla = async (stream: ReadableStream<Uint8Array> | null): Promise<{ metin: string; kirpildi: boolean }> => {
          if (!stream) return { metin: "", kirpildi: false };
          const okuyucu = stream.getReader();
          const cozucu = new TextDecoder();
          let s = "";
          let kirpildi = false;
          while (true) {
            const { done, value } = await okuyucu.read();
            if (done) break;
            if (s.length < sinir) {
              s += cozucu.decode(value, { stream: true });
              if (s.length > sinir) {
                s = s.slice(0, sinir);
                kirpildi = true;
              }
            } else {
              kirpildi = true;
            }
          }
          s += cozucu.decode();
          return { metin: s, kirpildi };
        };
        let zamanAsimi = false;
        const zaman = setTimeout(() => {
          zamanAsimi = true;
          try {
            proc.kill();
          } catch {}
        }, 20_000);
        const [stdout, stderr, exitCode] = await Promise.all([
          topla(proc.stdout as ReadableStream<Uint8Array> | null),
          topla(proc.stderr as ReadableStream<Uint8Array> | null),
          proc.exited,
        ]);
        clearTimeout(zaman);
        return JSON.stringify({
          exitCode,
          timeout: zamanAsimi,
          stdout: stdout.metin,
          stderr: stderr.metin,
          truncated: stdout.kirpildi || stderr.kirpildi,
        });
      },
    },
    {
      name: "browser_open",
      description: "Open a URL in the Sakai Browser app.",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "http(s) URL" } },
        required: ["url"],
      },
      async run(a) {
        const url = metin(a.url).trim();
        if (!/^https?:\/\//i.test(url)) return "Geçerli http(s) URL gerekli";
        ctx.appInbox.push({ id: crypto.randomUUID(), action: "browser.open", url, at: Date.now() });
        return `Sakai Browser uygulamasında açılıyor: ${url}`;
      },
    },
    {
      name: "browser_read",
      description: "Fetch a web page and return its title and readable text (max 6000 chars).",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "http(s) URL" } },
        required: ["url"],
      },
      async run(a) {
        const url = metin(a.url).trim();
        if (!/^https?:\/\//i.test(url)) return "Geçerli http(s) URL gerekli";
        try {
          const r = await getir(url, { signal: AbortSignal.timeout(15_000), headers: { "user-agent": "sakai/1.0" } });
          if (!r.ok) return `HTTP ${r.status}`;
          const ham = (await r.text()).slice(0, 400_000);
          const baslik = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(ham)?.[1]?.trim() ?? "";
          const metinHam = ham
            .replace(/<script[\s\S]*?<\/script>/gi, " ")
            .replace(/<style[\s\S]*?<\/style>/gi, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/g, " ")
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/\s+/g, " ")
            .trim();
          return kirp(`${baslik ? baslik + "\n" : ""}${url}\n\n${metinHam}`, 6000);
        } catch (e) {
          return `Okunamadı: ${e instanceof Error ? e.message : String(e)}`;
        }
      },
    },
    {
      name: "threads_list",
      description: "List recent Sakai chat sessions (threads) with id, title, message count and date.",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Max sessions (default 20)" } },
      },
      async run(a) {
        const limit = Math.max(1, Math.min(50, sayi(a.limit, 20)));
        const liste = ctx.store.threads(false).slice(0, limit);
        if (!liste.length) return "(kayıtlı oturum yok)";
        return liste
          .map((t) => `${t.id} · ${t.title || "(başlıksız)"} · ${t.count} mesaj · ${new Date(t.updatedAt).toISOString().slice(0, 16)}`)
          .join("\n");
      },
    },
    {
      name: "thread_read",
      description: "Read messages of a Sakai chat session by id.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Thread id (from threads_list)" },
          max_chars: { type: "number", description: "Max characters (default 12000)" },
        },
        required: ["id"],
      },
      async run(a) {
        const detay = ctx.store.ac(metin(a.id));
        if (!detay) return `Oturum yok: ${a.id}`;
        const satirlar = detay.events.map((e) => {
          const t = e.content
            .filter((b) => b.type === "text" && typeof b.text === "string")
            .map((b) => b.text)
            .join(" ");
          return `[${e.role}] ${t}`;
        });
        return kirp(`${detay.thread.title}\n\n${satirlar.join("\n")}`, Math.max(500, Math.min(40000, sayi(a.max_chars, 12000))));
      },
    },
    {
      name: "thread_search",
      description: "Search Sakai chat sessions (titles and message text) for a keyword.",
      parameters: {
        type: "object",
        properties: { query: { type: "string", description: "Search text (case-insensitive)" } },
        required: ["query"],
      },
      async run(a) {
        const q = metin(a.query).trim().toLowerCase();
        if (!q) return "query gerekli";
        const out: string[] = [];
        for (const t of ctx.store.threads(false).slice(0, 100)) {
          if ((t.title ?? "").toLowerCase().includes(q)) out.push(`${t.id} · ${t.title} (başlık)`);
          const detay = ctx.store.ac(t.id);
          if (!detay) continue;
          for (const e of detay.events) {
            const metinE = e.content
              .filter((b) => b.type === "text" && typeof b.text === "string")
              .map((b) => b.text)
              .join(" ");
            const i = metinE.toLowerCase().indexOf(q);
            if (i >= 0) {
              out.push(`${t.id} · ${t.title}: …${metinE.slice(Math.max(0, i - 40), i + 100).replace(/\s+/g, " ")}…`);
              break;
            }
          }
          if (out.length >= 20) break;
        }
        return out.length ? out.join("\n") : `Eşleşme yok: ${q}`;
      },
    },
    {
      name: "logs_read",
      description: "Read recent Sakai gateway/tool activity log lines.",
      parameters: {
        type: "object",
        properties: { limit: { type: "number", description: "Max lines (default 40)" } },
      },
      async run(a) {
        const limit = Math.max(1, Math.min(200, sayi(a.limit, 40)));
        const liste = ctx.activity().slice(-limit);
        return liste.length ? liste.join("\n") : "(log boş)";
      },
    },
    {
      name: "sakai_info",
      description: "Get Sakai workspace path, available app tools, providers and models.",
      parameters: { type: "object", properties: {} },
      async run() {
        return JSON.stringify({
          workspace: kok(),
          tools: araclar.map((t) => t.name),
          ...ctx.info(),
        });
      },
    },
  ];

  return araclar;
}

/** LLM'e verilecek arac tanimlari (calistirici olmadan). */
export function toolDefinitions(tools: AppTool[]): Tool[] {
  return tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters }));
}
