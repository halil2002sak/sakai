// pipeline.ts - tek akis: kontrol -> hedef -> cagir -> (arac) -> cevir
// Kural: ag disaridan gelir (deps.fetch).

import type {
  Block,
  Level,
  Message,
  SakaiError,
  SakaiEvent,
  SakaiRequest,
  SakaiResponse,
  Tool,
  ToolDef,
  Usage,
} from "@sakai/protocol";
import { VERSION } from "@sakai/protocol";
import type { Adapter, Registry, Resolved } from "@sakai/protocol";
import { newStreamState, pickSirali, resolve } from "@sakai/registry";
import { isSakaiError, toolCallsOf } from "@sakai/util";
import { runTool, toolBul } from "@sakai/tools";
import { anthropic } from "@sakai/adapter-anthropic";
import { google } from "@sakai/adapter-google";
import { openai } from "@sakai/adapter-openai";

const ADAPTERS: Record<string, Adapter> = { openai, anthropic, google };
const MAKS_TUR = 4;

// native muhakeme butcesi ve yapay muhakeme turu
const EFFORT_TOKENS: Record<Level, number> = { low: 3000, medium: 5000, high: 8000 };
const TUR_SAYISI: Record<Level, number> = { low: 2, medium: 4, high: 6 };

// modele sizan dusunce etiketleri gorunmesin
const DUSUNCE = /<think(?:ing)?[^>]*>[\s\S]*?<\/think(?:ing)?>/gi;
const DUSUNCE_ARTIK = /<\/?think(?:ing)?[^>]*>/gi;

export function effortTokens(level?: Level): number | null {
  return level ? EFFORT_TOKENS[level] : null;
}

export function roundsOf(req: SakaiRequest): number {
  const lv = req.reasoning?.rounds;
  return lv ? TUR_SAYISI[lv] : 0;
}

function butceNotu(req: SakaiRequest, alias?: string): string {
  const lv = (alias ? req.reasoning?.perModel?.[alias] : undefined) ?? req.reasoning?.effort;
  const n = effortTokens(lv);
  if (!n) return "";
  return `\n\nReasoning budget: keep your internal reasoning within ${n} tokens. Be dense, not long.`;
}

function turNotu(tur: number, toplam: number, butce: number | null): string {
  return (
    `\n\nBefore answering, work through the problem in short notes (step ${tur} of ${toplam}). ` +
    `Write compact plain-text notes${butce ? `, stay under ${butce} tokens` : ""}. ` +
    `The final answer comes later.`
  );
}

function metinOf(r: SakaiResponse): string {
  return r.content
    .filter((b): b is Extract<typeof b, { type: "text" }> => b.type === "text")
    .map((b) => b.text)
    .join("");
}

export type Deps = {
  registry: Registry;
  fetch: typeof fetch;
  timeoutMs: number;
  tools?: ToolDef[];
  runTask?: (name: string, args: unknown) => Promise<unknown>;
  stopTool?: string;
};

const BLOK_TURLERI = new Set(["text", "image", "audio", "video", "file", "toolCall"]);

export function validate(req: SakaiRequest): SakaiError | null {
  if (!req || req.version !== VERSION) {
    return { code: "bad_request", message: "version v1 olmali" };
  }
  if (!Array.isArray(req.messages) || req.messages.length === 0) {
    return { code: "bad_request", message: "messages bos olamaz" };
  }
  for (const m of req.messages) {
    if (!Array.isArray(m.content)) {
      return { code: "bad_request", message: "content dizi olmali" };
    }
    if (m.role === "tool" && !m.callId) {
      return { code: "bad_request", message: "tool mesaji callId ister" };
    }
    for (const b of m.content) {
      if (!BLOK_TURLERI.has(b.type)) {
        return { code: "bad_request", message: `bilinmeyen blok: ${b.type}` };
      }
      if (b.type === "toolCall" && m.role !== "assistant") {
        return { code: "bad_request", message: "toolCall yalniz assistant icinde olur" };
      }
    }
  }
  return null;
}

function adapterOf(cfg: { adapter: string }): Adapter {
  const a = ADAPTERS[cfg.adapter];
  if (!a) throw { code: "internal", message: `bilinmeyen adaptor: ${cfg.adapter}` } satisfies SakaiError;
  return a;
}

