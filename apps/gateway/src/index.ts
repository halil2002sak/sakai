// server.ts - tek kapi: /sakai/v1
// Port 8520, yalniz 127.0.0.1.

import { Sakai } from "@sakai/sdk";
import type { Block, Capability, Level, Message, ModelDef, ProviderDef, SakaiRequest, TierConfig } from "@sakai/protocol";
import {
  POOLS_DIR,
  amaclariDogrula,
  gorevModeli,
  loadPools,
  loadPurposes,
  loadTiers,
  chatSinirla,
  type PurposeConfig,
} from "@sakai/pools";
import { runTask } from "@sakai/tasks";
import { tara, type ModelTarama } from "@sakai/connect";
import { rec, arr, toolCallsOf } from "@sakai/util";
import { Store } from "./store";

const PORT = Number(process.env.PORT ?? 8520);
const HOST = "127.0.0.1";
const IDLE = 255;

const pools = await loadPools();
let tiers: TierConfig = (await loadTiers()) ?? {
  format: "sakai/pools/tiers/1",
  tiers: { low: { models: [] }, medium: { models: [] }, high: { models: [] } },
};

const store = new Store(process.env.SAKAI_DATA ?? "data/sakai.db");
let purposes: PurposeConfig = await loadPurposes();

// kullanici anahtarlari: .env disinda, git'e girmez
const KANCA = `${POOLS_DIR}/keys.json`;
const kanca = (await Bun.file(KANCA)
  .json()
  .catch(() => null)) as { keys?: Record<string, string> } | null;
for (const [ad, deger] of Object.entries(kanca?.keys ?? {})) {
  if (!process.env[ad]) process.env[ad] = deger;
}

if (!pools.models.length) {
  console.error("model havuzu bos. once: bun run connect");
}

const models: ModelDef[] = [];
let sakai: Sakai;

function etiketTier(tags?: string[]): Level {
  // "Sistem 1" (fast: hizli/refleks) -> low, "Sistem 2" (strong: derin) -> high; ikisi de/neither -> medium
  const g = tags ?? [];
  const strong = g.includes("strong");
  const fast = g.includes("fast");
  if (strong && !fast) return "high";
  if (fast && !strong) return "low";
  return "medium";
}

/** tier gruplari ETIKETLERDEN turetilir (elle model listesi tutulmaz; sadece modality ayarlari tiers.json'da kalir) */
function tierleriKur() {
  for (const k of ["low", "medium", "high"] as Level[]) {
    if (!tiers.tiers[k]) tiers.tiers[k] = { models: [] };
    tiers.tiers[k]!.models = [];
  }
  for (const m of pools.models) {
    const lv = m.tier ?? etiketTier(m.tags);
    tiers.tiers[lv]!.models.push(m.ref);
  }
  modaliteDuzelt();
}

/** modality yardimcilari havuzda olmayan modele isaret ediyorsa uygun bir modele dusur (refresh sonrasi). */
function modaliteDuzelt() {
  const refs = new Set(pools.models.map((m) => m.ref));
  const mod = (tiers.modality ??= { read: {} });
  mod.read ??= {};
  const capSec = (cap: Capability) => pools.models.find((m) => m.caps?.includes(cap))?.ref;
  for (const kind of Object.keys(mod.read) as Array<"image" | "audio" | "video">) {
    const r = (mod.read[kind] ??= { low: "", high: "" });
    for (const lv of ["low", "high"] as const) {
      if (!r[lv] || !refs.has(r[lv]!)) {
        const y = capSec(kind);
        if (y) r[lv] = y;
      }
    }
  }
  if (!mod.write || !refs.has(mod.write)) {
    const yazi =
      pools.models.find((m) => m.tags?.includes("strong") && m.caps?.includes("text")) ??
      pools.models.find((m) => m.caps?.includes("text"));
    if (yazi) mod.write = yazi.ref;
  }
}

