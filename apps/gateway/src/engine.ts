// engine.ts - Sakai yerel stüdyo motoru: llama.cpp runtime kurulumu, GGUF indirme, model yükleme/boşaltma.
// LM Studio'ya ihtiyaç yok: llama-server.exe (OpenAI uyumlu) Sakai tarafından yönetilir.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { ModelDef, ProviderDef } from "@sakai/protocol";
import { parametreB } from "@sakai/connect";

export type EngineVariant = "vulkan" | "cpu";

export type EngineConfig = {
  model: string;
  ctx: number;
  gpuLayers: number;
  port: number;
  autoLoad: boolean;
  variant: EngineVariant;
};

export type EngineStatus = {
  config: EngineConfig;
  runtime: { variant: string; tag: string; installed: boolean } | null;
  server: {
    state: "stopped" | "starting" | "running" | "error";
    port: number;
    model?: string;
    alias?: string;
    ctx?: number;
    gpuLayers?: number;
    pid?: number;
    hata?: string;
  };
  kurulum: { aktif: boolean; bytes: number; total: number; hata?: string } | null;
  indirme: {
    aktif: boolean;
    repo: string;
    dosya: string;
    bytes: number;
    total: number;
    hiz: number;
    durum: "bos" | "indiriliyor" | "bitti" | "hata" | "iptal";
    hata?: string;
    yol?: string;
  } | null;
  modeller: { id: string; ad: string; boyut: number; repo: string }[];
  loglar: string[];
};

export type EngineDeps = {
  providers: ProviderDef[];
  models: ModelDef[];
  havuzYaz: () => Promise<void>;
  modelleriKur: () => void;
  kayit: (satir: string) => void;
};

const VARSAYILAN: EngineConfig = {
  model: "",
  ctx: 8192,
  gpuLayers: 99,
  port: 8765,
  autoLoad: true,
  variant: "vulkan",
};

function etiketler(ad: string): string[] {
  const k = ad.toLowerCase();
  const t = new Set<string>();
  const b = parametreB(ad);
  if (b !== null && b <= 4) {
    t.add("small");
    t.add("fast");
  } else if (b !== null && b <= 9) {
    t.add("fast");
  }
  if (/flash|mini|nano|light|lite|small|fast/.test(k)) t.add("fast");
  if (/code|coder/.test(k)) t.add("code");
  if (/vision|vl|omni/.test(k)) t.add("vision");
  return [...t];
}

function dosyaBoyut(p: string): number {
  try {
    return statSync(p).size;
  } catch {
    return 0;
  }
}

export class Engine {
  readonly kok: string;
  readonly engineDir: string;
  readonly llamaDir: string;
  readonly modelsDir: string;
  readonly configYol: string;
  readonly runtimeYol: string;

  config: EngineConfig = { ...VARSAYILAN };
  runtime: { variant: string; tag: string; installed: boolean } | null = null;
  server: EngineStatus["server"] = { state: "stopped", port: VARSAYILAN.port };
  kurulum: EngineStatus["kurulum"] = null;
  indirme: EngineStatus["indirme"] = null;
  loglar: string[] = [];

  private proc: ReturnType<typeof Bun.spawn> | null = null;
  private iptal: AbortController | null = null;
  private yuklemeSuruyor = false;
  private yuklemeJeton = 0;

  constructor(private deps: EngineDeps, kok?: string) {
    this.kok = kok ?? process.env.SAKAI_HOME ?? resolve(import.meta.dir, "..", "..", "..");
    this.engineDir = join(this.kok, "data", "engine");
    this.llamaDir = join(this.engineDir, "llama");
    this.modelsDir = join(this.kok, "data", "models");
    this.configYol = join(this.kok, "pools", "engine.json");
    this.runtimeYol = join(this.engineDir, "runtime.json");
    this.oku();
  }