function hedefler(reg: Registry, req: SakaiRequest): Resolved[] {
  const ad = req.target ?? "auto";
  if (ad === "auto") {
    const s = pickSirali(reg, req);
    if (isSakaiError(s)) throw s;
    return s;
  }
  const tam = resolve(reg, ad);
  if (tam) return [tam];
  throw { code: "not_found", message: `hedef yok: ${ad}` } satisfies SakaiError;
}

type Hazir = { secim: Resolved; adapter: Adapter };

function hazirlar(deps: Deps, req: SakaiRequest): Hazir[] {
  const hata = validate(req);
  if (hata) throw hata;

  const liste = hedefler(deps.registry, req);
  const hazir: Hazir[] = [];
  let ilkHata: SakaiError | null = null;
  for (const secim of liste) {
    try {
      const adapter = adapterOf(secim.cfg);
      const destek = adapter.supports(req, secim.model, secim.cfg);
      if (destek) throw destek;
      if (!secim.cfg.key) {
        throw {
          code: "auth",
          message: `anahtar yok: ${secim.cfg.keyEnv}`,
          provider: secim.cfg.id,
        } satisfies SakaiError;
      }
      hazir.push({ secim, adapter });
    } catch (e) {
      ilkHata ??= toError(e);
    }
  }
  if (!hazir.length) throw ilkHata ?? ({ code: "unsupported", message: "uygun model yok" } satisfies SakaiError);
  // atlanan (erisimi kapali) modelleri listenin sonuna al
  const ilk = hazir.filter((h) => !atlanmis(h.secim.alias));
  const son = hazir.filter((h) => atlanmis(h.secim.alias));
  return [...ilk, ...son];
}

function hazirla(deps: Deps, req: SakaiRequest): Hazir {
  return hazirlar(deps, req)[0]!;
}

/** erisimi kapali/hatali modelleri kisa sure atla (her istekte ayni hatayi yasama) */
const atlananModeller = new Map<string, number>();
const ATLAMA_MS = 10 * 60_000;
function atlanmis(alias: string): boolean {
  const t = atlananModeller.get(alias);
  if (t === undefined) return false;
  if (Date.now() - t > ATLAMA_MS) {
    atlananModeller.delete(alias);
    return false;
  }
  return true;
}

/** otomatik secimde baska aday denenebilir mi? (ornek: "model access is disabled") */
function yenidenDenenebilir(h: SakaiError): boolean {
  return h.code === "auth" || h.code === "not_found" || h.code === "upstream" || h.code === "rate" || h.code === "unsupported";
}

function toError(e: unknown): SakaiError {
  if (isSakaiError(e)) return e;
  const ad = e instanceof Error ? e.name : "";
  if (ad === "AbortError" || ad === "TimeoutError") {
    return { code: "timeout", message: "sure asildi" };
  }
  return { code: "internal", message: e instanceof Error ? e.message : String(e) };
}

async function govdeJson(out: Response): Promise<unknown> {
  try {
    return await out.json();
  } catch {
    return {};
  }
}

// --- araclar ---

function aracListesi(req: SakaiRequest): Tool[] {
  return req.tools ?? [];
}

async function cagir(
  deps: Deps,
  secim: Resolved,
  adapter: Adapter,
  istek: SakaiRequest,
): Promise<SakaiResponse> {
  const call = adapter.build(istek, secim.model, secim.cfg, istek.session ?? "default");
  const out = await deps.fetch(call.url, {
    method: call.method,
    headers: call.headers,
    body: JSON.stringify(call.body),
    signal: AbortSignal.timeout(deps.timeoutMs),
  });

  if (!out.ok) throw adapter.error(out.status, await govdeJson(out), secim.cfg.id);

  return adapter.parse(await out.json(), secim.model, {
    provider: secim.cfg.id,
    alias: secim.alias,
  });
}

// --- normal istek ---

