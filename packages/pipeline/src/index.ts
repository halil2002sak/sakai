// pipeline.ts - sade akis + arac (tool) dongusu: dogrula -> model sec -> cagir -> (araclar) -> cevap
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
  Tool,
  ToolTrace,
  Usage,
} from "@sakai/protocol";
import { VERSION } from "@sakai/protocol";
import { newStreamState, pick, resolve } from "@sakai/registry";
import { isSakaiError, toolCallsOf } from "@sakai/util";
import { anthropic } from "@sakai/adapter-anthropic";
import { google } from "@sakai/adapter-google";
import { openai } from "@sakai/adapter-openai";

const ADAPTERS: Record<string, Adapter> = { openai, anthropic, google };

// modele sizan dusunce etiketleri gorunmesin (Qwen/DeepSeek vb. kucuk modeller <think> uretebilir)
const DUSUNCE = /<think(?:ing)?[^>]*>[\s\S]*?<\/think(?:ing)?>/gi;
const DUSUNCE_ARTIK = /<\/?think(?:ing)?[^>]*>/gi;

const ARAC_NOTU =
  "\n\nYou can use the Sakai app tools (files, terminal, browser, sessions, logs) to inspect or act on the user's computer. " +
  "Call a tool when the task needs it, then answer in plain text.";

export type Deps = {
  registry: Registry;
  fetch: typeof fetch;
  timeoutMs: number;
  /** LLM'e sunulacak uygulama araclari (model tools yetenegine sahipse) */
  tools?: Tool[];
  runTool?: (name: string, args: unknown) => Promise<string>;
  maxToolRounds?: number;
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
    if (!m || (m.role !== "user" && m.role !== "assistant" && m.role !== "tool")) {
      return { code: "bad_request", message: "gecersiz mesaj rolu" };
    }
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
  if (isSakaiError(e)) return e.message?.trim() ? e : { ...e, message: e.code };
  const ad = e instanceof Error ? e.name : "";
  if (ad === "AbortError" || ad === "TimeoutError") {
    return { code: "timeout", message: "sure asildi" };
  }
  const mesaj = e instanceof Error ? e.message.trim() : String(e).trim();
  return { code: "internal", message: mesaj || "bilinmeyen hata" };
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
  // Arac destegi olmayan modelde araclar sessizce cikarilir; duz sohbet calismaya devam eder.
  const destekReq =
    req.tools?.length && !secim.model.capabilities.includes("tools")
      ? { ...req, tools: undefined, toolChoice: undefined }
      : req;
  const destek = adapter.supports(destekReq, secim.model, secim.cfg);
  if (destek) throw destek;
  if (secim.cfg.keyEnv && !secim.cfg.key) {
    throw { code: "auth", message: `anahtar yok: ${secim.cfg.keyEnv}`, provider: secim.cfg.id } satisfies SakaiError;
  }
  return { secim, adapter };
}

function araclarFor(deps: Deps, model: ModelEntry, req: SakaiRequest): Tool[] | undefined {
  if (!model.capabilities.includes("tools")) return undefined;
  // istek kendi arac listesini verdiyse (bos dizi dahil) yalniz onlar sunulur
  if (req.tools !== undefined) return req.tools.length ? req.tools : undefined;
  if (deps.tools?.length) return deps.tools;
  return undefined;
}

function aracTuru(istek: SakaiRequest, deps: Deps): number {
  const ham = istek.maxToolRounds ?? deps.maxToolRounds ?? 6;
  return Math.max(0, Math.min(12, Math.floor(Number.isFinite(ham) ? ham : 6)));
}

function aracIzinliMi(istek: SakaiRequest, ad: string): boolean {
  if (!istek.tools?.length) return false;
  return istek.tools.some((t) => t.name === ad);
}

