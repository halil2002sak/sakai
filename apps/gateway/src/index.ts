// gateway - tek kapi: /sakai/v1
// En basit yapay zeka katmani: OpenAI uyumlu saglayicilar (LM Studio yerel dahil) + tek cagri/akis.
// Port 8520, yalniz 127.0.0.1.

import { Sakai } from "@sakai/sdk";
import type { Block, ModelDef, ProviderDef, SakaiEvent, SakaiRequest, SakaiResponse, Tool } from "@sakai/protocol";
import { POOLS_DIR, loadPools } from "@sakai/pools";
import { tara } from "@sakai/connect";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { resolve as yolResolve } from "node:path";
import { appTools, toolDefinitions, type AppCtx, type AppInboxOgesi } from "@sakai/apps";
import { Store } from "./store";
import { Engine } from "./engine";
import { callsCalistir, callsMi, callsSohbetCoz } from "./calls";

const PORT = Number(process.env.PORT ?? 8520);
const HOST = "127.0.0.1";
const IDLE = 255;

try {
  mkdirSync(POOLS_DIR, { recursive: true });
} catch {}

const pools = await loadPools();
const store = new Store(process.env.SAKAI_DATA ?? "data/sakai.db");

// kullanici anahtarlari: .env disinda, git'e girmez
const KANCA = `${POOLS_DIR}/keys.json`;
const kanca = (await Bun.file(KANCA)
  .json()
  .catch(() => null)) as { keys?: Record<string, string> } | null;
for (const [ad, deger] of Object.entries(kanca?.keys ?? {})) {
  if (!process.env[ad]) process.env[ad] = deger;
}

if (!pools.models.length) {
  console.error("model havuzu bos. once: bun run connect veya Ayarlar > Modeller > Saglayicidan yenile");
}

const models: ModelDef[] = [];
let sakai: Sakai;

// --- uygulama araclari (LLM -> Sakai uygulamalari) ---
const WORKSPACE_KANCA = `${POOLS_DIR}/workspace.json`;
let workspaceRoot = process.env.SAKAI_WORKSPACE || process.cwd();
try {
  const j = (await Bun.file(WORKSPACE_KANCA).json()) as { root?: string };
  if (typeof j.root === "string" && existsSync(j.root) && statSync(j.root).isDirectory()) workspaceRoot = yolResolve(j.root);
} catch {}
const appInbox: AppInboxOgesi[] = [];
const appState: Record<string, unknown> = {};
const aktivite: string[] = [];
function kayit(satir: string) {
  aktivite.push(`${new Date().toISOString().slice(11, 19)} ${satir}`);
  if (aktivite.length > 300) aktivite.splice(0, aktivite.length - 300);
}

const appCtx: AppCtx = {
  workspaceRoot: () => workspaceRoot,
  store,
  appInbox,
  appState,
  activity: () => aktivite.slice(-120),
  info: () => ({
    platform: process.platform,
    providers: pools.providers.map((p) => p.id),
    models: models.map((m) => ({ ref: m.ref, tags: m.tags ?? [], caps: m.caps })),
  }),
};
const appAraclari = appTools(appCtx);
const aracTanimlari = toolDefinitions(appAraclari);
const aracHarita = new Map(appAraclari.map((t) => [t.name, t]));

function kapsamAracIzinli(ad: string, paneler: Set<string>): boolean {
  switch (ad) {
    case "app_open":
      return false;
    case "terminal_run":
    case "ide_terminal":
      return paneler.has("terminal");
    case "files_list":
    case "files_read":
    case "files_write":
    case "files_search":
      return paneler.has("files") || paneler.has("editor");
    case "ide_open":
      return paneler.has("editor");
    case "studio_get":
    case "studio_set":
    case "studio_add":
    case "studio_update":
    case "studio_remove":
    case "studio_clear":
      return paneler.has("studio");
    case "browser_open":
    case "browser_read":
      return paneler.has("browser");
    case "threads_list":
    case "thread_read":
    case "thread_search":
      return paneler.has("sessions");
    case "logs_read":
      return paneler.has("logs");
    case "sakai_info":
      return true;
    default:
      return false;
  }
}

function kapsamAraclari(kapsamHam: unknown): Tool[] | undefined {
  if (!kapsamHam || typeof kapsamHam !== "object") return undefined;
  const kapsam = kapsamHam as { panes?: unknown };
  const paneler = new Set<string>();
  if (Array.isArray(kapsam.panes)) {
    for (const p of kapsam.panes) {
      if (p && typeof p === "object" && typeof (p as { tur?: unknown }).tur === "string") {
        paneler.add((p as { tur: string }).tur);
      }
    }
  }
  return aracTanimlari.filter((t) => kapsamAracIzinli(t.name, paneler));
}