  private oku() {
    try {
      if (existsSync(this.configYol)) {
        const j = JSON.parse(readFileSync(this.configYol, "utf8")) as Partial<EngineConfig>;
        this.config = { ...VARSAYILAN, ...j };
      }
    } catch {}
    try {
      if (existsSync(this.runtimeYol)) {
        const j = JSON.parse(readFileSync(this.runtimeYol, "utf8")) as { variant?: string; tag?: string };
        const exe = join(this.llamaDir, "llama-server.exe");
        this.runtime = { variant: j.variant ?? "vulkan", tag: j.tag ?? "", installed: existsSync(exe) };
      }
    } catch {}
    if (!this.runtime) this.runtime = { variant: this.config.variant, tag: "", installed: existsSync(join(this.llamaDir, "llama-server.exe")) };
    this.server = { state: "stopped", port: this.config.port };
  }

  private kaydetConfig() {
    mkdirSync(dirname(this.configYol), { recursive: true });
    writeFileSync(this.configYol, JSON.stringify(this.config, null, 2) + "\n", "utf8");
  }

  private log(satir: string) {
    this.loglar.push(satir);
    if (this.loglar.length > 120) this.loglar.splice(0, this.loglar.length - 120);
  }

  yerelModeller(): EngineStatus["modeller"] {
    const out: EngineStatus["modeller"] = [];
    if (!existsSync(this.modelsDir)) return out;
    const gez = (d: string, derinlik: number) => {
      if (derinlik > 5) return;
      let ogeler: { name: string; isDirectory(): boolean; isFile(): boolean }[] = [];
      try {
        ogeler = readdirSync(d, { withFileTypes: true }) as unknown as typeof ogeler;
      } catch {
        return;
      }
      for (const o of ogeler) {
        const tam = join(d, o.name);
        if (o.isDirectory()) gez(tam, derinlik + 1);
        else if (o.isFile() && o.name.toLowerCase().endsWith(".gguf") && !o.name.endsWith(".part")) {
          const rel = relative(this.modelsDir, tam).replaceAll("\\", "/");
          out.push({ id: rel, ad: o.name, boyut: dosyaBoyut(tam), repo: dirname(rel).replaceAll("\\", "/") });
        }
      }
    };
    gez(this.modelsDir, 0);
    return out.sort((a, b) => a.ad.localeCompare(b.ad));
  }

  status(): EngineStatus {
    return {
      config: { ...this.config },
      runtime: this.runtime,
      server: { ...this.server },
      kurulum: this.kurulum ? { ...this.kurulum } : null,
      indirme: this.indirme ? { ...this.indirme } : null,
      modeller: this.yerelModeller(),
      loglar: this.loglar.slice(-30),
    };
  }

  /** Model kimligini data/models altinda cozer (disari kacis / mutlak yol yok). */
  private modelYolu(modelId: string): string | null {
    const temiz = modelId.trim();
    if (!temiz) return null;
    const taban = resolve(this.modelsDir);
    const tam = isAbsolute(temiz) ? resolve(temiz) : resolve(taban, temiz);
    const k = process.platform === "win32" ? taban.toLowerCase() : taban;
    const h = process.platform === "win32" ? tam.toLowerCase() : tam;
    if (h !== k && !h.startsWith(k + sep)) return null;
    return tam;
  }

