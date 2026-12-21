// @sakai/nodes - JSON tanimli LLM dugumleri ve akislari.
// Kural: her dugum input JSON -> model (varsayilan dusunme kapali) -> output JSON.
// Model gecmisi, arayuzu veya baska dugumleri gormez; zinciri kod yonetir.

import type { Block, Message, SakaiRequest, SakaiResponse, Tool, Usage } from "@sakai/protocol";
import { VERSION } from "@sakai/protocol";

export type JsonSema = {
  type?: string | string[];
  properties?: Record<string, JsonSema>;
  required?: string[];
  additionalProperties?: boolean | JsonSema;
  items?: JsonSema;
  enum?: unknown[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  minItems?: number;
  maxItems?: number;
  description?: string;
  default?: unknown;
};

export type DugumTanimi = {
  id: string;
  description?: string;
  /** Modelin sistem talimati (paylasilan baglam). */
  system?: string;
  /** Kullanici istemi. {{input}}, {{input.alan}} gibi yer tutucular destekler. */
  prompt: string;
  /** Girdi dogrulamasi (opsiyonel). */
  input?: JsonSema;
  /** Uygulamanin olusturacagi JSON ciktisinin semasi (zorunlu). */
  output: JsonSema;
  /**
   * JSON anahtari -> modelin dolduracagi deger talimati.
   * Model JSON uretmez; sadece her alanin deger/icerigini yazar, JSON'u uygulama kurar.
   * Ic ice alanlar icin nokta yolu kullanilir: "ad", "adres.sehir".
   */
  values: Record<string, string>;
  /** Varsayilan false: model dusunmeden dogrudan degeri uretir. */
  thinking?: boolean;
  temperature?: number;
  topP?: number;
  maxOutput?: number;
  seed?: number;
  /** Gecersiz deger sonrasi tekrar deneme sayisi (varsayilan 1). */
  retries?: number;
  /** Bu dugumde izin verilen uygulama araclari (ornek: ["files_list"]). */
  tools?: string[];
  maxToolRounds?: number;
  /** Hedef model ref'i (yoksa cagiranin modeli / auto). */
  model?: string;
};

export type AkisAdimi = {
  node: string;
  /** Adim girdisi; bos ise ilk adimda akis girdisi, sonraki adimlarda onceki cikti. */
  input?: unknown;
};

export type AkisTanimi = {
  id: string;
  description?: string;
  input?: JsonSema;
  output?: JsonSema;
  nodes: DugumTanimi[];
  steps: AkisAdimi[];
};

export type LlmCalistirici = {
  run(req: SakaiRequest): Promise<SakaiResponse>;
};

export type DugumBaglami = {
  llm: LlmCalistirici;
  /** Akista kullanilabilecek tum arac tanimlari; dugum kendi alt kumesini secer. */
  tools?: Tool[];
  model?: string;
};

export type DugumMeta = {
  attempts: number;
  ms: number;
  usage: Usage;
  provider?: string;
  native?: string;
};

export type DugumSonucu = {
  node: string;
  output: unknown;
  meta: DugumMeta;
};

export type AkisSonucu = {
  flow: string;
  output: unknown;
  nodes: Record<string, unknown>;
  meta: {
    ms: number;
    usage: Usage;
    steps: { node: string; ms: number; attempts: number; usage: Usage }[];
  };
};

export type DugumHataKodu = "bad_definition" | "bad_input" | "llm_error" | "invalid_output";

export class DugumHatasi extends Error {
  constructor(
    readonly code: DugumHataKodu,
    message: string,
  ) {
    super(message);
    this.name = "DugumHatasi";
  }
}

function tipAl(v: unknown): string {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}

function tipUyuyor(beklenen: string, gercek: string): boolean {
  if (beklenen === "number" && gercek === "integer") return true;
  return beklenen === gercek;
}

/** Basit JSON Schema dogrulayicisi (harici bagimlilik yok). Hata listesi bos = gecerli. */
export function semaDogrula(sema: JsonSema | undefined, deger: unknown, yol = "$"): string[] {
  if (!sema || typeof sema !== "object") return [];
  const hatalar: string[] = [];

  if (sema.type) {
    const beklenenler = Array.isArray(sema.type) ? sema.type : [sema.type];
    const gercek = tipAl(deger);
    if (!beklenenler.some((t) => tipUyuyor(t, gercek))) {
      hatalar.push(`${yol}: ${beklenenler.join("|")} bekleniyordu, ${gercek} geldi`);
      return hatalar;
    }
  }

  if (Array.isArray(sema.enum) && !sema.enum.some((e) => JSON.stringify(e) === JSON.stringify(deger))) {
    hatalar.push(`${yol}: izin verilen degerlerden biri degil`);
  }

  if (typeof deger === "string") {
    if (typeof sema.minLength === "number" && deger.length < sema.minLength) {
      hatalar.push(`${yol}: en az ${sema.minLength} karakter olmali`);
    }
    if (typeof sema.maxLength === "number" && deger.length > sema.maxLength) {
      hatalar.push(`${yol}: en fazla ${sema.maxLength} karakter olmali`);
    }
  }

  if (typeof deger === "number") {
    if (!Number.isFinite(deger)) hatalar.push(`${yol}: sonlu sayi olmali`);
    if (typeof sema.minimum === "number" && deger < sema.minimum) hatalar.push(`${yol}: en az ${sema.minimum} olmali`);
    if (typeof sema.maximum === "number" && deger > sema.maximum) hatalar.push(`${yol}: en fazla ${sema.maximum} olmali`);
  }

  if (Array.isArray(deger)) {
    if (typeof sema.minItems === "number" && deger.length < sema.minItems) hatalar.push(`${yol}: en az ${sema.minItems} oge olmali`);
    if (typeof sema.maxItems === "number" && deger.length > sema.maxItems) hatalar.push(`${yol}: en fazla ${sema.maxItems} oge olmali`);
    if (sema.items) {
      deger.forEach((oge, i) => hatalar.push(...semaDogrula(sema.items, oge, `${yol}[${i}]`)));
    }
  }

  if (deger !== null && typeof deger === "object" && !Array.isArray(deger)) {
    const obj = deger as Record<string, unknown>;
    for (const k of sema.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) hatalar.push(`${yol}.${k}: zorunlu alan eksik`);
    }
    for (const [k, v] of Object.entries(obj)) {
      const alt = sema.properties?.[k];
      if (alt) {
        hatalar.push(...semaDogrula(alt, v, `${yol}.${k}`));
      } else if (sema.additionalProperties === false) {
        hatalar.push(`${yol}.${k}: izin verilmeyen alan`);
      } else if (sema.additionalProperties && typeof sema.additionalProperties === "object") {
        hatalar.push(...semaDogrula(sema.additionalProperties, v, `${yol}.${k}`));
      }
    }
  }

  return hatalar;
}