async function aracCalistir(ad: string, args: unknown): Promise<string> {
  const t = aracHarita.get(ad);
  if (!t) return `Bilinmeyen araç: ${ad}`;
  kayit(`tool ${ad} ${JSON.stringify(args ?? {}).slice(0, 160)}`);
  try {
    const r = await t.run((args ?? {}) as Record<string, unknown>);
    kayit(`tool ok ${ad} (${r.length} kr)`);
    return r;
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    kayit(`tool hata ${ad}: ${m}`);
    return `Araç hatası (${ad}): ${m}`;
  }
}

function modelleriKur() {
  models.length = 0;
  for (const m of pools.models) models.push({ ...m });
  sakai = new Sakai({
    providers: pools.providers,
    models,
    keys: process.env as Record<string, string>,
    timeoutMs: 300_000,
    tools: aracTanimlari,
    runTool: aracCalistir,
    maxToolRounds: 6,
  });
}

modelleriKur();

// --- yerel stüdyo motoru (llama.cpp) ---
const engine = new Engine({
  providers: pools.providers,
  models: pools.models,
  havuzYaz,
  modelleriKur,
  kayit,
});
engine.otomatikYukle();
process.on("exit", () => engine.durdur());

// Auto secim: yerel motor calismiyorsa uzak modelleri sirayla dene (calisan modeli onceler).
// Saglayici model listesinde bozuk/erisilemeyen kayitlar olabildigi icin ilk hata modeli birakmaz.
let sonCalisanModel = "";

function hedefAdaylari(istek: SakaiRequest): SakaiRequest[] {
  if (istek.target && istek.target !== "auto") return [istek];
  if (engine.server.state === "running" || engine.server.state === "starting") return [istek];
  const uzak = models.filter((m) => m.provider !== "local");
  if (!uzak.length) return [istek];
  const oncelikli = new Set<string>();
  if (sonCalisanModel && uzak.some((m) => m.ref === sonCalisanModel)) oncelikli.add(sonCalisanModel);
  if (istek.tools?.length) {
    for (const m of uzak) if (m.caps.includes("tools")) oncelikli.add(m.ref);
  }
  const sira = [...oncelikli, ...uzak.map((m) => m.ref).filter((r) => !oncelikli.has(r))];
  return sira.slice(0, 6).map((ref) => ({ ...istek, target: ref }));
}

const DENEME_SURESI = 15_000;

function yenidenDene(e: unknown): boolean {
  const kod = (e as { code?: string } | null)?.code;
  return kod === "not_found" || kod === "upstream" || kod === "internal" || kod === "timeout";
}

async function sureli<T>(p: Promise<T>, ms: number): Promise<T> {
  let zaman: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      p,
      new Promise<T>((_, rej) => {
        zaman = setTimeout(() => rej({ code: "timeout", message: "sure asildi" }), ms);
      }),
    ]);
  } finally {
    if (zaman) clearTimeout(zaman);
  }
}

async function calistirDene(istek: SakaiRequest): Promise<SakaiResponse> {
  const adaylar = hedefAdaylari(istek);
  const coklu = adaylar.length > 1;
  let sonHata: unknown = null;
  for (let i = 0; i < adaylar.length; i++) {
    const aday = adaylar[i]!;
    try {
      const cevap = await (coklu ? sureli(sakai.run(aday), DENEME_SURESI) : sakai.run(aday));
      if (aday.target && aday.target !== "auto") sonCalisanModel = aday.target;
      return cevap;
    } catch (e) {
      sonHata = e;
      if (i + 1 >= adaylar.length || !yenidenDene(e)) throw e;
    }
  }
  throw sonHata ?? { code: "not_found", message: "model bulunamadi" };
}

async function* akisDene(istek: SakaiRequest): AsyncGenerator<SakaiEvent> {
  const adaylar = hedefAdaylari(istek);
  const coklu = adaylar.length > 1;
  let sonHata: SakaiEvent | null = null;
  for (let i = 0; i < adaylar.length; i++) {
    const aday = adaylar[i]!;
    const it = sakai.stream(aday)[Symbol.asyncIterator]();
    let ilk: IteratorResult<SakaiEvent>;
    try {
      ilk = await (coklu ? sureli(it.next(), DENEME_SURESI) : it.next());
    } catch (e) {
      const hata: SakaiEvent = { type: "error", error: { code: "timeout", message: "sure asildi" } };
      if (i + 1 < adaylar.length && yenidenDene(hata.error)) {
        sonHata = hata;
        continue;
      }
      yield hata;
      return;
    }
    if (ilk.done) continue;
    const ev = ilk.value;
    if (ev.type === "error" && i + 1 < adaylar.length && yenidenDene(ev.error)) {
      sonHata = ev;
      continue;
    }
    if (aday.target && aday.target !== "auto" && ev.type === "start") sonCalisanModel = aday.target;
    yield ev;
    while (true) {
      const n = await it.next();
      if (n.done) break;
      yield n.value;
    }
    return;
  }
  if (sonHata) yield sonHata;
}