function istekHazirla(
  deps: Deps,
  req: SakaiRequest,
  model: ModelEntry,
  stream: boolean,
  kirp: boolean,
): SakaiRequest {
  const araclar = araclarFor(deps, model, req);
  const instructions = araclar?.length ? (req.instructions ?? "") + ARAC_NOTU : req.instructions;
  return {
    ...req,
    stream,
    instructions,
    messages: kirp ? mesajKirp(req, model) : req.messages,
    ...(araclar?.length ? { tools: araclar, toolChoice: "auto" as const } : { tools: undefined, toolChoice: undefined }),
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
    if (b.type === "toolCall") return acc;
    if (b.type !== "text") {
      acc.push(b);
      return acc;
    }
    const t = b.text.replace(DUSUNCE, "").replace(DUSUNCE_ARTIK, "").trim();
    if (t) acc.push({ type: "text", text: t });
    return acc;
  }, []);
}

async function aracCalistir(deps: Deps, ad: string, args: unknown): Promise<{ metin: string; hata: boolean }> {
  if (!deps.runTool) return { metin: `Araç çalıştırıcı yok: ${ad}`, hata: true };
  try {
    const sonuc = await deps.runTool(ad, args ?? {});
    return { metin: typeof sonuc === "string" ? sonuc : JSON.stringify(sonuc), hata: false };
  } catch (e) {
    return { metin: `Araç hatası (${ad}): ${e instanceof Error ? e.message : String(e)}`, hata: true };
  }
}

