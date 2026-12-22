// calls.ts - sadelestirilmis /sakai/v1/calls istegi: head + body { config, contexts, tasks }.
// Model JSON uretmez; her gorev icin sadece secim veya icerik degeri alinir, JSON'u bu katman kurar.

import type { Block, Message, SakaiRequest, SakaiResponse, Usage } from "@sakai/protocol";
import { VERSION } from "@sakai/protocol";

export type CallsRole = "system" | "user" | "assistant";

export type CallsContext =
  | { type: "text"; role?: CallsRole; text: string }
  | { type: "image" | "audio" | "video"; role?: CallsRole; url: string }
  | { type: "file"; role?: CallsRole; url: string; name?: string };

export type CallsOption = { id: string; description?: string };

export type CallsTask =
  | { kind: "choice"; instruction: string; options: { id: string; description?: string }[]; default?: string; retries?: number }
  | { kind: "score"; instruction: string; levels: { id: string; description?: string }[]; default?: string; retries?: number }
  | { kind: "predicate"; instruction: string; default?: boolean; retries?: number }
  | { kind: "text"; instruction: string; default?: string; retries?: number; maxOutput?: number };

export type CallsRequest = {
  head: { version: "v1" };
  body: {
    config?: { provider?: string; model?: string; temperature?: number; maxOutput?: number };
    contexts?: CallsContext[];
    tasks: Record<string, CallsTask>;
    scope?: unknown;
  };
};

export type CallsResponse = {
  head: { version: "v1" };
  body: {
    output: Record<string, unknown>;
    meta: { provider: string; model: string; usage: Usage; ms: number };
  };
};

export type CallsHataKodu = "bad_request" | "not_found" | "invalid_output" | "llm_error";

export class CallsHatasi extends Error {
  constructor(
    readonly code: CallsHataKodu,
    message: string,
  ) {
    super(message);
    this.name = "CallsHatasi";
  }
}

export type CallsLlm = {
  run(req: SakaiRequest): Promise<SakaiResponse>;
  models(): { ref: string; provider: string; native: string }[];
};

export function callsMi(v: unknown): boolean {
  return v !== null && typeof v === "object" && !Array.isArray(v) && "head" in v && "body" in v;
}

function rec(v: unknown): Record<string, unknown> | null {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function metinAl(v: unknown, alan: string, zorunlu = true): string {
  if (typeof v === "string") {
    const t = v.trim();
    if (t || !zorunlu) return t;
  }
  throw new CallsHatasi("bad_request", `${alan} metin olmali`);
}

function sayiAl(v: unknown, yedek: number, alan: string, min: number, max: number): number {
  if (v === undefined) return yedek;
  if (typeof v !== "number" || !Number.isFinite(v)) throw new CallsHatasi("bad_request", `${alan} sayi olmali`);
  return Math.max(min, Math.min(max, Math.floor(v)));
}

function secenekAl(v: unknown, alan: string): CallsOption[] {
  if (!Array.isArray(v) || !v.length) throw new CallsHatasi("bad_request", `${alan} bos olamaz`);
  const out: CallsOption[] = [];
  const gorulen = new Set<string>();
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    if (typeof x === "string") {
      const id = x.trim();
      if (!id) throw new CallsHatasi("bad_request", `${alan}[${i}] bos`);
      if (gorulen.has(id)) throw new CallsHatasi("bad_request", `${alan} tekrarli id: ${id}`);
      gorulen.add(id);
      out.push({ id });
      continue;
    }
    const o = rec(x);
    if (!o || typeof o.id !== "string" || !o.id.trim()) throw new CallsHatasi("bad_request", `${alan}[${i}] gecersiz`);
    const id = o.id.trim();
    if (gorulen.has(id)) throw new CallsHatasi("bad_request", `${alan} tekrarli id: ${id}`);
    gorulen.add(id);
    const description = typeof o.description === "string" && o.description.trim() ? o.description.trim() : undefined;
    out.push({ id, ...(description ? { description } : {}) });
  }
  return out;
}

function varsayilanSecenek(v: unknown, options: CallsOption[], alan: string): string | undefined {
  if (v === undefined) return undefined;
  if (typeof v !== "string") throw new CallsHatasi("bad_request", `${alan}.default metin olmali`);
  const hit = options.find((o) => o.id === v.trim());
  if (!hit) throw new CallsHatasi("bad_request", `${alan}.default seceneklerden biri degil: ${v}`);
  return hit.id;
}