function yolBul(kok: unknown, yol: string): unknown {
  if (!yol) return kok;
  let v: unknown = kok;
  for (const parca of yol.split(".")) {
    if (Array.isArray(v)) {
      const i = Number(parca);
      if (!Number.isInteger(i)) return undefined;
      v = v[i];
    } else if (v !== null && typeof v === "object") {
      v = (v as Record<string, unknown>)[parca];
    } else {
      return undefined;
    }
  }
  return v;
}

function metneCevir(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** {{input}}, {{input.alan}}, {{prev.ozet}}, {{nodes.niyet.hedef}} yer tutucularini cozer. */
export function sablonCoz(template: unknown, ctx: Record<string, unknown>): unknown {
  if (typeof template === "string") {
    const tam = /^\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}$/.exec(template.trim());
    if (tam) return yolBul(ctx, tam[1]!);
    return template.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_eski, yol: string) => metneCevir(yolBul(ctx, yol)));
  }
  if (Array.isArray(template)) return template.map((x) => sablonCoz(x, ctx));
  if (template !== null && typeof template === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(template as Record<string, unknown>)) out[k] = sablonCoz(v, ctx);
    return out;
  }
  return template;
}

/** Modelin metninden ilk gecerli JSON degerini cikarir (kod blogu / aciklama olabilir). */
export function jsonAyikla(metin: string): unknown {
  let t = metin.trim();
  if (!t) throw new Error("bos cevap");

  const kodBlogu = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(t);
  if (kodBlogu?.[1]) t = kodBlogu[1].trim();

  try {
    return JSON.parse(t);
  } catch {
    /* ilk JSON parcasini ara */
  }

  let bas = -1;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "{" || t[i] === "[") {
      bas = i;
      break;
    }
  }
  if (bas < 0) throw new Error("cevapta JSON bulunamadi");

  const yigin: string[] = [];
  let metinIcinde = false;
  let kacis = false;
  for (let i = bas; i < t.length; i++) {
    const c = t[i]!;
    if (metinIcinde) {
      if (kacis) kacis = false;
      else if (c === "\\") kacis = true;
      else if (c === '"') metinIcinde = false;
      continue;
    }
    if (c === '"') {
      metinIcinde = true;
    } else if (c === "{" || c === "[") {
      yigin.push(c);
    } else if (c === "}" || c === "]") {
      yigin.pop();
      if (!yigin.length) return JSON.parse(t.slice(bas, i + 1));
    }
  }
  throw new Error("JSON kapanmadi");
}