export async function runOnce(deps: Deps, req: SakaiRequest): Promise<SakaiResponse> {
  const { secim, adapter } = hedef(deps, req);
  let mesajlar = mesajKirp(req, secim.model);
  const toplam: Usage = { input: 0, output: 0 };
  const maxTur = aracTuru(req, deps);
  const izler: ToolTrace[] = [];

  for (let tur = 0; tur <= maxTur; tur++) {
    const istek = istekHazirla(deps, { ...req, messages: mesajlar }, secim.model, false, tur === 0);
    const call = adapter.build(istek, secim.model, secim.cfg, req.session ?? "default");
    const out = await deps.fetch(call.url, {
      method: call.method,
      headers: call.headers,
      body: JSON.stringify(call.body),
      signal: AbortSignal.timeout(deps.timeoutMs),
    });
    if (!out.ok) throw adapter.error(out.status, await govdeJson(out), secim.cfg.id);
    const cevap = adapter.parse(await out.json(), secim.model, { provider: secim.cfg.id, alias: secim.alias });
    toplam.input += cevap.usage.input;
    toplam.output += cevap.usage.output;

    const cagrilar = toolCallsOf(cevap.content);
    if (!cagrilar.length || !deps.runTool || !istek.tools?.length || tur === maxTur) {
      return {
        ...cevap,
        content: temizBloklar(cevap.content),
        usage: toplam,
        ...(izler.length ? { tools: izler } : {}),
      };
    }

    mesajlar = [...mesajlar, { role: "assistant", content: cevap.content }];
    // Ayni turda donen arac cagrilari paralel calisir; sonuclar model sirasina gore eklenir.
    const sonuclar = await Promise.all(
      cagrilar.map(async (c) => {
        const izinli = aracIzinliMi(istek, c.name);
        const basla = Date.now();
        const sonuc = izinli ? await aracCalistir(deps, c.name, c.args) : { metin: `Arac izinli degil: ${c.name}`, hata: true };
        return { c, sonuc, ms: Date.now() - basla };
      }),
    );
    for (const { c, sonuc, ms } of sonuclar) {
      izler.push({
        id: c.id,
        name: c.name,
        args: c.args,
        output: sonuc.metin,
        ...(sonuc.hata ? { isError: true } : {}),
        ms,
      });
      mesajlar.push({ role: "tool", callId: c.id, content: [{ type: "text", text: sonuc.metin }] });
    }
  }
  throw { code: "internal", message: "arac turu asildi" } satisfies SakaiError;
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

  let mesajlar = mesajKirp(req, secim.model);
  const toplam: Usage = { input: 0, output: 0 };
  const maxTur = aracTuru(req, deps);
  let ilk = true;

  try {
    for (let tur = 0; tur <= maxTur; tur++) {
      const istek = istekHazirla(deps, { ...req, messages: mesajlar }, secim.model, true, tur === 0);
      const call = adapter.build(istek, secim.model, secim.cfg, req.session ?? "default");
      const out = await deps.fetch(call.url, {
        method: call.method,
        headers: call.headers,
        body: JSON.stringify(call.body),
        signal: AbortSignal.timeout(deps.timeoutMs),
      });
      if (!out.ok) throw adapter.error(out.status, await govdeJson(out), secim.cfg.id);

      const state = newStreamState(req.session ?? "default");
      if (ilk) {
        yield { type: "start", id: state.id, provider: secim.cfg.id, native: secim.model.native };
        ilk = false;
      }

      const reader = out.body?.getReader();
      if (!reader) throw { code: "upstream", message: "akis govdesi yok" } satisfies SakaiError;

      const decoder = new TextDecoder();
      let buf = "";
      let turMetin = "";
      const suz = dusunceSuzgeci();

      const isle = function* (satir: string): Generator<SakaiEvent> {
        for (const ev of adapter.parseEvent(satir.replace(/\r$/, ""), state)) {
          if (ev.type === "text") {
            const temiz = suz.besle(ev.text);
            if (temiz) {
              turMetin += temiz;
              yield { type: "text", text: temiz };
            }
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
      if (sonParca) {
        turMetin += sonParca;
        yield { type: "text", text: sonParca };
      }

      toplam.input += state.usage.input;
      toplam.output += state.usage.output;

      const cagrilar = [...state.tools.values()]
        .filter((t) => t.name)
        .map((t) => {
          let args: unknown = {};
          try {
            args = t.args ? JSON.parse(t.args) : {};
          } catch {
            args = {};
          }
          return { id: t.id, name: t.name, args };
        });

      if (!cagrilar.length || !deps.runTool || !istek.tools?.length || tur === maxTur) {
        yield {
          type: "done",
          finish: state.finish ?? (cagrilar.length ? "tool" : "stop"),
          usage: toplam,
        };
        return;
      }

      const asistanIcerik: Block[] = [
        ...(turMetin.trim() ? [{ type: "text" as const, text: turMetin.trim() }] : []),
        ...cagrilar.map((c) => ({ type: "toolCall" as const, id: c.id, name: c.name, args: c.args })),
      ];
      mesajlar = [...mesajlar, { role: "assistant", content: asistanIcerik }];
      // Ayni turdaki arac cagrilari paralel baslar; sonuc olaylari tamamlanma sirasiyla akar.
      const sonuclar: ({ metin: string; hata: boolean } | undefined)[] = new Array(cagrilar.length);
      const isler = cagrilar.map(async (c, i) => {
        const izinli = aracIzinliMi(istek, c.name);
        const basla = Date.now();
        const sonuc = izinli ? await aracCalistir(deps, c.name, c.args) : { metin: `Arac izinli degil: ${c.name}`, hata: true };
        const sure = Date.now() - basla;
        sonuclar[i] = sonuc;
        return { i, c, sonuc, sure };
      });
      const bekleyen = new Map(isler.map((p, i) => [i, p]));
      while (bekleyen.size > 0) {
        const r = await Promise.race([...bekleyen.values()]);
        bekleyen.delete(r.i);
        yield {
          type: "tool",
          phase: "result",
          index: r.i,
          id: r.c.id,
          name: r.c.name,
          args: r.c.args,
          output: r.sonuc.metin,
          ...(r.sonuc.hata ? { isError: true } : {}),
          ms: r.sure,
        };
      }
      for (let i = 0; i < cagrilar.length; i++) {
        const c = cagrilar[i]!;
        const sonuc = sonuclar[i]!;
        mesajlar.push({ role: "tool", callId: c.id, content: [{ type: "text", text: sonuc.metin }] });
      }
    }
  } catch (e) {
    yield { type: "error", error: toError(e) };
  }
}