/** yapay muhakeme turlari: cevap degil not uretir (runOnce ve runStream paylasir) */
async function notTurlari(
  deps: Deps,
  secim: Resolved,
  adapter: Adapter,
  req: SakaiRequest,
): Promise<{ mesajlar: Message[]; ekKullanim: Usage }> {
  const ekKullanim: Usage = { input: 0, output: 0 };
  const turSayisi = roundsOf(req);
  if (turSayisi <= 0) return { mesajlar: req.messages, ekKullanim };
  const butce = effortTokens(req.reasoning?.perModel?.[secim.alias] ?? req.reasoning?.effort);
  let notlar = "";

  for (let tur = 1; tur <= turSayisi; tur++) {
    const istek: SakaiRequest = {
      ...req,
      stream: false,
      tools: undefined,
      toolChoice: undefined,
      instructions: (req.instructions ?? "") + butceNotu(req, secim.alias) + turNotu(tur, turSayisi, butce),
      messages: notlar
        ? [
            ...req.messages,
            { role: "assistant", content: [{ type: "text", text: notlar }] },
            { role: "user", content: [{ type: "text", text: `Notes for step ${tur}/${turSayisi}.` }] },
          ]
        : [
            ...req.messages,
            { role: "user", content: [{ type: "text", text: `Notes for step 1/${turSayisi}.` }] },
          ],
    };
    const out = await cagir(deps, secim, adapter, istek);
    ekKullanim.input += out.usage.input;
    ekKullanim.output += out.usage.output;
    notlar += (notlar ? "\n\n" : "") + metinOf(out);
  }

  const mesajlar: Message[] = notlar.trim()
    ? [
        ...req.messages,
        { role: "assistant", content: [{ type: "text", text: `Reasoning notes:\n${notlar}` }] },
        {
          role: "user",
          content: [
            { type: "text", text: "Use the reasoning notes above. Now answer the user directly. Do not repeat the notes." },
          ],
        },
      ]
    : req.messages;
  return { mesajlar, ekKullanim };
}

/** arac cagrilarini calistir; sohbete eklenecek mesajlari dondur (assistant + tool sonuclari + stopTool notu) */
async function aracDongusu(
  deps: Deps,
  havuz: ToolDef[],
  cagrilar: { id: string; name: string; args: unknown }[],
  asistanIcerik: Block[],
  stopTool: boolean,
): Promise<Message[]> {
  const eklenen: Message[] = [{ role: "assistant", content: asistanIcerik }];
  for (const c of cagrilar) {
    const def = toolBul(havuz, c.name);
    let sonucArac: { content: string; isError?: boolean };
    if (def?.kind === "task") {
      try {
        const v = deps.runTask ? await deps.runTask(def.task ?? def.name, c.args) : null;
        sonucArac = { content: JSON.stringify(v ?? {}) };
      } catch (e) {
        sonucArac = { content: `gorev hatasi: ${(e as Error).message}`, isError: true };
      }
    } else if (def) {
      sonucArac = await runTool(def, c.args, deps.fetch);
    } else {
      sonucArac = { content: `arac havuzda yok: ${c.name}`, isError: true };
    }
    eklenen.push({ role: "tool", callId: c.id, content: [{ type: "text", text: sonucArac.content }] });
  }
  if (stopTool) {
    eklenen.push({
      role: "user",
      content: [{ type: "text", text: `Now give the final answer by calling ${deps.stopTool}. Do not call anything else.` }],
    });
  }
  return eklenen;
}

async function runOnceIle(
  deps: Deps,
  req: SakaiRequest,
  secim: Resolved,
  adapter: Adapter,
): Promise<SakaiResponse> {
  const havuz = deps.tools ?? [];
  const araclar = aracListesi(req);
  const not = await notTurlari(deps, secim, adapter, req);
  let mesajlar = not.mesajlar;
  const ekKullanim = not.ekKullanim;
  let sonuc: SakaiResponse | null = null;

  const topla = (r: SakaiResponse): SakaiResponse => ({
    ...r,
    content: r.content.reduce<Block[]>((acc, b) => {
      if (b.type !== "text") {
        acc.push(b);
      } else {
        const t = b.text.replace(DUSUNCE, "").replace(DUSUNCE_ARTIK, "").trim();
        if (t) acc.push({ type: "text", text: t });
      }
      return acc;
    }, []),
    usage: {
      input: r.usage.input + ekKullanim.input,
      output: r.usage.output + ekKullanim.output,
    },
  });

  for (let tur = 0; tur < MAKS_TUR; tur++) {
    const istek: SakaiRequest = {
      ...req,
      stream: false,
      instructions: (req.instructions ?? "") + butceNotu(req, secim.alias),
      messages: mesajlar,
      ...(araclar.length ? { tools: araclar } : {}),
    };

    sonuc = await cagir(deps, secim, adapter, istek);
    const cagrilar = toolCallsOf(sonuc.content);

    if (!cagrilar.length) return topla(sonuc);
    // durdurucu arac: cevabi model verdi, calistirma.
    if (deps.stopTool && cagrilar.some((c) => c.name === deps.stopTool)) return topla(sonuc);
    if (tur === MAKS_TUR - 1) return topla(sonuc);

    mesajlar = [
      ...mesajlar,
      ...(await aracDongusu(deps, havuz, cagrilar, sonuc.content, Boolean(deps.stopTool))),
    ];
  }

  return topla(sonuc as SakaiResponse);
}