// CORS: yalniz uygulama origin'leri izinli (app://sakai = Electron, http://127.0.0.1:8522 = dev tarayici)
const CORS_IZINLI = new Set(["app://sakai", "http://127.0.0.1:8522", "null"]);
function corsBasliklari(req: Request): Record<string, string> {
  const o = req.headers.get("origin");
  return {
    ...(o && CORS_IZINLI.has(o) ? { "access-control-allow-origin": o } : {}),
    "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "access-control-allow-headers": "authorization, content-type, x-sakai-internal",
    vary: "origin",
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

async function govde(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = await req.json();
    return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// --- havuzlar (yalniz providers + models) ---

const HAVUZLAR: Record<string, unknown[]> = {
  providers: pools.providers,
  models,
};

function havuzListe(tur: string): Response {
  const v = HAVUZLAR[tur];
  if (!v) return json({ code: "not_found", message: `havuz yok: ${tur}` }, 404);
  return json({ type: tur, count: v.length, items: v });
}

function havuzTek(tur: string, id: string): Response {
  const v = HAVUZLAR[tur];
  if (!v) return json({ code: "not_found", message: `havuz yok: ${tur}` }, 404);
  const bulunan = (v as Record<string, unknown>[]).find((x) => x.id === id || x.ref === id || x.name === id);
  if (!bulunan) return json({ code: "not_found", message: `kayit yok: ${tur}/${id}` }, 404);
  return json(bulunan);
}

// --- saglayicilar: ekle / sil / test ---

const YEREL = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/;

function guvenliSaglayici(p: ProviderDef) {
  return {
    id: p.id,
    adapter: p.adapter,
    baseUrl: p.baseUrl,
    keyEnv: p.keyEnv ?? "",
    builtin: p.id === "local",
    hasKey: !p.keyEnv || !!process.env[p.keyEnv],
    models: pools.models.filter((m) => m.provider === p.id).length,
  };
}

async function dosyaYaz(yol: string, veri: unknown) {
  await Bun.write(yol, JSON.stringify(veri, null, 2) + "\n");
}

async function anahtarYaz(env: string, deger: string) {
  const dosya = Bun.file(KANCA);
  const mevcut = ((await dosya.exists()) ? await dosya.json() : { keys: {} }) as {
    keys?: Record<string, string>;
  };
  const keys = { ...(mevcut.keys ?? {}), [env]: deger };
  await dosyaYaz(KANCA, { format: "sakai/pools/keys/1", keys });
}

async function havuzYaz() {
  await dosyaYaz(`${POOLS_DIR}/providers.json`, {
    format: "sakai/pools/providers/1",
    providers: pools.providers,
  });
  await dosyaYaz(`${POOLS_DIR}/models.json`, {
    format: "sakai/pools/models/1",
    models: pools.models,
  });
}

function saglayiciAnahtari(p: ProviderDef): string {
  return p.keyEnv ? process.env[p.keyEnv] ?? "" : "";
}

async function saglayiciKaydet(req: Request): Promise<Response> {
  const b = (await govde(req)) ?? {};
  const id = String(b.id ?? "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9_-]{1,23}$/.test(id)) {
    return json({ code: "bad_request", message: "id 2-24 karakter: a-z 0-9 _ -" }, 400);
  }

  const adapter = String(b.adapter ?? "openai").trim();
  if (!["openai", "anthropic", "google"].includes(adapter)) {
    return json({ code: "bad_request", message: "adapter: openai | anthropic | google" }, 400);
  }

  const baseUrl = String(b.baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s]+$/.test(baseUrl)) {
    return json({ code: "bad_request", message: "baseUrl http(s) olmali" }, 400);
  }

  const mevcut = pools.providers.find((p) => p.id === id);
  const anahtar = typeof b.key === "string" ? b.key.trim() : "";
  const yerel = YEREL.test(baseUrl);
  let keyEnv = mevcut?.keyEnv ?? `SAKAI_KEY_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;
  if (anahtar) {
    process.env[keyEnv] = anahtar;
    await anahtarYaz(keyEnv, anahtar);
  }
  // anahtar gerekmeyen saglayici: acikca bos keyEnv ya da yerel adres + anahtar yok
  if (!process.env[keyEnv] && (b.noKey === true || (yerel && !anahtar && !mevcut?.keyEnv))) {
    keyEnv = "";
  }
  if (keyEnv && !process.env[keyEnv]) {
    return json({ code: "bad_request", message: "anahtar gerekli (yerel saglayicilarda bos birakilabilir)" }, 400);
  }

  const yeni: ProviderDef = {
    id,
    adapter,
    baseUrl,
    keyEnv,
    ...(mevcut?.headers ? { headers: mevcut.headers } : {}),
    ...(mevcut?.options ? { options: mevcut.options } : {}),
  };

  const i = pools.providers.findIndex((p) => p.id === id);
  if (i >= 0) pools.providers[i] = yeni;
  else pools.providers.push(yeni);

  let sayi = 0;
  let taramaHatasi: string | null = null;
  try {
    const liste = await tara(yeni, saglayiciAnahtari(yeni));
    const kalan = pools.models.filter((m) => m.provider !== id);
    pools.models.length = 0;
    pools.models.push(...kalan, ...liste);
    sayi = liste.length;
  } catch (e) {
    taramaHatasi = (e as Error).message;
  }

  await havuzYaz();
  modelleriKur();

  return json({
    provider: guvenliSaglayici(yeni),
    models: sayi,
    ...(taramaHatasi ? { scanError: taramaHatasi } : {}),
  });
}

async function saglayiciSil(id: string): Promise<Response> {
  const i = pools.providers.findIndex((p) => p.id === id);
  if (i < 0) return json({ code: "not_found", message: `saglayici yok: ${id}` }, 404);
  if (id === "local") {
    return json({ code: "bad_request", message: "yerlesik saglayici silinemez" }, 400);
  }

  const env = pools.providers[i]!.keyEnv;
  if (env) {
    const dosya = Bun.file(KANCA);
    if (await dosya.exists()) {
      const j = (await dosya.json()) as { keys?: Record<string, string> };
      if (j.keys && env in j.keys) {
        delete j.keys[env];
        await dosyaYaz(KANCA, { format: "sakai/pools/keys/1", keys: j.keys });
        delete process.env[env];
      }
    }
  }

  pools.providers.splice(i, 1);
  const kalan = pools.models.filter((m) => m.provider !== id);
  pools.models.length = 0;
  pools.models.push(...kalan);

  await havuzYaz();
  modelleriKur();
  return json({ ok: true, id });
}

async function saglayiciTest(req: Request, id?: string): Promise<Response> {
  const b = (await govde(req)) ?? {};
  const mevcut = id ? pools.providers.find((p) => p.id === id) : undefined;
  const baseUrl = String(b.baseUrl ?? mevcut?.baseUrl ?? "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\/[^\s]+$/.test(baseUrl)) {
    return json({ ok: false, message: "baseUrl http(s) olmali" }, 400);
  }

  const anahtar =
    (typeof b.key === "string" && b.key.trim()) ||
    (mevcut ? saglayiciAnahtari(mevcut) : "") ||
    "";
  const keyEnv = mevcut?.keyEnv ?? "";
  if (!anahtar && keyEnv && !YEREL.test(baseUrl)) {
    return json({ ok: false, message: "anahtar gerekli" }, 400);
  }

  const hedef: ProviderDef = {
    id: mevcut?.id ?? String(b.id ?? "test").toLowerCase(),
    adapter: mevcut?.adapter ?? String(b.adapter ?? "openai"),
    baseUrl,
    keyEnv: anahtar ? keyEnv || "TEST" : "",
    ...(mevcut?.headers ? { headers: mevcut.headers } : {}),
    ...(mevcut?.options ? { options: mevcut.options } : {}),
  };

  try {
    const liste = await tara(hedef, anahtar);
    return json({ ok: true, count: liste.length, refs: liste.slice(0, 8).map((m) => m.ref) });
  } catch (e) {
    return json({ ok: false, message: (e as Error).message });
  }
}

/** Tum saglayicilarin model listesini tazele (LM Studio yerel dahil). */
async function modelleriYenile(): Promise<Response> {
  const sonuc: { id: string; count?: number; error?: string }[] = [];
  for (const p of pools.providers) {
    const key = saglayiciAnahtari(p);
    if (p.keyEnv && !key) {
      sonuc.push({ id: p.id, error: `anahtar yok: ${p.keyEnv}` });
      continue;
    }
    try {
      const liste = await tara(p, key);
      const kalan = pools.models.filter((m) => m.provider !== p.id);
      pools.models.length = 0;
      pools.models.push(...kalan, ...liste);
      sonuc.push({ id: p.id, count: liste.length });
    } catch (e) {
      sonuc.push({ id: p.id, error: (e as Error).message });
    }
  }
  // kaldirilmis saglayicilarin eski modellerini at
  const gecerli = new Set(pools.providers.map((p) => p.id));
  const temiz = pools.models.filter((m) => gecerli.has(m.provider));
  pools.models.length = 0;
  pools.models.push(...temiz);
  // saglayici sirasini koru (lmstudio ilk -> auto secimde yerel model once)
  const sira = new Map(pools.providers.map((p, i) => [p.id, i]));
  pools.models.sort(
    (a, b) => (sira.get(a.provider) ?? 99) - (sira.get(b.provider) ?? 99) || a.ref.localeCompare(b.ref),
  );
  await havuzYaz();
  modelleriKur();
  return json({ ok: true, providers: sonuc, count: pools.models.length });
}

// --- thread kaydi ---

async function threadOlustur(req: Request): Promise<Response> {
  const b = (await govde(req)) ?? {};
  const t = store.olustur(String(b.title ?? "").slice(0, 80), String(b.project ?? "default"));
  return json(t);
}

async function threadAdlandir(req: Request, id: string): Promise<Response> {
  const b = (await govde(req)) ?? {};
  const ok = store.adlandir(id, String(b.title ?? "").slice(0, 80));
  return ok ? json({ ok: true }) : json({ code: "not_found", message: "thread yok" }, 404);
}

type IceAktarOgesi = { title?: string; messages?: { role: string; content: Block[] }[] };

async function threadIceAktar(req: Request): Promise<Response> {
  const b = (await govde(req)) ?? {};
  const items = Array.isArray(b.items) ? (b.items as IceAktarOgesi[]) : [];
  if (!items.length) return json({ code: "bad_request", message: "items gerekli" }, 400);
  const sayi = store.iceAktar(items);
  return json({ ok: true, threads: items.length, events: sayi });
}

// --- profiller (basit sistem talimati) ---

async function profilKaydet(req: Request): Promise<Response> {
  const b = (await govde(req)) ?? {};
  const id = typeof b.id === "string" ? b.id : undefined;
  try {
    const p = store.profilKaydet(
      id,
      String(b.ad ?? "Profile").slice(0, 60),
      String(b.not ?? b.notlar ?? ""),
    );
    return json(p);
  } catch (e) {
    return json({ code: "bad_request", message: (e as Error).message }, 400);
  }
}

function sonKullaniciMetni(istek: SakaiRequest): string {
  if (!Array.isArray(istek.messages)) return "";
  for (let i = istek.messages.length - 1; i >= 0; i--) {
    const m = istek.messages[i];
    if (!m || m.role !== "user" || !Array.isArray(m.content)) continue;
    return m.content
      .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("\n");
  }
  return "";
}

function istekGecerli(istek: SakaiRequest): boolean {
  const v = istek as unknown as { version?: unknown; messages?: unknown };
  if (v.version !== "v1" || !Array.isArray(v.messages) || !v.messages.length) return false;
  for (const ham of v.messages as { role?: unknown; content?: unknown }[]) {
    if (!ham || (ham.role !== "user" && ham.role !== "assistant" && ham.role !== "tool")) return false;
    if (!Array.isArray(ham.content)) return false;
  }
  return true;
}

// --- tek cagri yolu (akisli / akisli degil) ---

type AracIzi = {
  id: string;
  name: string;
  args?: unknown;
  output?: string;
  isError?: boolean;
  ms?: number;
};

type CevapMeta = {
  model: string;
  usage: { input: number; output: number };
  finish: string;
  ms: number;
  tools?: AracIzi[];
};

function tarifOf(
  model: string,
  t0: number,
  usage: { input: number; output: number },
  finish: string,
  tools?: AracIzi[],
): CevapMeta {
  return {
    model,
    usage,
    finish,
    ms: Date.now() - t0,
    ...(tools?.length ? { tools } : {}),
  };
}

function cevapKaydet(
  threadId: string,
  model: string,
  content: Block[],
  t0: number,
  usage: { input: number; output: number },
  finish: string,
  tools?: AracIzi[],
): string | null {
  const metin = content.filter((b) => b.type === "text");
  if (!metin.length) return null;
  return store.olayEkle(threadId, "assistant", "answer", metin, tarifOf(model, t0, usage, finish, tools));
}

function akisYanit(istek: SakaiRequest, threadId: string | null, regen: boolean, t0: number): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let metin = "";
      let provider = "";
      let native = "";
      const aracIzleri: AracIzi[] = [];
      try {
        for await (const ev of akisDene(istek)) {
          if (ev.type === "start") {
            provider = ev.provider;
            native = ev.native;
            kayit(`stream ${provider}/${native}`);
          } else if (ev.type === "text") {
            metin += ev.text;
          } else if (ev.type === "tool" && ev.phase === "result") {
            aracIzleri.push({
              id: ev.id,
              name: ev.name,
              args: ev.args,
              output: ev.output,
              ...(ev.isError ? { isError: true } : {}),
              ...(ev.ms !== undefined ? { ms: ev.ms } : {}),
            });
          }

          if (ev.type === "done") {
            const model = provider && native ? `${provider}/${native}` : "auto";
            const meta = tarifOf(model, t0, ev.usage, ev.finish, aracIzleri);
            if (threadId && metin.trim()) {
              if (regen) store.sonCevapSil(threadId);
              store.olayEkle(
                threadId,
                "assistant",
                "answer",
                [{ type: "text", text: metin }],
                meta,
              );
            }
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ ...ev, meta })}\n\n`));
            continue;
          }
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
        }
      } catch (e) {
        const err = e as { code?: string; message?: string };
        controller.enqueue(
          encoder.encode(
            `data: ${JSON.stringify({
              type: "error",
              error: { code: err.code ?? "internal", message: err.message ?? "hata" },
            })}\n\n`,
          ),
        );
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });
}