function medyaBlokAl(c: Record<string, unknown>, i: number): Block {
  const tip = c.type;
  if (tip !== "image" && tip !== "audio" && tip !== "video" && tip !== "file") {
    throw new CallsHatasi("bad_request", `contexts[${i}].type gecersiz: ${String(tip)}`);
  }
  let url = typeof c.url === "string" ? c.url.trim() : "";
  if (!url) {
    const mime = typeof c.mime === "string" ? c.mime.trim() : "";
    const encoding = typeof c.encoding === "string" ? c.encoding.trim().toLowerCase() : "";
    const data = typeof c.data === "string" ? c.data.trim() : "";
    if (!mime || encoding !== "base64" || !data) {
      throw new CallsHatasi("bad_request", `contexts[${i}] icin url veya mime + encoding:"base64" + data gerekli`);
    }
    url = `data:${mime};base64,${data}`;
  }
  if (tip === "file") {
    const name = typeof c.name === "string" && c.name.trim() ? c.name.trim() : undefined;
    return { type: "file", url, ...(name ? { name } : {}) };
  }
  return { type: tip, url };
}

function contextBloklari(v: unknown): Block[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new CallsHatasi("bad_request", "body.contexts dizi olmali");
  const out: Block[] = [];
  for (let i = 0; i < v.length; i++) {
    const c = rec(v[i]);
    if (!c) throw new CallsHatasi("bad_request", `contexts[${i}] nesne olmali`);
    if (c.type === "text") {
      if (typeof c.text !== "string") throw new CallsHatasi("bad_request", `contexts[${i}].text metin olmali`);
      out.push({ type: "text", text: c.text });
      continue;
    }
    out.push(medyaBlokAl(c, i));
  }
  return out;
}

type NormalTask =
  | { key: string; kind: "choice" | "score"; instruction: string; options: CallsOption[]; default?: string; retries: number }
  | { key: string; kind: "predicate"; instruction: string; default?: boolean; retries: number }
  | { key: string; kind: "text"; instruction: string; default?: string; retries: number; maxOutput?: number };

function gorevleriAl(v: unknown): NormalTask[] {
  const obj = rec(v);
  if (!obj || !Object.keys(obj).length) throw new CallsHatasi("bad_request", "body.tasks bos olamaz");
  const out: NormalTask[] = [];
  for (const [key, raw] of Object.entries(obj)) {
    if (!key.trim()) throw new CallsHatasi("bad_request", "task adi bos olamaz");
    const t = rec(raw);
    if (!t) throw new CallsHatasi("bad_request", `tasks.${key} nesne olmali`);
    const kind = t.kind;
    if (kind !== "choice" && kind !== "score" && kind !== "predicate" && kind !== "text") {
      throw new CallsHatasi("bad_request", `tasks.${key}.kind gecersiz: ${String(kind)}`);
    }
    const instruction = metinAl(t.instruction, `tasks.${key}.instruction`);
    const retries = sayiAl(t.retries, 1, `tasks.${key}.retries`, 0, 3);
    if (kind === "choice" || kind === "score") {
      const alan = kind === "score" ? "levels" : "options";
      const options = secenekAl(kind === "score" ? (t.levels ?? t.options) : t.options, `tasks.${key}.${alan}`);
      const varsayilan = varsayilanSecenek(t.default, options, `tasks.${key}`);
      out.push({ key, kind, instruction, options, retries, ...(varsayilan !== undefined ? { default: varsayilan } : {}) });
    } else if (kind === "predicate") {
      if (t.default !== undefined && typeof t.default !== "boolean") {
        throw new CallsHatasi("bad_request", `tasks.${key}.default boolean olmali`);
      }
      out.push({ key, kind, instruction, retries, ...(typeof t.default === "boolean" ? { default: t.default } : {}) });
    } else {
      if (t.default !== undefined && typeof t.default !== "string") {
        throw new CallsHatasi("bad_request", `tasks.${key}.default metin olmali`);
      }
      const maxOutput = t.maxOutput === undefined ? undefined : sayiAl(t.maxOutput, 512, `tasks.${key}.maxOutput`, 1, 8192);
      out.push({
        key,
        kind,
        instruction,
        retries,
        ...(typeof t.default === "string" ? { default: t.default } : {}),
        ...(maxOutput !== undefined ? { maxOutput } : {}),
      });
    }
  }
  return out;
}

type Ayarlar = { provider: string; model: string; temperature: number; maxOutput: number };