export async function runOnce(deps: Deps, req: SakaiRequest): Promise<SakaiResponse> {
  const adaylar = hazirlar(deps, req);
  let sonHata: SakaiError | null = null;
  for (let i = 0; i < adaylar.length; i++) {
    const a = adaylar[i]!;
    try {
      return await runOnceIle(deps, req, a.secim, a.adapter);
    } catch (e) {
      const h = toError(e);
      sonHata = h;
      if (h.code === "auth" || h.code === "not_found") atlananModeller.set(a.secim.alias, Date.now());
      if (i === adaylar.length - 1 || !yenidenDenenebilir(h)) throw h;
    }
  }
  throw sonHata ?? { code: "internal", message: "model yok" };
}

// --- akis ---

/** streaming icin <think>... bloklarini parca parca suzer (etiketler parca sinirinda bolunebilir) */
function dusunceSuzgeci() {
  let buf = "";
  let ic = false;
  const besle = (parca: string): string => {
    buf += parca;
    let out = "";
    for (;;) {
      if (!ic) {
        const i = buf.search(/<think/i);
        if (i === -1) {
          const kes = Math.max(0, buf.length - 8); // "<think" yarim kalabilir
          out += buf.slice(0, kes);
          buf = buf.slice(kes);
          break;
        }
        out += buf.slice(0, i);
        buf = buf.slice(i);
        const j = buf.indexOf(">");
        if (j === -1) {
          if (buf.length > 40) {
            out += buf;
            buf = "";
          }
          break;
        }
        buf = buf.slice(j + 1);
        ic = true;
      } else {
        const i = buf.search(/<\/think/i);
        if (i === -1) {
          if (buf.length > 12) buf = buf.slice(buf.length - 12); // "</think" yarim kalabilir
          break;
        }
        const j = buf.indexOf(">", i);
        if (j === -1) {
          buf = buf.slice(i);
          break;
        }
        buf = buf.slice(j + 1);
        ic = false;
      }
    }
    return out;
  };
  const bitir = (): string => {
    const out = ic ? "" : buf.replace(DUSUNCE_ARTIK, "");
    buf = "";
    ic = false;
    return out;
  };
  return { besle, bitir };
}