function sistemTalimati(tanim: DugumTanimi): string {
  const parca: string[] = [];
  if (tanim.system?.trim()) parca.push(tanim.system.trim());
  parca.push(
    "Istekte istenen alanin YALNIZCA degerini/icerigini yaz. " +
      "JSON, suslu parantez, anahtar adi, tirnak, kod blogu, madde isareti veya aciklama ekleme.",
  );
  return parca.join("\n\n");
}

type AlanTuru = "string" | "number" | "integer" | "boolean" | "array";

function alanSemasi(ust: JsonSema, yol: string): JsonSema | null {
  let s: JsonSema | undefined = ust;
  for (const p of yol.split(".")) {
    if (!s || s.type !== "object" || !s.properties?.[p]) return null;
    s = s.properties[p];
  }
  return s ?? null;
}

function alanTuru(sema: JsonSema): AlanTuru {
  const t = Array.isArray(sema.type) ? sema.type[0] : sema.type;
  if (t === "string" || t === "number" || t === "integer" || t === "boolean") return t;
  if (t === "array") {
    const it = sema.items;
    const itT = it ? (Array.isArray(it.type) ? it.type[0] : it.type) : undefined;
    if (it && (itT === "string" || itT === "number" || itT === "integer" || itT === "boolean")) return "array";
  }
  throw new DugumHatasi("bad_definition", `Desteklenmeyen alan semasi: ${JSON.stringify(sema)}`);
}

function alanTalimati(talimat: string, sema: JsonSema): string {
  const tur = alanTuru(sema);
  const parca = [talimat.trim()];
  const enumDeger = Array.isArray(sema.enum) ? sema.enum.map((v) => String(v)).join(", ") : "";
  if (enumDeger) parca.push(`Izin verilen degerler: ${enumDeger}. Yalnizca birini yaz.`);
  if (tur === "number" || tur === "integer") parca.push("Yalnizca sayi yaz.");
  if (tur === "boolean") parca.push("Yalnizca true veya false yaz.");
  if (tur === "array") {
    const it = sema.items!;
    const itEnum = Array.isArray(it.enum) ? it.enum.map((v) => String(v)).join(", ") : "";
    parca.push(itEnum ? `Her satira izin verilen degerlerden birini yaz: ${itEnum}.` : "Her satira bir deger yaz; baska aciklama yazma.");
  }
  return `Gorev: ${parca.join(" ")}`;
}