function ayarlariAl(v: unknown): Ayarlar {
  if (v === undefined) return { provider: "auto", model: "auto", temperature: 0, maxOutput: 512 };
  const c = rec(v);
  if (!c) throw new CallsHatasi("bad_request", "body.config nesne olmali");
  const provider = typeof c.provider === "string" && c.provider.trim() ? c.provider.trim() : "auto";
  const model = typeof c.model === "string" && c.model.trim() ? c.model.trim() : "auto";
  const temperature = typeof c.temperature === "number" && Number.isFinite(c.temperature) ? c.temperature : 0;
  const maxOutput = sayiAl(c.maxOutput, 512, "body.config.maxOutput", 1, 8192);
  return { provider, model, temperature, maxOutput };
}

function hedefCoz(llm: CallsLlm, ayar: Ayarlar): string | undefined {
  const { provider, model } = ayar;
  if (provider === "auto" && model === "auto") return undefined;
  const liste = llm.models();
  const esles = (x: { provider: string; ref: string; native: string }) =>
    x.ref === model || x.native === model || `${x.provider}/${x.native}` === model;
  if (provider === "auto") {
    const hit = liste.find(esles);
    if (!hit) throw new CallsHatasi("not_found", `model bulunamadi: ${model}`);
    return hit.ref;
  }
  const saglayici = liste.filter((x) => x.provider === provider || x.ref === provider);
  if (!saglayici.length) throw new CallsHatasi("not_found", `provider bulunamadi: ${provider}`);
  if (model === "auto") return saglayici[0]!.ref;
  const hit = saglayici.find(esles);
  if (!hit) throw new CallsHatasi("not_found", `model bulunamadi: ${provider}/${model}`);
  return hit.ref;
}

