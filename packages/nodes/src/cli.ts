// cli.ts - JSON dugum/akis tanimini calistirir: bun run dugum <tanim.json> [girdi.json | '{"alan":"deger"}']
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { AppCtx, AppInboxOgesi } from "@sakai/apps";
import { akisCalistir, dugumCalistir, DugumHatasi, type AkisTanimi, type DugumBaglami, type DugumTanimi } from "./index";

const kok = resolve(import.meta.dir, "..", "..", "..");
if (!process.env.SAKAI_POOLS) process.env.SAKAI_POOLS = join(kok, "pools");
const POOLS = process.env.SAKAI_POOLS;

function jsonDosya(yol: string, etiket: string): unknown {
  const p = resolve(yol);
  if (!existsSync(p)) throw new Error(`${etiket} bulunamadi: ${yol}`);
  try {
    return JSON.parse(readFileSync(p, "utf8")) as unknown;
  } catch (e) {
    throw new Error(`${etiket} gecerli JSON degil: ${(e as Error).message}`);
  }
}

function girdiOku(arg: string | undefined): unknown {
  if (!arg) return {};
  const t = arg.trim();
  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      return JSON.parse(t) as unknown;
    } catch (e) {
      throw new Error(`Girdi gecerli JSON degil: ${(e as Error).message}`);
    }
  }
  return jsonDosya(t, "Girdi dosyasi");
}

async function main() {
  const args = process.argv.slice(2);
  if (!args.length) {
    console.error('Kullanim: bun run dugum <tanim.json> [girdi.json | \'{"alan":"deger"}\']');
    process.exit(1);
  }

  const tanim = jsonDosya(args[0]!, "Tanım dosyasi");
  const girdi = girdiOku(args[1]);

  const { Sakai } = await import("@sakai/sdk");
  const { loadPools } = await import("@sakai/pools");
  const { appTools, toolDefinitions } = await import("@sakai/apps");

  const kancaYol = join(POOLS, "keys.json");
  if (existsSync(kancaYol)) {
    try {
      const j = JSON.parse(readFileSync(kancaYol, "utf8")) as { keys?: Record<string, string> };
      for (const [ad, deger] of Object.entries(j.keys ?? {})) {
        if (!process.env[ad]) process.env[ad] = deger;
      }
    } catch {
      /* keys.json okunamadi */
    }
  }

  const pools = await loadPools();

  let workspaceRoot = process.cwd();
  const wsYol = join(POOLS, "workspace.json");
  if (existsSync(wsYol)) {
    try {
      const j = JSON.parse(readFileSync(wsYol, "utf8")) as { root?: string };
      if (typeof j.root === "string" && existsSync(j.root)) workspaceRoot = resolve(j.root);
    } catch {
      /* varsayilan kok */
    }
  }

  const appInbox: AppInboxOgesi[] = [];
  const aktivite: string[] = [];
  const appCtx: AppCtx = {
    workspaceRoot: () => workspaceRoot,
    store: {
      threads: () => [],
      ac: () => null,
    },
    appInbox,
    activity: () => aktivite.slice(-50),
    info: () => ({
      platform: process.platform,
      providers: pools.providers.map((p) => p.id),
      models: pools.models.map((m) => ({ ref: m.ref, tags: m.tags ?? [], caps: m.caps })),
    }),
  };
  const araclar = appTools(appCtx);
  const aracHarita = new Map(araclar.map((t) => [t.name, t]));
  const aracTanimlari = toolDefinitions(araclar);

  const runTool = async (ad: string, args: unknown): Promise<string> => {
    const t = aracHarita.get(ad);
    if (!t) return `Bilinmeyen arac: ${ad}`;
    try {
      return await t.run((args ?? {}) as Record<string, unknown>);
    } catch (e) {
      return `Arac hatasi (${ad}): ${e instanceof Error ? e.message : String(e)}`;
    }
  };

  const sakai = new Sakai({
    providers: pools.providers,
    models: pools.models,
    keys: process.env as Record<string, string>,
    timeoutMs: 300_000,
    runTool,
  });

  const baglam: DugumBaglami = { llm: sakai, tools: aracTanimlari };
  const akisMi =
    tanim !== null &&
    typeof tanim === "object" &&
    Array.isArray((tanim as { steps?: unknown }).steps);
  const sonuc = akisMi
    ? await akisCalistir(tanim as AkisTanimi, girdi, baglam)
    : await dugumCalistir(tanim as DugumTanimi, girdi, baglam);

  console.log(JSON.stringify(sonuc, null, 2));
}

main().catch((e: unknown) => {
  const kod = e instanceof DugumHatasi ? e.code : "error";
  const mesaj = e instanceof Error ? e.message : String(e);
  console.error(JSON.stringify({ ok: false, code: kod, message: mesaj }, null, 2));
  process.exit(1);
});