function temizIcerik(ham: string): string {
  let t = ham.trim();
  const kod = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\s*```$/i.exec(t);
  if (kod?.[1]) t = kod[1].trim();
  if (t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")) || (t.startsWith("`") && t.endsWith("`")))) {
    t = t.slice(1, -1).trim();
  }
  return t;
}

function degerCoz(ham: string, sema: JsonSema, alan: string): unknown {
  const tur = alanTuru(sema);
  const temiz = temizIcerik(ham);
  if (!temiz) throw new Error(`${alan}: bos deger`);

  if (tur === "array") {
    const it = sema.items!;
    const satirlar = temiz
      .split(/\r?\n/)
      .map((s) => s.trim().replace(/^(?:[-*•]|\d+[.)])\s*/, "").trim())
      .filter(Boolean);
    if (!satirlar.length) throw new Error(`${alan}: en az bir satir gerekli`);
    return satirlar.map((satir) => degerCoz(satir, it, alan));
  }

  if (tur === "string") {
    if (Array.isArray(sema.enum)) {
      const sade = temiz.replace(/[.,;:]+$/g, "").trim();
      const eslesen = sema.enum.find((e) => String(e).toLocaleLowerCase("tr") === sade.toLocaleLowerCase("tr"));
      if (eslesen === undefined) {
        throw new Error(`izin verilen degerlerden biri degil: ${sema.enum.map((v) => String(v)).join(", ")}`);
      }
      return eslesen;
    }
    return temiz;
  }

  if (tur === "number" || tur === "integer") {
    const s = temiz.replace(/\s+/g, "").replace(",", ".");
    const n = Number(s);
    if (!s || !Number.isFinite(n)) throw new Error("sayi bekleniyordu");
    return n;
  }

  if (tur === "boolean") {
    const k = temiz.toLocaleLowerCase("tr").replace(/[.!]+$/g, "").trim();
    if (["true", "evet", "1", "yes", "acik", "açık", "var"].includes(k)) return true;
    if (["false", "hayir", "hayır", "0", "no", "kapali", "kapalı", "yok"].includes(k)) return false;
    throw new Error("true veya false bekleniyordu");
  }

  throw new Error("desteklenmeyen alan turu");
}

function derinAyarla(kok: Record<string, unknown>, yol: string, deger: unknown): void {
  const parcalar = yol.split(".");
  let hedef = kok;
  for (let i = 0; i < parcalar.length - 1; i++) {
    const p = parcalar[i]!;
    const mevcut = hedef[p];
    if (mevcut && typeof mevcut === "object" && !Array.isArray(mevcut)) {
      hedef = mevcut as Record<string, unknown>;
    } else {
      const yeni: Record<string, unknown> = {};
      hedef[p] = yeni;
      hedef = yeni;
    }
  }
  hedef[parcalar[parcalar.length - 1]!] = deger;
}

function aracListesi(tanim: DugumTanimi, ctx: DugumBaglami): Tool[] | undefined {
  if (!Array.isArray(tanim.tools) || !tanim.tools.length) return undefined;
  const mevcut = ctx.tools ?? [];
  const istenen = [...new Set(tanim.tools.filter((x): x is string => typeof x === "string"))];
  const secilen = mevcut.filter((t) => istenen.includes(t.name));
  const eksik = istenen.filter((ad) => !secilen.some((t) => t.name === ad));
  if (eksik.length) throw new DugumHatasi("bad_definition", `Tanimsiz arac(lar): ${eksik.join(", ")}`);
  return secilen;
}

function sinirliSayi(v: unknown, varsayilan: number, min: number, max: number): number {
  const n = typeof v === "number" && Number.isFinite(v) ? Math.floor(v) : varsayilan;
  return Math.max(min, Math.min(max, n));
}

/** Tek dugumu calistirir: input JSON -> her alan icin model degeri -> uygulama JSON'u kurar. */
export async function dugumCalistir(
  tanim: DugumTanimi,
  girdi: unknown,
  ctx: DugumBaglami,
): Promise<DugumSonucu> {
  if (!tanim || typeof tanim !== "object") throw new DugumHatasi("bad_definition", "Dugum tanimi nesne olmali");
  if (typeof tanim.id !== "string" || !tanim.id.trim()) throw new DugumHatasi("bad_definition", "Dugum id gerekli");
  if (typeof tanim.prompt !== "string" || !tanim.prompt.trim()) throw new DugumHatasi("bad_definition", "Dugum prompt gerekli");
  if (!tanim.output || typeof tanim.output !== "object") throw new DugumHatasi("bad_definition", "Dugum output semasi gerekli");
  if (!tanim.values || typeof tanim.values !== "object" || Array.isArray(tanim.values) || !Object.keys(tanim.values).length) {
    throw new DugumHatasi("bad_definition", "Dugum values tanimi gerekli (alan -> deger talimati)");
  }

  const alanlar: { anahtar: string; talimat: string; sema: JsonSema }[] = [];
  for (const [anahtar, talimat] of Object.entries(tanim.values)) {
    if (typeof talimat !== "string" || !talimat.trim()) {
      throw new DugumHatasi("bad_definition", `values.${anahtar} icin talimat metni gerekli`);
    }
    const sema = alanSemasi(tanim.output, anahtar);
    if (!sema) throw new DugumHatasi("bad_definition", `values.${anahtar} output semasinda bulunamadi`);
    alanTuru(sema); // desteklenmeyen semayi basinda yakala
    alanlar.push({ anahtar, talimat, sema });
  }
  for (const gerekli of tanim.output.required ?? []) {
    if (!alanlar.some((a) => a.anahtar === gerekli || a.anahtar.startsWith(`${gerekli}.`))) {
      throw new DugumHatasi("bad_definition", `Zorunlu cikti alani icin values tanimi yok: ${gerekli}`);
    }
  }

  if (tanim.input) {
    const hatalar = semaDogrula(tanim.input, girdi);
    if (hatalar.length) throw new DugumHatasi("bad_input", `Girdi semaya uymuyor: ${hatalar.join("; ")}`);
  }

  const araclar = aracListesi(tanim, ctx);
  const maxDeneme = 1 + sinirliSayi(tanim.retries, 1, 0, 3);
  const basla = Date.now();
  const toplam: Usage = { input: 0, output: 0 };
  let toplamCagri = 0;
  let sonProvider: string | undefined;
  let sonNative: string | undefined;

  const hamPrompt = sablonCoz(tanim.prompt, { input: girdi });
  const baglam = typeof hamPrompt === "string" ? hamPrompt : JSON.stringify(hamPrompt, null, 2);
  const params: NonNullable<SakaiRequest["params"]> = {
    temperature: tanim.temperature ?? 0,
    maxOutput: tanim.maxOutput ?? 512,
  };
  if (tanim.topP !== undefined) params.topP = tanim.topP;
  if (tanim.seed !== undefined) params.seed = tanim.seed;
  const hedef = tanim.model ?? ctx.model;
  const cikti: Record<string, unknown> = {};

  for (const alan of alanlar) {
    const hamTalimat = sablonCoz(alan.talimat, { input: girdi });
    const talimatMetni = typeof hamTalimat === "string" ? hamTalimat : JSON.stringify(hamTalimat);
    const ilkMesaj = `${baglam}\n\n${alanTalimati(talimatMetni, alan.sema)}`;
    let oncekiHam = "";
    let sonHata = "";
    let tamam = false;

    for (let deneme = 1; deneme <= maxDeneme && !tamam; deneme++) {
      const mesajlar: Message[] = [{ role: "user", content: [{ type: "text", text: ilkMesaj }] }];
      if (deneme > 1) {
        mesajlar.push(
          { role: "assistant", content: [{ type: "text", text: oncekiHam }] },
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Onceki cevap gecerli degildi: ${sonHata}\nYalnizca istenen degeri yaz; JSON veya aciklama ekleme.`,
              },
            ],
          },
        );
      }

      const istek: SakaiRequest = {
        version: VERSION,
        ...(hedef ? { target: hedef } : {}),
        instructions: sistemTalimati(tanim),
        messages: mesajlar,
        thinking: tanim.thinking ?? false,
        params,
        ...(araclar?.length
          ? {
              tools: araclar,
              toolChoice: "auto" as const,
              maxToolRounds: sinirliSayi(tanim.maxToolRounds, 1, 0, 4),
            }
          : {}),
      };

      let cevap: SakaiResponse;
      try {
        cevap = await ctx.llm.run(istek);
        toplamCagri++;
      } catch (e) {
        const m = e instanceof Error ? e.message : typeof e === "object" && e !== null && "message" in e ? String((e as { message: unknown }).message) : String(e);
        throw new DugumHatasi("llm_error", `Model hatasi (${tanim.id}/${alan.anahtar}): ${m}`);
      }

      sonProvider = cevap.provider;
      sonNative = cevap.native;
      toplam.input += cevap.usage?.input ?? 0;
      toplam.output += cevap.usage?.output ?? 0;
      const hamMetin = cevap.content
        .filter((b): b is Extract<Block, { type: "text" }> => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      oncekiHam = hamMetin;

      if (!hamMetin) {
        sonHata = "bos cevap";
        continue;
      }

      try {
        const deger = degerCoz(hamMetin, alan.sema, alan.anahtar);
        const hatalar = semaDogrula(alan.sema, deger);
        if (hatalar.length) {
          sonHata = hatalar.slice(0, 4).join("; ");
          continue;
        }
        derinAyarla(cikti, alan.anahtar, deger);
        tamam = true;
      } catch (e) {
        sonHata = e instanceof Error ? e.message : String(e);
      }
    }

    if (!tamam) {
      throw new DugumHatasi(
        "invalid_output",
        `'${tanim.id}' dugumu '${alan.anahtar}' alani icin gecerli deger uretemedi: ${sonHata}`,
      );
    }
  }

  const sonHatalar = semaDogrula(tanim.output, cikti);
  if (sonHatalar.length) {
    throw new DugumHatasi("invalid_output", `Dugum ciktisi semaya uymuyor: ${sonHatalar.join("; ")}`);
  }

  return {
    node: tanim.id,
    output: cikti,
    meta: {
      attempts: toplamCagri,
      ms: Date.now() - basla,
      usage: { ...toplam },
      provider: sonProvider,
      native: sonNative,
    },
  };
}