async function cagri(req: Request): Promise<Response> {
  const body = await govde(req);
  if (!body) return json({ code: "bad_request", message: "govde json degil" }, 400);

  // Yeni sadelestirilmis calls govdesi: head + body { config, contexts, tasks }
  if (callsMi(body)) {
    const yeniGovde = body.body && typeof body.body === "object" && !Array.isArray(body.body) ? (body.body as Record<string, unknown>) : null;
    const yeniAyar = yeniGovde?.config && typeof yeniGovde.config === "object" && !Array.isArray(yeniGovde.config)
      ? (yeniGovde.config as Record<string, unknown>)
      : null;
    if (yeniAyar?.stream === true) {
      try {
        const cozum = callsSohbetCoz(body, sakai);
        const govde = (body as { body?: unknown }).body;
        const kapsamHam =
          govde && typeof govde === "object" ? (govde as { scope?: unknown }).scope : undefined;
        const izinli = kapsamAraclari(kapsamHam);
        if (izinli && cozum.istek.tools?.length !== 0) cozum.istek.tools = izinli;
        const threadId = cozum.threadId && store.var(cozum.threadId) ? cozum.threadId : null;
        if (threadId && cozum.kullaniciMetni.trim() && !cozum.regenerate) {
          store.olayEkle(threadId, "user", "message", [{ type: "text", text: cozum.kullaniciMetni }]);
        }
        return akisYanit(cozum.istek, threadId, cozum.regenerate, Date.now());
      } catch (e) {
        const err = e as { code?: string; message?: string };
        const kod = err.code ?? "bad_request";
        return json({ code: kod, message: err.message ?? "hata" }, kod === "llm_error" ? 502 : 400);
      }
    }
    try {
      const cevap = await callsCalistir(body, {
        run: (r) => calistirDene(r),
        models: () => sakai.models(),
      });
      kayit(`call tasks ${cevap.body.meta.model} ${cevap.body.meta.ms}ms`);
      return json(cevap);
    } catch (e) {
      const err = e as { code?: string; message?: string };
      const kod = err.code ?? "bad_request";
      const durum = kod === "llm_error" ? 502 : 400;
      return json({ code: kod, message: err.message ?? "hata" }, durum);
    }
  }

  // Eski/sohbet govdesi (geriye uyumlu): version + messages
  const istek = body as unknown as SakaiRequest;
  if (!istekGecerli(istek)) {
    return json({ code: "bad_request", message: "gecersiz istek: version v1, messages ve roller gerekli" }, 400);
  }

  const threadId = typeof body.threadId === "string" && store.var(body.threadId) ? body.threadId : null;
  const regen = body.regen === true;

  const kullaniciMetni = sonKullaniciMetni(istek);
  if (threadId && kullaniciMetni.trim() && !regen) {
    store.olayEkle(threadId, "user", "message", [{ type: "text", text: kullaniciMetni }]);
  }
  const t0 = Date.now();

  if (!istek.stream) {
    try {
      const cevap = await calistirDene(istek);
      kayit(`call ${cevap.provider}/${cevap.native} ${Date.now() - t0}ms`);
      if (threadId && cevap.content.some((b) => b.type === "text" && b.text.length > 0)) {
        if (regen) store.sonCevapSil(threadId);
        cevapKaydet(
          threadId,
          `${cevap.provider}/${cevap.native}`,
          cevap.content,
          t0,
          cevap.usage,
          cevap.finish,
          cevap.tools,
        );
      }
      return json(cevap);
    } catch (e) {
      const err = e as { code?: string; message?: string; provider?: string };
      return json(
        { code: err.code ?? "internal", message: err.message ?? "hata", provider: err.provider },
        400,
      );
    }
  }

  return akisYanit(istek, threadId, regen, t0);
}