  // ---------- runtime (llama.cpp) kurulumu ----------
  async runtimeKur(variant: EngineVariant = this.config.variant): Promise<EngineStatus> {
    if (this.kurulum?.aktif) return this.status();
    if (this.server.state === "running" || this.server.state === "starting") {
      this.kurulum = { aktif: false, bytes: 0, total: 0, hata: "Once modeli bosaltin (motor calisiyor)" };
      return this.status();
    }
    this.kurulum = { aktif: true, bytes: 0, total: 0 };
    try {
      const cevap = await fetch("https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=10", {
        headers: { "user-agent": "sakai", accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!cevap.ok) throw new Error(`GitHub HTTP ${cevap.status}`);
      const rels = (await cevap.json()) as { tag_name: string; assets?: { name: string; size: number; browser_download_url: string }[] }[];
      let tag = "";
      let varlik: { name: string; size: number; browser_download_url: string } | null = null;
      const desen = new RegExp(`^llama-b\\d+-bin-win-${variant}-x64\\.zip$`);
      for (const rel of rels) {
        const a = (rel.assets ?? []).find((x) => desen.test(x.name));
        if (a) {
          tag = rel.tag_name;
          varlik = a;
          break;
        }
      }
      if (!varlik) throw new Error(`llama.cpp ${variant} derlemesi bulunamadı`);
      this.kurulum.total = varlik.size;
      const tmpDir = join(this.engineDir, "tmp");
      mkdirSync(tmpDir, { recursive: true });
      const zip = join(tmpDir, varlik.name);
      const indir = await fetch(varlik.browser_download_url, { signal: AbortSignal.timeout(300_000), redirect: "follow" });
      if (!indir.ok || !indir.body) throw new Error(`indirme HTTP ${indir.status}`);
      const yaz = Bun.file(zip).writer();
      const okuyucu = indir.body.getReader();
      let toplam = 0;
      let sonZaman = Date.now();
      let sonBayt = 0;
      while (true) {
        const { done, value } = await okuyucu.read();
        if (done) break;
        yaz.write(value);
        toplam += value.length;
        this.kurulum.bytes = toplam;
        const simdi = Date.now();
        if (simdi - sonZaman > 400) {
          sonBayt = toplam;
          sonZaman = simdi;
          void sonBayt;
        }
      }
      await yaz.end();
      // zip'i ac (Windows tar.exe)
      const cikar = join(tmpDir, "cikar");
      rmSync(cikar, { recursive: true, force: true });
      mkdirSync(cikar, { recursive: true });
      const tarYolu = process.platform === "win32" ? "C:/Windows/System32/tar.exe" : "tar";
      const p = Bun.spawn([tarYolu, "-xf", zip, "-C", cikar], { stdout: "ignore", stderr: "pipe" });
      const kod = await p.exited;
      if (kod !== 0) {
        const err = await new Response(p.stderr).text();
        throw new Error(`zip açılamadı: ${err.slice(0, 200)}`);
      }
      rmSync(this.llamaDir, { recursive: true, force: true });
      mkdirSync(this.llamaDir, { recursive: true });
      cpSync(cikar, this.llamaDir, { recursive: true, force: true });
      rmSync(tmpDir, { recursive: true, force: true });
      if (!existsSync(join(this.llamaDir, "llama-server.exe"))) throw new Error("llama-server.exe çıkarılamadı");
      this.config.variant = variant;
      this.kaydetConfig();
      this.runtime = { variant, tag, installed: true };
      mkdirSync(this.engineDir, { recursive: true });
      writeFileSync(
        this.runtimeYol,
        JSON.stringify({ variant, tag, asset: varlik.name, installedAt: Date.now() }, null, 2) + "\n",
        "utf8",
      );
      this.kurulum = { aktif: false, bytes: toplam, total: varlik.size };
      this.deps.kayit(`engine runtime kuruldu: ${tag} (${variant})`);
    } catch (e) {
      const mesaj = e instanceof Error ? e.message : String(e);
      this.kurulum = { aktif: false, bytes: this.kurulum?.bytes ?? 0, total: this.kurulum?.total ?? 0, hata: mesaj };
      this.deps.kayit(`engine runtime hata: ${mesaj}`);
    }
    return this.status();
  }

  // ---------- model yukleme ----------
  private async sureciDurdur() {
    const p = this.proc;
    this.proc = null;
    if (!p) return;
    try {
      p.kill();
    } catch {}
    await Promise.race([p.exited.catch(() => 0), new Promise((r) => setTimeout(r, 3000))]);
  }

  async modelYukle(secim: { model?: string; ctx?: number; gpuLayers?: number; port?: number } = {}): Promise<EngineStatus> {
    if (this.yuklemeSuruyor) return this.status();
    const modelId = (secim.model ?? this.config.model ?? "").trim();
    if (modelId) this.config.model = modelId;
    if (secim.ctx !== undefined) this.config.ctx = Math.max(512, Math.min(262144, Math.floor(secim.ctx)));
    if (secim.gpuLayers !== undefined) this.config.gpuLayers = Math.max(0, Math.min(999, Math.floor(secim.gpuLayers)));
    if (secim.port !== undefined) this.config.port = Math.max(1024, Math.min(65535, Math.floor(secim.port)));
    this.kaydetConfig();

    const exe = join(this.llamaDir, "llama-server.exe");
    if (!existsSync(exe)) {
      this.server = { state: "error", port: this.config.port, hata: "Motor (llama.cpp) kurulu değil" };
      return this.status();
    }
    if (!modelId) {
      this.server = { state: "error", port: this.config.port, hata: "Model seçilmedi" };
      return this.status();
    }
    const modelYol = this.modelYolu(modelId);
    if (!modelYol) {
      this.server = { state: "error", port: this.config.port, model: modelId, hata: `GGUF yolu data/models icinde olmali: ${modelId}` };
      return this.status();
    }
    if (!existsSync(modelYol)) {
      this.server = { state: "error", port: this.config.port, model: modelId, hata: `GGUF bulunamadi: ${modelId}` };
      return this.status();
    }

    const jeton = ++this.yuklemeJeton;
    const iptalEdildi = () => this.yuklemeJeton !== jeton;
    this.yuklemeSuruyor = true;
    await this.sureciDurdur();
    this.loglar = [];
    const alias = basename(modelYol).replace(/\.gguf$/i, "");
    const port = this.config.port;
    const ctx = this.config.ctx;
    const gpuLayers = this.config.gpuLayers;
    this.server = { state: "starting", port, model: modelId, alias, ctx, gpuLayers };
    this.deps.kayit(`engine yükleniyor: ${alias} (ctx=${ctx}, ngl=${gpuLayers}, port=${port})`);

    try {
      const proc = Bun.spawn(
        [
          exe,
          "-m",
          modelYol,
          "--host",
          "127.0.0.1",
          "--port",
          String(port),
          "-c",
          String(ctx),
          "-ngl",
          String(gpuLayers),
          "--jinja",
          "--no-webui",
          "--parallel",
          "1",
          "--alias",
          alias,
        ],
        { cwd: this.llamaDir, stdout: "pipe", stderr: "pipe", stdin: "ignore" },
      );
      this.proc = proc;
      this.server.pid = proc.pid;

      const okuAkis = async (akis: ReadableStream<Uint8Array> | null) => {
        if (!akis) return;
        const okuyucu = akis.getReader();
        const cozucu = new TextDecoder();
        let buf = "";
        while (true) {
          const { done, value } = await okuyucu.read();
          if (done) break;
          buf += cozucu.decode(value, { stream: true });
          const satirlar = buf.split(/\r?\n/);
          buf = satirlar.pop() ?? "";
          for (const s of satirlar) if (s.trim()) this.log(s);
        }
        if (buf.trim()) this.log(buf);
      };
      void okuAkis(proc.stdout as ReadableStream<Uint8Array> | null);
      void okuAkis(proc.stderr as ReadableStream<Uint8Array> | null);

      // surec beklenmedik sekilde kapanirsa
      void proc.exited.then((kod) => {
        if (this.proc !== proc) return;
        if (this.server.state === "running" || this.server.state === "starting") {
          const son = this.loglar.slice(-3).join(" | ");
          this.server = { ...this.server, state: "error", pid: undefined, hata: `llama-server kapandı (kod ${kod})${son ? " · " + son : ""}` };
          this.proc = null;
          this.deps.kayit(`engine kapandı (kod ${kod})`);
        }
      });

      const bas = Date.now();
      let hazir = false;
      while (Date.now() - bas < 180_000) {
        if (this.proc !== proc || iptalEdildi()) break;
        try {
          const r = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) });
          if (r.ok) {
            hazir = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 500));
      }

      if (!hazir || iptalEdildi()) {
        if (this.proc === proc) await this.sureciDurdur();
        if (iptalEdildi()) return this.status();
        if (this.server.state === "starting") {
          this.server = { ...this.server, state: "error", pid: undefined, hata: "Model zamaninda yuklenemedi (180 sn)" };
          this.deps.kayit("engine yukleme zaman asimi");
        }
        return this.status();
      }

      this.server = { state: "running", port, model: modelId, alias, ctx, gpuLayers, pid: proc.pid };
      // havuzu güncelle: tek sağlayıcı = local (llama-server)
      // yerel saglayiciyi guncelle; dis saglayicilar ve modeller korunur
      const digerSaglayicilar = this.deps.providers.filter((p) => p.id !== "local");
      const yerelSaglayici = {
        id: "local",
        adapter: "openai",
        baseUrl: `http://127.0.0.1:${port}/v1`,
        keyEnv: "",
        options: { local: true },
      };
      this.deps.providers.splice(0, this.deps.providers.length, yerelSaglayici, ...digerSaglayicilar);
      const digerModeller = this.deps.models.filter((m) => m.provider !== "local");
      const yerelModel = {
        ref: `local/${alias}`,
        provider: "local",
        native: alias,
        caps: ["text", "stream", "tools"] as ("text" | "stream" | "tools")[],
        tags: ["local", ...etiketler(alias)],
        limits: { context: ctx },
      };
      this.deps.models.splice(0, this.deps.models.length, yerelModel, ...digerModeller);
      await this.deps.havuzYaz();
      this.deps.modelleriKur();
      this.deps.kayit(`engine hazır: ${alias} (${Math.round((Date.now() - bas) / 1000)} sn)`);
    } catch (e) {
      if (iptalEdildi()) return this.status();
      const mesaj = e instanceof Error ? e.message : String(e);
      await this.sureciDurdur();
      this.server = { ...this.server, state: "error", pid: undefined, hata: mesaj };
      this.deps.kayit(`engine yükleme hata: ${mesaj}`);
    } finally {
      if (this.yuklemeJeton === jeton) this.yuklemeSuruyor = false;
    }
    return this.status();
  }

  async modelBosalt(): Promise<EngineStatus> {
    this.yuklemeJeton += 1;
    this.yuklemeSuruyor = false;
    await this.sureciDurdur();
    this.server = { state: "stopped", port: this.config.port };
    const kalan = this.deps.models.filter((m) => m.provider !== "local");
    this.deps.models.length = 0;
    this.deps.models.push(...kalan);
    await this.deps.havuzYaz();
    this.deps.modelleriKur();
    this.deps.kayit("engine boşaltıldı");
    return this.status();
  }

  async configKaydet(patch: Partial<EngineConfig>): Promise<EngineStatus> {
    const eski = { ...this.config };
    if (patch.ctx !== undefined) this.config.ctx = Math.max(512, Math.min(262144, Math.floor(patch.ctx)));
    if (patch.gpuLayers !== undefined) this.config.gpuLayers = Math.max(0, Math.min(999, Math.floor(patch.gpuLayers)));
    if (patch.port !== undefined) this.config.port = Math.max(1024, Math.min(65535, Math.floor(patch.port)));
    if (patch.model !== undefined) this.config.model = patch.model;
    if (patch.autoLoad !== undefined) this.config.autoLoad = patch.autoLoad;
    if (patch.variant === "vulkan" || patch.variant === "cpu") this.config.variant = patch.variant;
    this.kaydetConfig();
    const sunucuEtkilenir =
      eski.ctx !== this.config.ctx || eski.gpuLayers !== this.config.gpuLayers || eski.port !== this.config.port || eski.model !== this.config.model;
    if (sunucuEtkilenir && (this.server.state === "running" || this.server.state === "starting")) {
      void this.modelYukle({});
    }
    return this.status();
  }

  otomatikYukle() {
    if (!this.config.autoLoad) return;
    if (!this.config.model) return;
    if (!existsSync(join(this.llamaDir, "llama-server.exe"))) return;
    const yol = this.modelYolu(this.config.model);
    if (!yol || !existsSync(yol)) return;
    void this.modelYukle({});
  }

  durdur() {
    try {
      this.proc?.kill();
    } catch {}
    this.proc = null;
  }

  // ---------- HuggingFace arama / indirme ----------
  private repoTemizle(repo: string): string {
    let r = repo.trim().replace(/^https?:\/\/huggingface\.co\//i, "").replace(/\/+$/, "");
    r = r.split("/").slice(0, 2).join("/");
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r)) throw new Error("repo adı 'sahip/model' biçiminde olmalı");
    return r;
  }

  async hfAra(q: string): Promise<{ id: string; downloads: number; likes: number }[]> {
    const url = `https://huggingface.co/api/models?search=${encodeURIComponent(q.trim())}&filter=gguf&sort=downloads&direction=-1&limit=20`;
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "user-agent": "sakai" } });
    if (!r.ok) throw new Error(`HuggingFace HTTP ${r.status}`);
    const liste = (await r.json()) as { id: string; downloads?: number; likes?: number }[];
    return liste.map((x) => ({ id: x.id, downloads: x.downloads ?? 0, likes: x.likes ?? 0 }));
  }

  async hfDosyalar(repo: string): Promise<{ path: string; size: number }[]> {
    const temiz = this.repoTemizle(repo);
    const r = await fetch(`https://huggingface.co/api/models/${temiz}/tree/main?recursive=true`, {
      signal: AbortSignal.timeout(20_000),
      headers: { "user-agent": "sakai" },
    });
    if (!r.ok) throw new Error(`HuggingFace HTTP ${r.status} (repo: ${temiz})`);
    const liste = (await r.json()) as { type?: string; path?: string; size?: number; lfs?: { size?: number } }[];
    return liste
      .filter((x) => (x.type ?? "file") === "file" && typeof x.path === "string" && x.path.toLowerCase().endsWith(".gguf"))
      .map((x) => ({ path: x.path!, size: x.lfs?.size ?? x.size ?? 0 }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  indirBaslat(repo: string, dosya?: string): EngineStatus {
    if (this.indirme?.aktif) return this.status();
    let temiz: string;
    try {
      temiz = this.repoTemizle(repo);
    } catch (e) {
      this.indirme = { aktif: false, repo, dosya: "", bytes: 0, total: 0, hiz: 0, durum: "hata", hata: (e as Error).message };
      return this.status();
    }
    this.iptal = new AbortController();
    this.indirme = { aktif: true, repo: temiz, dosya: dosya ?? "", bytes: 0, total: 0, hiz: 0, durum: "indiriliyor" };
    void this.indirCalistir(temiz, dosya, this.iptal.signal);
    return this.status();
  }

  indirIptal(): EngineStatus {
    this.iptal?.abort();
    if (this.indirme?.aktif) this.indirme = { ...this.indirme, aktif: false, durum: "iptal", hiz: 0 };
    return this.status();
  }

  private async indirCalistir(repo: string, secilen: string | undefined, signal: AbortSignal) {
    let partYol: string | null = null;
    try {
      const dosyalar = await this.hfDosyalar(repo);
      if (!dosyalar.length) throw new Error("Bu repoda GGUF dosyası yok");
      // parçalı GGUF ise tüm parçaları indir (otomatik seçimde de)
      const hedefleriCoz = (tam: { path: string; size: number }): { path: string; size: number }[] => {
        const m = /-(\d{5})-of-(\d{5})\.gguf$/i.exec(tam.path);
        if (!m) return [tam];
        const onek = tam.path.slice(0, tam.path.length - m[0].length);
        const adet = Number(m[2]);
        const parcalar = dosyalar.filter((d) => d.path.startsWith(onek) && /-\d{5}-of-\d{5}\.gguf$/i.test(d.path));
        return parcalar.length >= adet ? parcalar : [tam];
      };
      let hedefler: { path: string; size: number }[];
      if (secilen) {
        const tam = dosyalar.find((d) => d.path === secilen);
        if (!tam) throw new Error(`Dosya repoda yok: ${secilen}`);
        hedefler = hedefleriCoz(tam);
      } else {
        const q4 = dosyalar.find((d) => /q4_k_m/i.test(d.path)) ?? dosyalar.find((d) => /q4/i.test(d.path)) ?? dosyalar[0]!;
        hedefler = hedefleriCoz(q4);
      }
      const total = hedefler.reduce((a, d) => a + d.size, 0);
      this.indirme = { ...(this.indirme ?? {}), aktif: true, repo, dosya: hedefler.map((h) => h.path).join(", "), bytes: 0, total, hiz: 0, durum: "indiriliyor" };
      let toplamIndirilen = 0;
      for (const d of hedefler) {
        const hedef = join(this.modelsDir, repo, d.path);
        const mevcut = dosyaBoyut(hedef);
        if (mevcut > 0 && (d.size === 0 || mevcut === d.size)) {
          toplamIndirilen += mevcut;
          this.indirme.bytes = toplamIndirilen;
          continue;
        }
        mkdirSync(dirname(hedef), { recursive: true });
        const part = hedef + ".part";
        partYol = part;
        const url = `https://huggingface.co/${repo}/resolve/main/${d.path.split("/").map(encodeURIComponent).join("/")}?download=true`;
        const r = await fetch(url, { signal, redirect: "follow", headers: { "user-agent": "sakai" } });
        if (!r.ok || !r.body) throw new Error(`indirme HTTP ${r.status}: ${d.path}`);
        const yaz = Bun.file(part).writer();
        const okuyucu = r.body.getReader();
        let sonZaman = Date.now();
        let sonBayt = toplamIndirilen;
        let buDosya = 0;
        while (true) {
          const { done, value } = await okuyucu.read();
          if (done) break;
          yaz.write(value);
          buDosya += value.length;
          this.indirme.bytes = toplamIndirilen + buDosya;
          const simdi = Date.now();
          if (simdi - sonZaman >= 500) {
            this.indirme.hiz = ((this.indirme.bytes - sonBayt) / (simdi - sonZaman)) * 1000;
            sonZaman = simdi;
            sonBayt = this.indirme.bytes;
          }
        }
        await yaz.end();
        renameSync(part, hedef);
        partYol = null;
        toplamIndirilen += buDosya;
        this.indirme.bytes = toplamIndirilen;
      }
      const ilkYol = join(repo, hedefler[0]!.path).replaceAll("\\", "/");
      this.indirme = { ...this.indirme, aktif: false, durum: "bitti", hiz: 0, bytes: total || this.indirme.bytes, yol: ilkYol };
      this.deps.kayit(`model indirildi: ${ilkYol} (${(this.indirme.bytes / 1e9).toFixed(2)} GB)`);
    } catch (e) {
      if (partYol) {
        try {
          rmSync(partYol, { force: true });
        } catch {}
      }
      const iptal = signal.aborted;
      const onceki = this.indirme;
      const hata = e instanceof Error ? e.message : String(e);
      this.indirme = {
        aktif: false,
        repo: onceki?.repo ?? repo,
        dosya: onceki?.dosya ?? "",
        bytes: onceki?.bytes ?? 0,
        total: onceki?.total ?? 0,
        hiz: 0,
        durum: iptal ? "iptal" : "hata",
        ...(iptal ? {} : { hata }),
      };
      this.deps.kayit(`model indirme ${iptal ? "iptal" : "hata"}: ${iptal ? "" : hata}`);
    }
  }
}