/** JSON tanimli akisi sirayla calistirir; bir dugumun ciktisi sonraki adimin girdisi olabilir. */
export async function akisCalistir(
  akis: AkisTanimi,
  girdi: unknown,
  ctx: DugumBaglami,
): Promise<AkisSonucu> {
  if (!akis || typeof akis !== "object") throw new DugumHatasi("bad_definition", "Akis tanimi nesne olmali");
  if (typeof akis.id !== "string" || !akis.id.trim()) throw new DugumHatasi("bad_definition", "Akis id gerekli");
  if (!Array.isArray(akis.nodes) || !akis.nodes.length) throw new DugumHatasi("bad_definition", "Akis nodes listesi bos olamaz");
  if (!Array.isArray(akis.steps) || !akis.steps.length) throw new DugumHatasi("bad_definition", "Akis steps listesi bos olamaz");

  if (akis.input) {
    const hatalar = semaDogrula(akis.input, girdi);
    if (hatalar.length) throw new DugumHatasi("bad_input", `Akis girdisi semaya uymuyor: ${hatalar.join("; ")}`);
  }

  const harita = new Map<string, DugumTanimi>();
  for (const n of akis.nodes) {
    if (!n || typeof n !== "object" || typeof n.id !== "string" || !n.id.trim()) {
      throw new DugumHatasi("bad_definition", "Akis icindeki her dugumun id alani olmali");
    }
    if (harita.has(n.id)) throw new DugumHatasi("bad_definition", `Ayni id'li dugum birden fazla: ${n.id}`);
    harita.set(n.id, n);
  }

  const basla = Date.now();
  const toplam: Usage = { input: 0, output: 0 };
  const ciktilar: Record<string, unknown> = {};
  const adimMeta: { node: string; ms: number; attempts: number; usage: Usage }[] = [];
  let onceki: unknown = girdi;

  for (let i = 0; i < akis.steps.length; i++) {
    const adim = akis.steps[i];
    if (!adim || typeof adim !== "object" || typeof adim.node !== "string") {
      throw new DugumHatasi("bad_definition", `Adim ${i + 1} gecersiz`);
    }
    const dugum = harita.get(adim.node);
    if (!dugum) throw new DugumHatasi("bad_definition", `Adimdaki dugum bulunamadi: ${adim.node}`);

    const adimGirdisi =
      adim.input === undefined
        ? i === 0
          ? girdi
          : onceki
        : sablonCoz(adim.input, { input: girdi, prev: onceki, nodes: ciktilar });

    const sonuc = await dugumCalistir(dugum, adimGirdisi, ctx);
    ciktilar[dugum.id] = sonuc.output;
    onceki = sonuc.output;
    toplam.input += sonuc.meta.usage.input;
    toplam.output += sonuc.meta.usage.output;
    adimMeta.push({ node: dugum.id, ms: sonuc.meta.ms, attempts: sonuc.meta.attempts, usage: sonuc.meta.usage });
  }

  if (akis.output) {
    const hatalar = semaDogrula(akis.output, onceki);
    if (hatalar.length) throw new DugumHatasi("invalid_output", `Akis ciktisi semaya uymuyor: ${hatalar.join("; ")}`);
  }

  return {
    flow: akis.id,
    output: onceki,
    nodes: ciktilar,
    meta: { ms: Date.now() - basla, usage: toplam, steps: adimMeta },
  };
}