// --- api anahtari / opsiyonel dis kapi ---

const API_KANCA = `${POOLS_DIR}/api-key.json`;

async function anahtarUret(): Promise<string> {
  const anahtar = `sk-sakai-${crypto.randomUUID().replace(/-/g, "")}`;
  await Bun.write(API_KANCA, JSON.stringify({ anahtar }, null, 2) + "\n");
  return anahtar;
}

async function apiAnahtari(): Promise<string> {
  try {
    const j = (await Bun.file(API_KANCA).json()) as { anahtar?: string };
    if (typeof j.anahtar === "string" && j.anahtar.length >= 24) return j.anahtar;
  } catch {}
  return anahtarUret();
}

let API_ANAHTAR = await apiAnahtari();

const IC_KANCA = `${POOLS_DIR}/internal-token.json`;
async function icJetonu(): Promise<string> {
  try {
    const j = (await Bun.file(IC_KANCA).json()) as { jeton?: string };
    if (typeof j.jeton === "string" && j.jeton.length >= 24) return j.jeton;
  } catch {}
  const jeton = `ic-${crypto.randomUUID().replace(/-/g, "")}`;
  await Bun.write(IC_KANCA, JSON.stringify({ jeton }, null, 2) + "\n");
  return jeton;
}
const IC_JETON = await icJetonu();
let HTTP_ACIK = process.env.SAKAI_HTTP === "1";