function modelleriKur() {
  tierleriKur();
  models.length = 0;
  for (const m of pools.models) models.push({ ...m, tier: m.tier ?? etiketTier(m.tags) });
  sakai = new Sakai({
    providers: pools.providers,
    models,
    tools: pools.tools,
    runTask: (ad, args) => calistirGorev(ad, args),
    keys: process.env as Record<string, string>,
    timeoutMs: 300_000,
  });
}

// gorev calistirici (harici + arac) — karar akisinda state enjekte edilir
async function calistirGorev(ad: string, args: unknown, state?: string): Promise<unknown> {
  const def = pools.tasks.find((t) => t.name === ad);
  if (!def) throw new Error(`gorev yok: ${ad}`);

  // amac havuzunda atanan model varsa o kullanilir
  const secim = gorevModeli(purposes, ad, pools.providers);
  const providerId = secim?.providerId ?? def.provider;

  const sag = pools.providers.find((p) => p.id === providerId);
  if (!sag) throw new Error(`saglayici yok: ${providerId}`);

  const anahtar = process.env[sag.keyEnv] ?? "";
  if (!anahtar) throw new Error(`anahtar yok: ${sag.keyEnv}`);

  const govde = { ...rec(args) } as Record<string, unknown>;
  if (def.kind === "decisions" && !govde.state) govde.state = state ?? "";
  if (def.kind === "rerank" && !govde.query) govde.query = state ?? "";

  // gorev kendi hostunu istiyorsa (rerank) yalniz varsayilan saglayicida uygula
  const ozelHost = providerId === def.provider ? (rec(def.options).baseUrl as string | undefined) : undefined;
  const taban = ozelHost ?? sag.baseUrl;

  return runTask(
    def,
    { baseUrl: taban, key: anahtar, headers: sag.headers, model: secim?.model ?? def.model },
    govde,
  );
}

modelleriKur();

// CORS: yalniz uygulama origin'leri izinli (app://sakai = Electron, http://127.0.0.1:8522 = dev tarayici);
// istegin Origin basligina yansitilir, taban degeri dev UI olarak kalir.
const CORS_IZINLI = new Set(["app://sakai", "http://127.0.0.1:8522", "null"]);
const CORS: Record<string, string> = {
  "access-control-allow-origin": "http://127.0.0.1:8522",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
};
let corsTaban = "http://127.0.0.1:8522";
function corsYansit(req: Request) {
  const o = req.headers.get("origin");
  const taban = o && CORS_IZINLI.has(o) ? o : corsTaban;
  CORS["access-control-allow-origin"] = taban;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...CORS },
  });
}

