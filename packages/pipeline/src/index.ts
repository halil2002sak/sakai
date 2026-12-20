// pipeline.ts - en basit akis: dogrula -> model sec -> tek cagri (akisli/akisli degil)
// Kural: ag disaridan gelir (deps.fetch).

import type {
  Adapter,
  Block,
  Message,
  ModelEntry,
  Registry,
  Resolved,
  SakaiError,
  SakaiEvent,
  SakaiRequest,
  SakaiResponse,
  Usage,
} from "@sakai/protocol";
import { VERSION } from "@sakai/protocol";
import { newStreamState, pick, resolve } from "@sakai/registry";
import { isSakaiError } from "@sakai/util";
import { anthropic } from "@sakai/adapter-anthropic";
import { google } from "@sakai/adapter-google";
import { openai } from "@sakai/adapter-openai";

const ADAPTERS: Record<string, Adapter> = { openai, anthropic, google };

// modele sizan dusunce etiketleri gorunmesin (Qwen/DeepSeek vb. kucuk modeller <think> uretebilir)
const DUSUNCE = /<think(?:ing)?[^>]*>[\s\S]*?<\/think(?:ing)?>/gi;
const DUSUNCE_ARTIK = /<\/?think(?:ing)?[^>]*>/gi;

export type Deps = {
  registry: Registry;
  fetch: typeof fetch;
  timeoutMs: number;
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

function toError(e: unknown): SakaiError {
  if (isSakaiError(e)) return e;
  const ad = e instanceof Error ? e.name : "";
  if (ad === "AbortError" || ad === "TimeoutError") {
    return { code: "timeout", message: "sure asildi" };
  }
  return { code: "internal", message: e instanceof Error ? e.message : String(e) };
}

function metinUzunluk(blocks: Block[]): number {
  let n = 0;
  for (const b of blocks) {
    if (b.type === "text") n += b.text.length;
    else if (b.type === "toolCall") n += JSON.stringify(b.args ?? {}).length + b.name.length;
    else n += 256;
  }
  return n;
}

/** Kaba token tahmini: ~4 karakter = 1 token + mesaj basi 4. */
function tahminiToken(m: Message): number {
  return Math.ceil(metinUzunluk(m.content) / 4) + 4;
}

/**
 * Kucuk modeller (orn. 2B, 4k baglam) icin mesajlari baglama sigdirir:
 * sistem talimati + en yeni mesajlar tutulur, eskiler atilir. Sinir yoksa dokunmaz.
 */
export function mesajKirp(req: SakaiRequest, model: ModelEntry): Message[] {
  const sinir = model.limits?.context;
  if (!sinir || sinir <= 0) return req.messages;
  const cikis = Math.min(model.limits?.output ?? 512, Math.floor(sinir * 0.25));
  const talimat = req.instructions ? Math.ceil(req.instructions.length / 4) + 4 : 0;
  let butce = Math.max(256, sinir - cikis - talimat);
  const secilen: Message[] = [];
  for (let i = req.messages.length - 1; i >= 0; i--) {
    const m = req.messages[i]!;
    const t = tahminiToken(m);
    if (t <= butce) {
      secilen.unshift(m);
      butce -= t;
      continue;
    }
    // son (en yeni) mesaj tek basina sigmiyorsa metnini kirp
    if (!secilen.length) {
      const kalanKarakter = Math.max(200, butce * 4);
      const kirpik: Block[] = [];
      let kalan = kalanKarakter;
      for (const b of m.content) {
        if (b.type === "text" && kalan > 0) {
          const parca = b.text.slice(0, kalan);
          kirpik.push({ type: "text", text: parca });
          kalan -= parca.length;
        } else if (b.type !== "text" && kalan > 0) {
          kirpik.push(b);
        }
      }
      if (kirpik.length) secilen.unshift({ ...m, content: kirpik } as Message);
    }
    break;
  }
  return secilen.length ? secilen : req.messages.slice(-1);
}

function hedef(deps: Deps, req: SakaiRequest): { secim: Resolved; adapter: Adapter } {
  const hata = validate(req);
  if (hata) throw hata;

  const ad = req.target ?? "auto";
  let secim: Resolved | SakaiError;
  if (ad === "auto") {
    secim = pick(deps.registry, req);
  } else {
    const tam = resolve(deps.registry, ad);
    secim = tam ?? { code: "not_found", message: `hedef yok: ${ad}` };
  }
  if (isSakaiError(secim)) throw secim;

  const adapter = adapterOf(secim.cfg);
  const destek = adapter.supports(req, secim.model, secim.cfg);
  if (destek) throw destek;
  if (secim.cfg.keyEnv && !secim.cfg.key) {
    throw { code: "auth", message: `anahtar yok: ${secim.cfg.keyEnv}`, provider: secim.cfg.id } satisfies SakaiError;
  }
  return { secim, adapter };
}

function istekHazirla(req: SakaiRequest, model: ModelEntry, stream: boolean): SakaiRequest {
  return {
    ...req,
    stream,
    messages: mesajKirp(req, model),
  };
}

async function govdeJson(out: Response): Promise<unknown> {
  try {
    return await out.json();
  } catch {
    return {};
  }
}

function temizBloklar(content: Block[]): Block[] {
  return content.reduce<Block[]>((acc, b) => {
    if (b.type !== "text") {
      acc.push(b);
      return acc;
    }
    const t = b.text.replace(DUSUNCE, "").replace(DUSUNCE_ARTIK, "").trim();
    if (t) acc.push({ type: "text", text: t });
    return acc;
  }, []);
}

export async function runOnce(deps: Deps, req: SakaiRequest): Promise<SakaiResponse> {
  const { secim, adapter } = hedef(deps, req);
  const istek = istekHazirla(req, secim.model, false);
  const call = adapter.build(istek, secim.model, secim.cfg, req.session ?? "default");
  const out = await deps.fetch(call.url, {
    method: call.method,
    headers: call.headers,
    body: JSON.stringify(call.body),
    signal: AbortSignal.timeout(deps.timeoutMs),
  });
  if (!out.ok) throw adapter.error(out.status, await govdeJson(out), secim.cfg.id);
  const cevap = adapter.parse(await out.json(), secim.model, { provider: secim.cfg.id, alias: secim.alias });
  return { ...cevap, content: temizBloklar(cevap.content) };
}

/** streaming icin <think>... bloklarini parca parca suzer */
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
          const kes = Math.max(0, buf.length - 8);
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
          if (buf.length > 12) buf = buf.slice(buf.length - 12);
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

export async function* runStream(deps: Deps, req: SakaiRequest): AsyncGenerator<SakaiEvent> {
  let secim: Resolved;
  let adapter: Adapter;
  try {
    ({ secim, adapter } = hedef(deps, req));
  } catch (e) {
    yield { type: "error", error: toError(e) };
    return;
  }

  try {
    const istek = istekHazirla(req, secim.model, true);
    const call = adapter.build(istek, secim.model, secim.cfg, req.session ?? "default");
    const out = await deps.fetch(call.url, {
      method: call.method,
      headers: call.headers,
      body: JSON.stringify(call.body),
      signal: AbortSignal.timeout(deps.timeoutMs),
    });
    if (!out.ok) throw adapter.error(out.status, await govdeJson(out), secim.cfg.id);

    const state = newStreamState(req.session ?? "default");
    yield { type: "start", id: state.id, provider: secim.cfg.id, native: secim.model.native };

    const reader = out.body?.getReader();
    if (!reader) throw { code: "upstream", message: "akis govdesi yok" } satisfies SakaiError;

    const decoder = new TextDecoder();
    let buf = "";
    const suz = dusunceSuzgeci();

    const isle = function* (satir: string): Generator<SakaiEvent> {
      for (const ev of adapter.parseEvent(satir.replace(/\r$/, ""), state)) {
        if (ev.type === "text") {
          const temiz = suz.besle(ev.text);
          if (temiz) yield { type: "text", text: temiz };
        } else if (ev.type !== "done") {
          yield ev;
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const satirlar = buf.split("\n");
      buf = satirlar.pop() ?? "";
      for (const satir of satirlar) yield* isle(satir);
    }
    if (buf.trim()) yield* isle(buf);
    const sonParca = suz.bitir();
    if (sonParca) yield { type: "text", text: sonParca };

    yield { type: "done", finish: state.finish ?? "stop", usage: state.usage };
  } catch (e) {
    yield { type: "error", error: toError(e) };
  }
}