function apiJson(): Response {
  return json({ acik: HTTP_ACIK, anahtar: API_ANAHTAR });
}

function icdenMi(req: Request): boolean {
  const v = req.headers.get("x-sakai-internal") ?? "";
  return v.length > 0 && v === IC_JETON;
}

function kapiGecer(req: Request): boolean {
  return HTTP_ACIK || icdenMi(req);
}

// anahtar her zaman zorunlu (localhost olsa bile); yalniz /health muaf
function yetkili(req: Request, yol: string): boolean {
  if (yol === "/health") return true;
  const h = req.headers.get("authorization") ?? "";
  const g = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  return g.length > 0 && g === API_ANAHTAR;
}

// --- yonlendirme ---

async function yonlendir(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const yol = url.pathname;

  if (req.method === "OPTIONS") return new Response(null, { status: 204 });

  if (!yetkili(req, yol)) {
    return json({ code: "unauthorized", message: "gecersiz api anahtari" }, 401);
  }
  const kapiMuaf = yol === "/health" || yol === "/sakai/v1/api";
  if (!kapiMuaf && !kapiGecer(req)) {
    return json({ code: "closed", message: "dis kapi kapali (ayarlardan ac)" }, 403);
  }

  if (yol === "/sakai/v1/api") {
    if (req.method === "GET") return apiJson();
    if (req.method === "POST") {
      const b = (await govde(req)) ?? {};
      if (b.revoke === true) API_ANAHTAR = await anahtarUret();
      if (typeof b.acik === "boolean") HTTP_ACIK = b.acik;
      return apiJson();
    }
  }

  if (yol === "/health") return json({ ok: true });

  if (yol === "/sakai/v1/calls" && req.method === "POST") return cagri(req);

  if (yol === "/sakai/v1/models") {
    return json({
      object: "list",
      data: [{ id: "auto", object: "model", owned_by: "sakai" }, ...models.map((m) => ({ id: m.ref, object: "model", owned_by: m.provider }))],
    });
  }

  const parca = yol.split("/").filter(Boolean);

  // profiller
  if (parca[0] === "sakai" && parca[1] === "v1" && parca[2] === "profiles") {
    const id = parca[3];
    if (!id && req.method === "GET") {
      const liste = store.profiller();
      return json({ count: liste.length, items: liste });
    }
    if (!id && req.method === "POST") return profilKaydet(req);
    if (id && req.method === "DELETE") return json({ ok: store.profilSil(decodeURIComponent(id)) });
  }

  // thread kaydi
  if (parca[0] === "sakai" && parca[1] === "v1" && parca[2] === "threads") {
    const id = parca[3];
    if (!id && req.method === "GET") {
      const arsiv = url.searchParams.get("archived") === "1";
      const liste = store.threads(arsiv);
      return json({ count: liste.length, items: liste });
    }
    if (!id && req.method === "POST") return threadOlustur(req);
    if (id === "import" && req.method === "POST") return threadIceAktar(req);
    if (id) {
      const tid = decodeURIComponent(id);
      if (parca[4] === "restore" && req.method === "POST") return json({ ok: store.geriAl(tid) });
      if (req.method === "GET") {
        const detay = store.ac(tid);
        return detay ? json(detay) : json({ code: "not_found", message: "thread yok" }, 404);
      }
      if (req.method === "PATCH") return threadAdlandir(req, tid);
      if (req.method === "DELETE") {
        const kalici = url.searchParams.get("kalici") === "1";
        return json({ ok: store.sil(tid, kalici) });
      }
    }
  }

  // yerel stüdyo motoru (llama.cpp): durum, runtime, model yükle/boşalt, ayar, HF arama/indirme
  if (yol === "/sakai/v1/engine" && req.method === "GET") return json(engine.status());
  if (yol === "/sakai/v1/engine/runtime" && req.method === "POST") {
    const b = (await govde(req)) ?? {};
    const v = b.variant === "cpu" ? "cpu" : "vulkan";
    return json(await engine.runtimeKur(v));
  }
  if (yol === "/sakai/v1/engine/load" && req.method === "POST") {
    const b = (await govde(req)) ?? {};
    void engine.modelYukle({
      ...(typeof b.model === "string" ? { model: b.model } : {}),
      ...(typeof b.ctx === "number" ? { ctx: b.ctx } : {}),
      ...(typeof b.gpuLayers === "number" ? { gpuLayers: b.gpuLayers } : {}),
      ...(typeof b.port === "number" ? { port: b.port } : {}),
    });
    return json({ ok: true, ...engine.status() });
  }
  if (yol === "/sakai/v1/engine/unload" && req.method === "POST") return json(await engine.modelBosalt());
  if (yol === "/sakai/v1/engine/config" && req.method === "POST") {
    const b = (await govde(req)) ?? {};
    return json(await engine.configKaydet(b));
  }
  if (yol === "/sakai/v1/hf/files" && req.method === "GET") {
    const repo = url.searchParams.get("repo") ?? "";
    try {
      return json({ repo, files: await engine.hfDosyalar(repo) });
    } catch (e) {
      return json({ code: "bad_request", message: (e as Error).message }, 400);
    }
  }
  if (yol === "/sakai/v1/hf/search" && req.method === "GET") {
    try {
      return json({ items: await engine.hfAra(url.searchParams.get("q") ?? "") });
    } catch (e) {
      return json({ code: "bad_request", message: (e as Error).message }, 400);
    }
  }
  if (yol === "/sakai/v1/hf/download") {
    if (req.method === "POST") {
      const b = (await govde(req)) ?? {};
      const repo = String(b.repo ?? "").trim();
      if (!repo) return json({ code: "bad_request", message: "repo gerekli" }, 400);
      return json(engine.indirBaslat(repo, typeof b.file === "string" ? b.file : undefined));
    }
    if (req.method === "DELETE") return json(engine.indirIptal());
  }

  // uygulama araclari: calisma alani + tarayici komut kutusu + arac listesi
  if (yol === "/sakai/v1/apps/workspace") {
    if (req.method === "GET") return json({ root: workspaceRoot });
    if (req.method === "POST") {
      const b = (await govde(req)) ?? {};
      const root = String(b.root ?? "").trim();
      if (!root || !existsSync(root) || !statSync(root).isDirectory()) {
        return json({ code: "bad_request", message: "geçerli bir klasör yolu gerekli" }, 400);
      }
      workspaceRoot = yolResolve(root);
      await dosyaYaz(WORKSPACE_KANCA, { root: workspaceRoot });
      kayit(`workspace: ${workspaceRoot}`);
      return json({ ok: true, root: workspaceRoot });
    }
  }
  if (yol === "/sakai/v1/apps/inbox" && req.method === "GET") {
    const items = appInbox.splice(0, appInbox.length);
    return json({ count: items.length, items });
  }
  if (yol === "/sakai/v1/apps/state" && req.method === "GET") {
    const key = new URL(req.url).searchParams.get("key") ?? "";
    if (!key) return json({ error: "key gerekli" }, 400);
    return json({ key, value: appState[key] ?? null });
  }
  if (yol === "/sakai/v1/apps/state" && req.method === "POST") {
    const b = (await govde(req)) ?? {};
    const key = String(b.key ?? "").trim();
    if (!key) return json({ error: "key gerekli" }, 400);
    if (b.value === null || b.value === undefined) delete appState[key];
    else appState[key] = b.value;
    return json({ ok: true, key });
  }
  if (yol === "/sakai/v1/apps/tools" && req.method === "GET") {
    return json({ count: aracTanimlari.length, tools: aracTanimlari.map((t) => ({ name: t.name, description: t.description })) });
  }

  // model havuzunu saglayicilardan yenile (LM Studio dahil)
  if (yol === "/sakai/v1/models/refresh" && req.method === "POST") return modelleriYenile();

  // saglayicilar
  if (parca[0] === "sakai" && parca[1] === "v1" && parca[2] === "providers") {
    const id = parca[3];
    if (id && parca[4] === "test" && req.method === "POST") return saglayiciTest(req, decodeURIComponent(id));
    if (id === "test" && req.method === "POST") return saglayiciTest(req);
    if (!id && req.method === "GET") {
      return json({ count: pools.providers.length, items: pools.providers.map(guvenliSaglayici) });
    }
    if (!id && req.method === "POST") return saglayiciKaydet(req);
    if (id && req.method === "DELETE") return saglayiciSil(decodeURIComponent(id));
  }

  if (parca[0] === "sakai" && parca[1] === "v1" && parca[2] === "pools") {
    const tur = parca[3] ?? "";
    const id = parca[4];
    if (id) return havuzTek(tur, decodeURIComponent(id));
    return havuzListe(tur);
  }

  return json({ code: "not_found", message: `yol yok: ${yol}` }, 404);
}

// CORS basliklari istek basina eklenir (paylasilan nesne yaris durumu yok).
export async function handle(req: Request): Promise<Response> {
  const cors = corsBasliklari(req);
  const yanit = await yonlendir(req);
  const basliklar = new Headers(yanit.headers);
  for (const [k, v] of Object.entries(cors)) basliklar.set(k, v);
  return new Response(yanit.body, { status: yanit.status, statusText: yanit.statusText, headers: basliklar });
}

const sunucu = Bun.serve({
  port: PORT,
  hostname: HOST,
  idleTimeout: IDLE,
  fetch: (req) => handle(req),
});

console.log(`sakai dinliyor: http://${HOST}:${sunucu.port}`);
console.log(`havuz: ${POOLS_DIR} | model: ${pools.models.length} | saglayici: ${pools.providers.length}`);
console.log(`dis kapi: ${HTTP_ACIK ? "acik" : "kapali"}`);