function temizle(metin: string): string {
  let t = metin.trim();
  const kod = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\s*```$/i.exec(t);
  if (kod?.[1]) t = kod[1].trim();
  if (t.length >= 2) {
    const ilk = t[0];
    const son = t[t.length - 1];
    if ((ilk === '"' && son === '"') || (ilk === "'" && son === "'") || (ilk === "`" && son === "`")) {
      t = t.slice(1, -1).trim();
    }
  }
  return t;
}

function secenekCoz(metin: string, options: CallsOption[]): string | null {
  const t = temizle(metin).replace(/[.,;:!?]+$/g, "").trim();
  if (!t) return null;
  // Ingilizce I/i (HIGH -> hıgh olmasin) ve Turkce İ/ı birlikte eslessin
  const standart = t.toLowerCase();
  const turkce = t.toLocaleLowerCase("tr");
  const hit = options.find((o) => {
    const id = o.id.toLowerCase();
    const idTr = o.id.toLocaleLowerCase("tr");
    return id === standart || idTr === turkce || id === turkce || idTr === standart;
  });
  return hit ? hit.id : null;
}

function predikatCoz(metin: string): boolean | null {
  const t = temizle(metin).replace(/[.!?]+$/g, "").trim();
  const k = t.toLowerCase();
  const ktr = t.toLocaleLowerCase("tr");
  const evet = ["yes", "true", "evet", "1", "dogru", "doğru", "var"];
  const hayir = ["no", "false", "hayir", "hayır", "0", "yanlis", "yanlış", "yok"];
  if (evet.includes(k) || evet.includes(ktr)) return true;
  if (hayir.includes(k) || hayir.includes(ktr)) return false;
  return null;
}

function gorevMetni(task: NormalTask): string {
  if (task.kind === "choice" || task.kind === "score") {
    const satirlar = task.options.map((o) => `- ${o.id}${o.description ? `: ${o.description}` : ""}`).join("\n");
    return `${task.instruction}\n\nOptions:\n${satirlar}\n\nAnswer with ONLY one option id. Do not write JSON or explanation.`;
  }
  if (task.kind === "predicate") {
    return `${task.instruction}\n\nAnswer with ONLY yes or no. Do not write JSON or explanation.`;
  }
  return `${task.instruction}\n\nWrite only the requested content. Do not write JSON or explanation.`;
}

function gorevCevabi(task: NormalTask, ham: string): unknown {
  if (task.kind === "choice" || task.kind === "score") {
    const v = secenekCoz(ham, task.options);
    if (v === null) {
      throw new Error(`answer must be one of: ${task.options.map((o) => o.id).join(", ")}`);
    }
    return v;
  }
  if (task.kind === "predicate") {
    const v = predikatCoz(ham);
    if (v === null) throw new Error("answer must be yes or no");
    return v;
  }
  const t = temizle(ham);
  if (!t) throw new Error("empty text");
  return t;
}

function hataMesaji(task: NormalTask): string {
  if (task.kind === "choice" || task.kind === "score") {
    return `Previous answer was invalid. Answer with ONLY one option id from: ${task.options.map((o) => o.id).join(", ")}.`;
  }
  if (task.kind === "predicate") return "Previous answer was invalid. Answer with ONLY yes or no.";
  return "Previous content was invalid or empty. Write only the requested content.";
}

export async function callsCalistir(raw: unknown, llm: CallsLlm): Promise<CallsResponse> {
  const istek = rec(raw);
  if (!istek) throw new CallsHatasi("bad_request", "istek nesne olmali");
  const head = rec(istek.head);
  if (!head || head.version !== "v1") throw new CallsHatasi("bad_request", "head.version 'v1' olmali");
  const body = rec(istek.body);
  if (!body) throw new CallsHatasi("bad_request", "body nesne olmali");

  const ayar = ayarlariAl(body.config);
  const bloklar = contextBloklari(body.contexts);
  const gorevler = gorevleriAl(body.tasks);
  const hedef = hedefCoz(llm, ayar);

  const cikti: Record<string, unknown> = {};
  const toplam: Usage = { input: 0, output: 0 };
  const basla = Date.now();
  let sonProvider = "";
  let sonModel = "";

  for (const task of gorevler) {
    let sonHata = "";
    let onceki = "";
    let tamam = false;
    const maxDeneme = 1 + task.retries;
    const maxOutput = task.kind === "text" ? (task.maxOutput ?? ayar.maxOutput) : 24;

    for (let deneme = 1; deneme <= maxDeneme && !tamam; deneme++) {
      const ilkIcerik: Block[] = [...bloklar, { type: "text", text: gorevMetni(task) }];
      const mesajlar: Message[] = [{ role: "user", content: ilkIcerik }];
      if (deneme > 1) {
        mesajlar.push(
          { role: "assistant", content: [{ type: "text", text: onceki }] },
          { role: "user", content: [{ type: "text", text: hataMesaji(task) }] },
        );
      }
      const istek2: SakaiRequest = {
        version: VERSION,
        ...(hedef ? { target: hedef } : {}),
        messages: mesajlar,
        tools: [], // gorev cagrilari uygulama araclarini otomatik almasin
        thinking: false,
        params: { temperature: ayar.temperature, maxOutput },
      };
      let cevap: SakaiResponse;
      try {
        cevap = await llm.run(istek2);
      } catch (e) {
        const m = e instanceof Error ? e.message : typeof e === "object" && e !== null && "message" in e ? String((e as { message: unknown }).message) : String(e);
        throw new CallsHatasi("llm_error", `model hatasi (${task.key}): ${m}`);
      }
      toplam.input += cevap.usage?.input ?? 0;
      toplam.output += cevap.usage?.output ?? 0;
      sonProvider = cevap.provider;
      sonModel = `${cevap.provider}/${cevap.native}`;
      const ham = cevap.content
        .filter((b): b is Extract<Block, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      onceki = ham;
      try {
        cikti[task.key] = gorevCevabi(task, ham);
        tamam = true;
      } catch (e) {
        sonHata = e instanceof Error ? e.message : String(e);
      }
    }

    if (!tamam) {
      if (task.default !== undefined) {
        cikti[task.key] = task.default;
      } else {
        throw new CallsHatasi("invalid_output", `'${task.key}' gorevi gecerli deger uretemedi: ${sonHata}`);
      }
    }
  }

  return {
    head: { version: "v1" },
    body: {
      output: cikti,
      meta: {
        provider: sonProvider,
        model: sonModel,
        usage: { ...toplam },
        ms: Date.now() - basla,
      },
    },
  };
}

export type CallsSohbetIstegi = {
  istek: SakaiRequest;
  threadId: string | null;
  regenerate: boolean;
  kullaniciMetni: string;
};

/**
 * Yeni calls govdesinin akisli sohbet yolunu SakaiRequest'e cevirir.
 * contexts rollu mesajlara (system -> instructions, user/assistant -> messages) donusur.
 */
export function callsSohbetCoz(raw: unknown, llm: CallsLlm): CallsSohbetIstegi {
  const istek = rec(raw);
  if (!istek) throw new CallsHatasi("bad_request", "istek nesne olmali");
  const head = rec(istek.head);
  if (!head || head.version !== "v1") throw new CallsHatasi("bad_request", "head.version 'v1' olmali");
  const body = rec(istek.body);
  if (!body) throw new CallsHatasi("bad_request", "body nesne olmali");

  const ayar = ayarlariAl(body.config);
  const cfg = rec(body.config) ?? {};
  if (cfg.stream !== true) throw new CallsHatasi("bad_request", "stream chat icin body.config.stream true olmali");
  const hedef = hedefCoz(llm, ayar);

  const contextsRaw = body.contexts;
  if (!Array.isArray(contextsRaw) || !contextsRaw.length) {
    throw new CallsHatasi("bad_request", "stream chat icin body.contexts bos olamaz");
  }

  const sistemParcalari: string[] = [];
  const mesajlar: Message[] = [];
  const ekle = (rol: "user" | "assistant", blok: Block) => {
    const son = mesajlar[mesajlar.length - 1];
    if (son && son.role === rol) son.content.push(blok);
    else mesajlar.push({ role: rol, content: [blok] });
  };

  for (let i = 0; i < contextsRaw.length; i++) {
    const c = rec(contextsRaw[i]);
    if (!c) throw new CallsHatasi("bad_request", `contexts[${i}] nesne olmali`);
    if (c.type === "text") {
      if (typeof c.text !== "string") throw new CallsHatasi("bad_request", `contexts[${i}].text metin olmali`);
      const rol = c.role === undefined ? "user" : c.role;
      if (rol === "system") {
        sistemParcalari.push(c.text);
      } else if (rol === "user" || rol === "assistant") {
        ekle(rol, { type: "text", text: c.text });
      } else {
        throw new CallsHatasi("bad_request", `contexts[${i}].role gecersiz: ${String(rol)}`);
      }
      continue;
    }
    const blok = medyaBlokAl(c, i);
    const rol = c.role === "assistant" ? "assistant" : "user";
    if (c.role !== undefined && c.role !== "user" && c.role !== "assistant") {
      throw new CallsHatasi("bad_request", `contexts[${i}].role gecersiz: ${String(c.role)}`);
    }
    ekle(rol, blok);
  }

  if (!mesajlar.length) throw new CallsHatasi("bad_request", "contexts en az bir mesaj icermeli");

  const gorevTalimatlari: string[] = [];
  if (body.tasks !== undefined) {
    const tObj = rec(body.tasks);
    if (!tObj) throw new CallsHatasi("bad_request", "body.tasks nesne olmali");
    for (const [key, rawTask] of Object.entries(tObj)) {
      const t = rec(rawTask);
      if (!t || t.kind !== "text") {
        throw new CallsHatasi("bad_request", `stream chat yalnizca text gorevi destekler: ${key}`);
      }
      if (typeof t.instruction === "string" && t.instruction.trim()) gorevTalimatlari.push(t.instruction.trim());
    }
  }

  const talimatParcalari = [...sistemParcalari.filter((s) => s.trim()), ...gorevTalimatlari];
  const instructions = talimatParcalari.length ? talimatParcalari.join("\n\n") : undefined;

  let kullaniciMetni = "";
  for (let i = mesajlar.length - 1; i >= 0; i--) {
    const m = mesajlar[i]!;
    if (m.role !== "user") continue;
    kullaniciMetni = m.content
      .filter((b): b is Extract<Block, { type: "text" }> => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    break;
  }

  const threadId = typeof head.threadId === "string" && head.threadId.trim() ? head.threadId.trim() : null;
  const regenerate = head.regenerate === true;
  const session = typeof cfg.session === "string" && cfg.session.trim() ? cfg.session.trim() : threadId ?? "default";

  const params: NonNullable<SakaiRequest["params"]> = {};
  if (typeof cfg.temperature === "number" && Number.isFinite(cfg.temperature)) params.temperature = cfg.temperature;
  if (typeof cfg.maxOutput === "number" && Number.isFinite(cfg.maxOutput)) {
    params.maxOutput = Math.max(1, Math.min(8192, Math.floor(cfg.maxOutput)));
  }

  const sakaiIstek: SakaiRequest = {
    version: VERSION,
    ...(hedef ? { target: hedef } : {}),
    ...(instructions ? { instructions } : {}),
    session,
    stream: true,
    messages: mesajlar,
    ...(typeof cfg.thinking === "boolean" ? { thinking: cfg.thinking } : {}),
    ...(cfg.tools === false ? { tools: [] } : {}),
    ...(Object.keys(params).length ? { params } : {}),
  };

  return { istek: sakaiIstek, threadId, regenerate, kullaniciMetni };
}