async function govde(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = await req.json();
    return typeof v === "object" && v !== null ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// --- havuzlar ---

const HAVUZLAR: Record<string, unknown[]> = {
  providers: pools.providers,
  models,
  tools: pools.tools,
  tasks: pools.tasks,
  workflows: pools.workflows,
  agents: pools.agents,
  swarms: pools.swarms,
};

function havuzListe(tur: string): Response {
  const v = HAVUZLAR[tur];
  if (!v) return json({ code: "not_found", message: `havuz yok: ${tur}` }, 404);
  return json({ type: tur, count: v.length, items: v });
}

function havuzTek(tur: string, id: string): Response {
  const v = HAVUZLAR[tur];
  if (!v) return json({ code: "not_found", message: `havuz yok: ${tur}` }, 404);

  const bulunan = (v as Record<string, unknown>[]).find(
    (x) => x.id === id || x.ref === id || x.name === id,
  );
  if (!bulunan) return json({ code: "not_found", message: `kayit yok: ${tur}/${id}` }, 404);
  return json(bulunan);
}

// --- gorevler (sohbet olmayan modeller) ---

async function gorev(req: Request, ad: string): Promise<Response> {
  const def = pools.tasks.find((t) => t.name === ad);
  if (!def) return json({ code: "not_found", message: `gorev yok: ${ad}` }, 404);

  const body = (await govde(req)) ?? {};

  try {
    return json(await calistirGorev(ad, body));
  } catch (e) {
    return json({ code: "upstream", message: (e as Error).message }, 502);
  }
}

// --- karar: bolt + decider + guardrail + pii ---

const KARAR_ARACLARI = ["decider_sor", "guardrail", "pii_cikar", "cevap_ver"];

function refOf(r: { provider: string; native: string }): string {
  return r.native.startsWith(`${r.provider}/`) ? r.native : `${r.provider}/${r.native}`;
}

function metinBirlestir(content: Block[]): string {
  return content
    .filter((b): b is Extract<Block, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
}

type Karar = {
  hakem: string;
  karar: Record<string, unknown> | null;
  secilen?: string;
  icerik?: unknown;
};

async function kararVer(
  state: string,
  opts: { tier?: Level | "auto"; adaylar?: string[] } = {},
): Promise<Karar> {
  const modelRef = process.env.SAKAI_JUDGE ?? "nvidia/nemotron-3.5-bolt-e4b";

  const adaylar = [...new Set((opts.adaylar ?? []).filter(Boolean))];
  const araclar = pools.tools
    .filter((t) => KARAR_ARACLARI.includes(t.name))
    .map((t) => ({ name: t.name, description: t.description, parameters: t.parameters }));

  if (!araclar.length) throw new Error("karar araclari eksik (pools/tools.json)");

  const hakem = new Sakai({
    providers: pools.providers,
    models,
    tools: pools.tools,
    keys: process.env as Record<string, string>,
    timeoutMs: 300_000,
    stopTool: "cevap_ver",
    runTask: (ad, args) => calistirGorev(ad, args, state),
  });

  const adayNotu = adaylar.length
    ? `\n\nAvailable chat models (${opts.tier ?? "any"} tier). Choose exactly one and put its ref in the "model" field of cevap_ver:\n` +
      adaylar.map((a) => `- ${a}`).join("\n")
    : "\n\nDo not fill the model field.";

  const sistem =
    "You are the decision maker. Think carefully. First call decider_sor with the questions you need. " +
    "You may call guardrail to check safety and pii_cikar to extract personal data when useful. " +
    "Give the final answer ONLY by calling cevap_ver. Never write plain text." +
    adayNotu;

  const istek: SakaiRequest = {
    version: "v1",
    target: modelRef,
    stream: false,
    instructions: sistem,
    messages: [{ role: "user", content: [{ type: "text", text: state }] }],
    tools: araclar,
  };

  const sonuc = await hakem.run(istek);
  let cevap = toolCallsOf(sonuc.content).find((c) => c.name === "cevap_ver");

  // model final cevabi vermediyse bir kez zorla
  if (!cevap) {
    const zorla = await hakem.run({
      version: "v1",
      target: modelRef,
      stream: false,
      instructions: `Give the final answer now by calling cevap_ver. Never write plain text.${adayNotu}`,
      messages: [
        { role: "user", content: [{ type: "text", text: state }] },
        { role: "assistant", content: sonuc.content },
        { role: "user", content: [{ type: "text", text: "Call cevap_ver now." }] },
      ],
      tools: araclar.filter((t) => t.name === "cevap_ver"),
    });
    cevap = toolCallsOf(zorla.content).find((c) => c.name === "cevap_ver");
    if (!cevap) {
      return { hakem: refOf(zorla), karar: null, icerik: zorla.content };
    }
  }

  const karar = rec(cevap.args) as Record<string, unknown>;
  const ham = typeof karar.model === "string" ? karar.model : undefined;
  const secilen = ham && (!adaylar.length || adaylar.includes(ham)) ? ham : undefined;

  return { hakem: refOf(sonuc), karar, ...(secilen ? { secilen } : {}) };
}

async function karar(req: Request): Promise<Response> {
  const body = (await govde(req)) ?? {};
  const state = String(body.state ?? body.text ?? "").trim();
  if (!state) return json({ code: "bad_request", message: "state gerekli" }, 400);

  const tier =
    body.tier === "low" || body.tier === "medium" || body.tier === "high" || body.tier === "auto"
      ? body.tier
      : undefined;

  // aday listesi: istekten ya da sikletten
  const verilen = Array.isArray(body.adaylar) ? (body.adaylar as unknown[]).map(String) : [];
  const adaylar = verilen.length
    ? verilen
    : models
        .filter((m) => !tier || tier === "auto" || m.tier === tier)
        .map((m) => m.ref);

  try {
    const sonuc = await kararVer(state, { tier, adaylar });
    return json({ model: sonuc.hakem, tier, ...sonuc });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    return json({ code: err.code ?? "internal", message: err.message ?? "karar hatasi" }, 400);
  }
}

// --- saglayicilar: ekle / sil / test ---

function guvenliSaglayici(p: ProviderDef) {
  return {
    id: p.id,
    adapter: p.adapter,
    baseUrl: p.baseUrl,
    keyEnv: p.keyEnv,
    builtin: p.id === "nvidia" || p.id === "go",
    hasKey: !!process.env[p.keyEnv],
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
  tierleriKur();
  await dosyaYaz(`${POOLS_DIR}/providers.json`, {
    format: "sakai/pools/providers/1",
    providers: pools.providers,
  });
  await dosyaYaz(`${POOLS_DIR}/models.json`, {
    format: "sakai/pools/models/1",
    models: pools.models,
  });
  await dosyaYaz(`${POOLS_DIR}/tiers.json`, tiers);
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
  const keyEnv = mevcut?.keyEnv ?? `SAKAI_KEY_${id.toUpperCase().replace(/[^A-Z0-9]/g, "_")}`;

  const anahtar = typeof b.key === "string" ? b.key.trim() : "";
  if (anahtar) {
    process.env[keyEnv] = anahtar;
    await anahtarYaz(keyEnv, anahtar);
  }
  if (!process.env[keyEnv]) {
    return json({ code: "bad_request", message: "anahtar gerekli" }, 400);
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
    const liste = await tara(yeni, process.env[keyEnv]!);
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
  if (id === "nvidia" || id === "go") {
    return json({ code: "bad_request", message: "yerlesik saglayici silinemez" }, 400);
  }

  const env = pools.providers[i]!.keyEnv;

  // yalniz kullanici anahtari dosyasindaysa sil (.env'e dokunma)
  const dosya = Bun.file(KANCA);
  if (await dosya.exists()) {
    const j = (await dosya.json()) as { keys?: Record<string, string> };
    if (j.keys && env in j.keys) {
      delete j.keys[env];
      await dosyaYaz(KANCA, { format: "sakai/pools/keys/1", keys: j.keys });
      delete process.env[env];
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

  const keyEnv = mevcut?.keyEnv;
  const anahtar =
    (typeof b.key === "string" && b.key.trim()) || (keyEnv ? process.env[keyEnv] : "") || "";
  if (!anahtar) return json({ ok: false, message: "anahtar gerekli" }, 400);

  const hedef: ProviderDef = {
    id: mevcut?.id ?? String(b.id ?? "test").toLowerCase(),
    adapter: mevcut?.adapter ?? String(b.adapter ?? "openai"),
    baseUrl,
    keyEnv: keyEnv ?? "TEST",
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

/** Tum saglayicilarin /models listesini tazele, models.json + tierleri yeniden kur */
async function modelleriYenile(): Promise<Response> {
  const sonuc: { id: string; count?: number; error?: string }[] = [];
  for (const p of pools.providers) {
    const key = p.keyEnv ? process.env[p.keyEnv] ?? "" : "";
    if (!key) {
      sonuc.push({ id: p.id, error: `anahtar yok: ${p.keyEnv ?? "-"}` });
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
  pools.models.sort((a, b) => a.ref.localeCompare(b.ref));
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

// --- persona profilleri ---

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

// --- guvenlik kapisi (istege bagli) ---

function sonKullaniciMetni(istek: SakaiRequest): string {
  for (let i = istek.messages.length - 1; i >= 0; i--) {
    const m = istek.messages[i];
    if (!m || m.role !== "user") continue;
    return m.content
      .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("\n");
  }
  return "";
}

async function guvenliMi(metin: string): Promise<boolean> {
  const def = pools.tasks.find((t) => t.kind === "safety");
  if (!def || !metin.trim()) return true;

  const sag = pools.providers.find((p) => p.id === def.provider);
  if (!sag) return true;

  const anahtar = process.env[sag.keyEnv] ?? "";
  if (!anahtar) return true;

  try {
    const sonuc = (await runTask(
      def,
      { baseUrl: sag.baseUrl, key: anahtar, headers: sag.headers, model: def.model },
      { text: metin },
    )) as { safe?: boolean };
    return sonuc.safe !== false;
  } catch {
    // kontrol duserse is durmaz
    return true;
  }
}

// --- modalite: gorme / duyma yardimcilari ---

type Medya = "image" | "audio" | "video";
const MEDYA = new Set<string>(["image", "audio", "video"]);

const MEDYA_ISTEM =
  "You are a modality reader. Describe the attached media in plain text for another AI that cannot see or hear it. " +
  "Give facts only: objects, people, actions, visible or spoken words, numbers, tone. No opinions. No markdown. Turkish.";

async function medyaResponses(ref: string, kind: Medya, url: string): Promise<string> {
  const i = ref.indexOf("/");
  const pid = i < 0 ? ref : ref.slice(0, i);
  const native = i < 0 ? ref : ref.slice(i + 1);

  const sag = pools.providers.find((p) => p.id === pid);
  if (!sag) throw new Error(`saglayici yok: ${pid}`);

  const anahtar = process.env[sag.keyEnv] ?? "";
  if (!anahtar) throw new Error(`anahtar yok: ${sag.keyEnv}`);

  const icerik: unknown[] =
    kind === "image"
      ? [{ type: "input_image", image_url: url }]
      : [{ type: "input_file", file_url: url }];
  icerik.push({ type: "input_text", text: MEDYA_ISTEM });

  const oturum = rec(sag.options).sessionHeader;
  const r = await fetch(`${sag.baseUrl.replace(/\/+$/, "")}/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${anahtar}`,
      ...(sag.headers ?? {}),
      ...(typeof oturum === "string" ? { [oturum]: "medya" } : {}),
    },
    body: JSON.stringify({ model: native, input: [{ role: "user", content: icerik }] }),
    signal: AbortSignal.timeout(180_000),
  });

  const j = (await r.json()) as Record<string, unknown>;
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${JSON.stringify(rec(j.error)).slice(0, 160)}`);

  const parca: string[] = [];
  for (const o of arr(j.output)) {
    for (const c of arr(rec(o).content)) {
      const t = rec(c).text;
      if (typeof t === "string") parca.push(t);
    }
  }
  return parca.join(" ").trim();
}

const medyaBellek = new Map<string, string>();
const BELLEK_SINIR = 80;

async function medyaAnlat(kind: Medya, url: string, level: Level): Promise<string> {
  const anahtar = `${kind}:${url}`;
  const hazir = medyaBellek.get(anahtar);
  if (hazir) return hazir;

  const oku = tiers?.modality?.read?.[kind];
  const ref = (level === "high" ? oku?.high : oku?.low) ?? oku?.low ?? oku?.high;
  if (!ref) return `[${kind}: ${url}]`;

  let sonuc: string;
  try {
    // responses API: video ve ses icin tek gercek yol
    if (rec(pools.providers.find((p) => p.id === ref.split("/")[0])?.options).responses === true) {
      sonuc = (await medyaResponses(ref, kind, url)) || `[${kind}: bos]`;
    } else {
      const out = await sakai.run({
        version: "v1",
        target: ref,
        stream: false,
        reasoning: { modality: false },
        instructions: MEDYA_ISTEM,
        messages: [
          {
            role: "user",
            content: [
              { type: kind, url } as Block,
              { type: "text", text: "Describe this media." },
            ],
          },
        ],
      });
      sonuc = metinBirlestir(out.content) || `[${kind}: bos]`;
    }
  } catch (e) {
    // hata belleğe girmez, sonra tekrar denenebilir
    return `[${kind}: okunamadi (${(e as Error).message})]`;
  }

  if (medyaBellek.size >= BELLEK_SINIR) medyaBellek.clear();
  medyaBellek.set(anahtar, sonuc);
  return sonuc;
}

async function medyaBrifi(metin: string): Promise<string> {
  const ref = tiers?.modality?.write;
  if (!ref) return metin;
  try {
    const out = await sakai.run({
      version: "v1",
      target: ref,
      stream: false,
      reasoning: { modality: false },
      instructions:
        "Compress the raw media description into a tight factual brief for another AI. " +
        "Keep every fact and number. No opinions. Plain text. Turkish.",
      messages: [{ role: "user", content: [{ type: "text", text: metin }] }],
    });
    return metinBirlestir(out.content) || metin;
  } catch {
    return metin;
  }
}

/** Asil model medyayi gormez; yardimci modeller yaziya cevirir. */
async function modalite(istek: SakaiRequest): Promise<SakaiRequest> {
  if (istek.reasoning?.modality === false) return istek;

  const secilenTier = istek.reasoning?.tier;
  const level: Level =
    secilenTier === "low" || secilenTier === "medium" || secilenTier === "high"
      ? secilenTier
      : "medium";
  let degisti = false;
  const parcalar: string[] = [];
  const messages: Message[] = [];

  for (const m of istek.messages) {
    if (m.role !== "user" || !m.content.some((b) => MEDYA.has(b.type))) {
      messages.push(m);
      continue;
    }

    const content: Block[] = [];
    for (const b of m.content) {
      if (!MEDYA.has(b.type)) {
        content.push(b);
        continue;
      }
      degisti = true;
      const kind = b.type as Medya;
      const d = await medyaAnlat(kind, (b as { url: string }).url, level);
      parcalar.push(`${kind}: ${d}`);
    }
    messages.push({ role: "user", content });
  }

  if (!degisti) return istek;

  let metin = parcalar.join("\n");
  if (level === "high") metin = await medyaBrifi(metin);

  // son kullanici mesajina yazili medya notu ekle
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role === "user") {
      messages[i] = {
        role: "user",
        content: [...m.content, { type: "text", text: `[medya]\n${metin}` }],
      };
      break;
    }
  }

  return { ...istek, messages };
}

// --- cagri ---

function tarifOf(
  model: string,
  istek: SakaiRequest,
  t0: number,
  tools: string[],
  usage: { input: number; output: number },
  finish: string,
) {
  return {
    model,
    tier: istek.reasoning?.tier ?? null,
    effort: istek.reasoning?.effort ?? null,
    passes: istek.reasoning?.rounds ?? null,
    judge: !!istek.reasoning?.judge,
    tools,
    usage,
    finish,
    ms: Date.now() - t0,
  };
}

function cevapKaydet(
  threadId: string,
  model: string,
  content: Block[],
  istek: SakaiRequest,
  t0: number,
  tools: string[],
  usage: { input: number; output: number },
  finish: string,
): string | null {
  const metin = content.filter((b) => b.type === "text");
  if (!metin.length) return null;
  return store.olayEkle(
    threadId,
    "assistant",
    "answer",
    metin,
    tarifOf(model, istek, t0, tools, usage, finish),
  );
}

async function cagri(req: Request): Promise<Response> {
  const body = await govde(req);
  if (!body) return json({ code: "bad_request", message: "govde json degil" }, 400);

  let istek = body as unknown as SakaiRequest;

  // amac havuzu: chat yalniz atanmis modellerden secer
  const sinir = chatSinirla(purposes, models.map((m) => m.ref), istek.reasoning?.enabled);
  if (sinir) {
    istek = { ...istek, reasoning: { ...(istek.reasoning ?? {}), enabled: sinir } };
  }

  const r = istek.reasoning;

  // secim ile medya okuma paralel calisir
  const secimIsi =
    (istek.target ?? "auto") === "auto" && r?.judge
      ? (async () => {
          const adaylar = models
            .filter((m) => !r.tier || r.tier === "auto" || m.tier === r.tier)
            .filter((m) => !r.enabled?.length || r.enabled.includes(m.ref))
            .map((m) => m.ref);
          try {
            return (await kararVer(sonKullaniciMetni(istek), { tier: r.tier, adaylar })).secilen;
          } catch {
            return undefined;
          }
        })()
      : Promise.resolve(undefined);

  // medya: asil model gormez, yardimci model anlatir
  istek = await modalite(istek);

  const secilen = await secimIsi;
  if (secilen) istek = { ...istek, target: secilen };

  if (process.env.SAKAI_SAFETY === "1") {
    const metin = sonKullaniciMetni(istek);
    if (!(await guvenliMi(metin))) {
      return json(
        { code: "bad_request", message: "icerik guvenlik kontrolunden gecmedi" },
        422,
      );
    }
  }

  // thread kaydi
  const threadId =
    typeof body.threadId === "string" && store.var(body.threadId) ? body.threadId : null;
  const regen = body.regen === true;

  const kullaniciMetni = sonKullaniciMetni(istek);
  if (threadId && kullaniciMetni.trim() && !regen) {
    store.olayEkle(threadId, "user", "message", [{ type: "text", text: kullaniciMetni }]);
  }
  const t0 = Date.now();

  if (!istek.stream) {
    try {
      const cevap = await sakai.run(istek);
      if (threadId) {
        if (regen) store.sonCevapSil(threadId);
        cevapKaydet(
          threadId,
          `${cevap.provider}/${cevap.native}`,
          cevap.content,
          istek,
          t0,
          [],
          cevap.usage,
          cevap.finish,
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

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let metin = "";
      let provider = "";
      let native = "";
      const tools = new Set<string>();

      try {
        for await (const ev of sakai.stream(istek)) {
          if (ev.type === "start") {
            provider = ev.provider;
            native = ev.native;
          } else if (ev.type === "text") {
            metin += ev.text;
          } else if (ev.type === "tool" && ev.phase === "start" && ev.name) {
            tools.add(ev.name);
          }

          if (ev.type === "done") {
            const model = provider && native ? `${provider}/${native}` : "auto";
            const meta = tarifOf(model, istek, t0, [...tools], ev.usage, ev.finish);
            if (threadId) {
              if (regen) store.sonCevapSil(threadId);
              store.olayEkle(
                threadId,
                "assistant",
                "answer",
                metin ? [{ type: "text", text: metin }] : [],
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
    headers: { "content-type": "text/event-stream; charset=utf-8", ...CORS },
  });
}

// --- api anahtari / opsiyonel dis kapi ---
// SAKAI_HTTP=0  -> dis kapi kapali (varsayilan: acik, mevcut davranis)
// SAKAI_API_KORUMA=1 -> /health ve /sakai/v1/api haric Bearer anahtari zorunlu

const API_KANCA = `${POOLS_DIR}/api-key.json`;
type ApiDurum = { acik: boolean; anahtar: string; koruma: boolean };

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

// ic jeton: yalniz Electron ana surecini (uygulama ici) tanir; dis dunyaya kapaliyken
// /sakai/v1/* icin "x-sakai-internal" basligi bu jeton olmalidir.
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
let IC_JETON = await icJetonu();
// dis kapi: varsayilan KAPALI (yalniz uygulama ici). Ayarlardan "disariya ac" ile acilir.
let HTTP_ACIK = process.env.SAKAI_HTTP === "1";

function apiJson(): Response {
  return json({ acik: HTTP_ACIK, anahtar: API_ANAHTAR });
}

/** Icerden gelen cagri mi (Electron ana sureci "x-sakai-internal" jetonunu tasir) */
function icdenMi(req: Request): boolean {
  const v = req.headers.get("x-sakai-internal") ?? "";
  return v.length > 0 && v === IC_JETON;
}

/** Dis kapi kapaliyken /sakai/v1/* yalniz iceriden; acikken Bearer yeterli. */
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

export async function handle(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const yol = url.pathname;
  corsYansit(req);

  // CORS preflight anahtarsiz yapilir (tarayici authorization basligi tasimaz)
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  if (!yetkili(req, yol)) {
    return json({ code: "unauthorized", message: "gecersiz api anahtari" }, 401);
  }
  // kapili kapı: /api ve /health haric, dis kapi kapali iken yalniz iceriden
  const kapiMuaf = yol === "/health" || yol === "/sakai/v1/api";
  if (!kapiMuaf && !kapiGecer(req)) {
    return json({ code: "closed", message: "dis kapi kapali (ayarlardan ac)" }, 403);
  }

  // api durumu + anahtar (UI ayarlarda goster/kopyala) — her zaman erisilebilir
  if (yol === "/sakai/v1/api") {
    if (req.method === "GET") return apiJson();
    if (req.method === "POST") {
      const b = (await govde(req)) ?? {};
      if (b.revoke === true) API_ANAHTAR = await anahtarUret();
      if (typeof b.acik === "boolean") HTTP_ACIK = b.acik;
      return apiJson();
    }
  }

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

  if (yol === "/health") return json({ ok: true });

  // tek cagri yolu
  if (yol === "/sakai/v1/calls" && req.method === "POST") return cagri(req);

  // cagrilabilir modeller: tek isim
  if (yol === "/sakai/v1/models") {
    return json({
      object: "list",
      data: [{ id: "auto", object: "model", owned_by: "sakai" }],
    });
  }

  // havuzlar
  const parca = yol.split("/").filter(Boolean);

  // persona profilleri
  if (parca[0] === "sakai" && parca[1] === "v1" && parca[2] === "profiles") {
    const id = parca[3];
    if (!id && req.method === "GET") {
      const liste = store.profiller();
      return json({ count: liste.length, items: liste });
    }
    if (!id && req.method === "POST") return profilKaydet(req);
    if (id && req.method === "DELETE") {
      return json({ ok: store.profilSil(decodeURIComponent(id)) });
    }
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
      if (parca[4] === "restore" && req.method === "POST") {
        return json({ ok: store.geriAl(tid) });
      }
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

  // model havuzunu saglayicilardan yenile (openai-uyumlu /models)
  if (yol === "/sakai/v1/models/refresh" && req.method === "POST") return modelleriYenile();

  // saglayicilar: ekle / sil / test
  if (parca[0] === "sakai" && parca[1] === "v1" && parca[2] === "providers") {
    const id = parca[3];
    if (id && parca[4] === "test" && req.method === "POST") {
      return saglayiciTest(req, decodeURIComponent(id));
    }
    if (id === "test" && req.method === "POST") return saglayiciTest(req);
    if (!id && req.method === "GET") {
      return json({
        count: pools.providers.length,
        items: pools.providers.map(guvenliSaglayici),
      });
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

  // sikletler + modalite yardimcilari
  if (yol === "/sakai/v1/tiers") {
    const sayi: Record<string, number> = {};
    for (const lv of ["low", "medium", "high"]) {
      sayi[lv] = models.filter((m) => m.tier === lv).length;
    }
    return json({ ...(tiers ?? { tiers: {} }), counts: sayi });
  }

  // amac havuzu: oku / kaydet
  if (yol === "/sakai/v1/purposes") {
    if (req.method === "GET") return json({ ...purposes, available: models.map((m) => m.ref) });
    if (req.method === "POST") {
      const gov = await govde(req);
      const sonuc = amaclariDogrula(gov, purposes);
      if (!sonuc.ok) return json({ code: "bad_request", message: sonuc.message }, 400);
      purposes = sonuc.cfg;
      await dosyaYaz(`${POOLS_DIR}/purposes.json`, purposes);
      return json({ ok: true, ...purposes });
    }
  }

  // gorevler
  if (parca[0] === "sakai" && parca[1] === "v1" && parca[2] === "tasks" && parca[3] && req.method === "POST") {
    return gorev(req, decodeURIComponent(parca[3]));
  }

  // karar: bolt + decider
  if (yol === "/sakai/v1/decide" && req.method === "POST") return karar(req);

  return json({ code: "not_found", message: `yol yok: ${yol}` }, 404);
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