async function* akisIle(
  deps: Deps,
  req: SakaiRequest,
  secim: Resolved,
  adapter: Adapter,
): AsyncGenerator<SakaiEvent> {
  const havuz = deps.tools ?? [];
  const araclar = aracListesi(req);
  // yapay muhakeme turlari (varsa) once sessizce calisir; final cevap yine canli akar
  const not = await notTurlari(deps, secim, adapter, req);
  let mesajlar = not.mesajlar;
  const ekKullanim: Usage = { ...not.ekKullanim };

  for (let tur = 0; tur < MAKS_TUR; tur++) {
    const istek: SakaiRequest = {
      ...req,
      stream: true,
      instructions: (req.instructions ?? "") + butceNotu(req, secim.alias),
      messages: mesajlar,
      ...(araclar.length ? { tools: araclar } : { tools: undefined, toolChoice: undefined }),
    };

    const call = adapter.build(istek, secim.model, secim.cfg, req.session ?? "default");
    const out = await deps.fetch(call.url, {
      method: call.method,
      headers: call.headers,
      body: JSON.stringify(call.body),
      signal: AbortSignal.timeout(deps.timeoutMs),
    });
    if (!out.ok) throw adapter.error(out.status, await govdeJson(out), secim.cfg.id);

    const state = newStreamState(req.session ?? "default");
    if (tur === 0) {
      yield { type: "start", id: state.id, provider: secim.cfg.id, native: secim.model.native };
    }

    const reader = out.body?.getReader();
    if (!reader) throw { code: "upstream", message: "akis govdesi yok" } satisfies SakaiError;

    const decoder = new TextDecoder();
    let buf = "";
    let turMetin = "";
    const suz = dusunceSuzgeci();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const satirlar = buf.split("\n");
      buf = satirlar.pop() ?? "";
      for (const satir of satirlar) {
        for (const ev of adapter.parseEvent(satir.replace(/\r$/, ""), state)) {
          if (ev.type === "text") {
            const temiz = suz.besle(ev.text);
            if (temiz) { turMetin += temiz; yield { type: "text", text: temiz }; }
          } else if (ev.type !== "done") {
            // done'i tur sonunda kullanimla birlikte tek seferde biz veriyoruz
            yield ev;
          }
        }
      }
    }
    if (buf.trim()) {
      for (const ev of adapter.parseEvent(buf.replace(/\r$/, ""), state)) {
        if (ev.type === "text") {
          const temiz = suz.besle(ev.text);
          if (temiz) { turMetin += temiz; yield { type: "text", text: temiz }; }
        } else if (ev.type !== "done") {
          yield ev;
        }
      }
    }
    const sonParca = suz.bitir();
    if (sonParca) { turMetin += sonParca; yield { type: "text", text: sonParca }; }

    const toplamKullanim: Usage = {
      input: ekKullanim.input + state.usage.input,
      output: ekKullanim.output + state.usage.output,
    };
    const cagrilar = [...state.tools.values()]
      .filter((t) => t.name)
      .map((t) => {
        let args: unknown = {};
        try { args = t.args ? JSON.parse(t.args) : {}; } catch { args = {}; }
        return { id: t.id, name: t.name, args };
      });

    if (
      !cagrilar.length ||
      !araclar.length ||
      tur === MAKS_TUR - 1 ||
      (deps.stopTool && cagrilar.some((c) => c.name === deps.stopTool))
    ) {
      yield { type: "done", finish: state.finish ?? (cagrilar.length ? "tool" : "stop"), usage: toplamKullanim };
      return;
    }

    // arac turu: sonuclari ekle, bir sonraki turu yine canli akit
    ekKullanim.input += state.usage.input;
    ekKullanim.output += state.usage.output;
    const asistanIcerik: Block[] = [
      ...(turMetin.trim() ? [{ type: "text" as const, text: turMetin.trim() }] : []),
      ...cagrilar.map((c) => ({ type: "toolCall" as const, id: c.id, name: c.name, args: c.args })),
    ];
    mesajlar = [...mesajlar, ...(await aracDongusu(deps, havuz, cagrilar, asistanIcerik, Boolean(deps.stopTool)))];
  }
}

export async function* runStream(
  deps: Deps,
  req: SakaiRequest,
): AsyncGenerator<SakaiEvent> {
  let adaylar: Hazir[];
  try {
    adaylar = hazirlar(deps, req);
  } catch (e) {
    yield { type: "error", error: toError(e) };
    return;
  }

  let sonHata: SakaiError | null = null;
  for (let i = 0; i < adaylar.length; i++) {
    const a = adaylar[i]!;
    let basladi = false;
    try {
      for await (const ev of akisIle(deps, req, a.secim, a.adapter)) {
        basladi = true;
        yield ev;
      }
      return;
    } catch (e) {
      const h = toError(e);
      sonHata = h;
      if (!basladi && (h.code === "auth" || h.code === "not_found")) atlananModeller.set(a.secim.alias, Date.now());
      if (basladi || i === adaylar.length - 1 || !yenidenDenenebilir(h)) {
        yield { type: "error", error: h };
        return;
      }
    }
  }
  yield { type: "error", error: sonHata ?? { code: "internal", message: "model yok" } };
}
