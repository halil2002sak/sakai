// uygulama araclari testi: dosyalar (calisma alani sinirli), terminal, tarayici, oturumlar
import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appTools, toolDefinitions, yolCoz, type AppCtx } from "../packages/apps/src/index";

const kok = mkdtempSync(join(tmpdir(), "sakai-apps-"));
const inbox: AppCtx["appInbox"] = [];
const ctx: AppCtx = {
  workspaceRoot: () => kok,
  store: {
    threads: () => [
      { id: "t1", title: "Deniz sohbeti", updatedAt: 1700000000000, count: 2 },
      { id: "t2", title: "Kod yardımı", updatedAt: 1700000001000, count: 4 },
    ],
    ac: (id) =>
      id === "t1"
        ? {
            thread: { id: "t1", title: "Deniz sohbeti" },
            events: [
              { role: "user", content: [{ type: "text", text: "Deniz hakkında yaz" }] },
              { role: "assistant", content: [{ type: "text", text: "Deniz bir denizdir." }] },
            ],
          }
        : null,
  },
  appInbox: inbox,
  activity: () => ["12:00:00 tool files_list"],
  info: () => ({ platform: "test", providers: ["lmstudio"], models: [] }),
};
const araclar = appTools(ctx);
const al = (ad: string) => araclar.find((t) => t.name === ad)!;

const web = Bun.serve({
  port: 0,
  fetch() {
    return new Response("<html><head><title>Test Sayfa</title></head><body><h1>Merhaba</h1><p>Sakai web.</p><script>gizli()</script></body></html>", {
      headers: { "content-type": "text/html" },
    });
  },
});

afterAll(() => {
  web.stop(true);
  rmSync(kok, { recursive: true, force: true });
});

describe("dosya araclari", () => {
  test("yaz -> oku -> listele -> ara", async () => {
    await al("files_write").run({ path: "src/not.txt", content: "merhaba sakai\nikinci satir" });
    const okuma = await al("files_read").run({ path: "src/not.txt" });
    expect(okuma).toContain("merhaba sakai");
    const liste = await al("files_list").run({ path: "" });
    expect(liste).toContain("d src");
    const arama = await al("files_search").run({ query: "ikinci" });
    expect(arama).toContain("src/not.txt:2");
  });

  test("calisma alani disina cikilamaz", async () => {
    expect(() => yolCoz(kok, "../disari.txt")).toThrow();
    await expect(al("files_read").run({ path: "../../etc/passwd" })).rejects.toThrow();
    await expect(al("files_write").run({ path: "../kacak.txt", content: "x" })).rejects.toThrow();
  });

  test("tanimlar LLM icin ad/aciklama/sema tasir", () => {
    const tanim = toolDefinitions(araclar);
    expect(tanim.some((t) => t.name === "files_read")).toBe(true);
    expect(tanim.find((t) => t.name === "terminal_run")?.parameters).toHaveProperty("properties");
  });
});

describe("terminal araci", () => {
  test("komut calisir, cikti ve cikis kodu doner", async () => {
    const r = JSON.parse(await al("terminal_run").run({ command: "echo sakai-tool-test" })) as {
      exitCode: number;
      stdout: string;
      timeout: boolean;
    };
    expect(r.exitCode).toBe(0);
    expect(r.stdout).toContain("sakai-tool-test");
    expect(r.timeout).toBe(false);
  });
});

describe("uygulama mudahale araclari", () => {
  test("app_open / ide_open / ide_terminal inbox'a duser", async () => {
    await al("app_open").run({ app: "studio" });
    expect(inbox.at(-1)).toMatchObject({ action: "app.open", app: "studio" });
    await al("ide_open").run({ path: "src/not.txt" });
    expect(inbox.at(-1)).toMatchObject({ action: "app.open", app: "ide", path: "src/not.txt" });
    await al("ide_terminal").run({ command: "echo hi" });
    expect(inbox.at(-1)).toMatchObject({ action: "ide.command", command: "echo hi" });
  });

  test("studio araclari belgeyi gunceller ve studio.apply yollar", async () => {
    const ilk = JSON.parse(await al("studio_get").run({})) as { elements: unknown[] };
    expect(Array.isArray(ilk.elements)).toBe(true);
    await al("studio_clear").run({});
    const ekle = await al("studio_add").run({
      element: { type: "rect", x: 10, y: 20, w: 100, h: 50, fill: "var(--color-blue-3)" },
    });
    expect(ekle).toContain("el-");
    const doc = JSON.parse(await al("studio_get").run({})) as { elements: { id: string; type: string }[] };
    expect(doc.elements).toHaveLength(1);
    expect(doc.elements[0]).toMatchObject({ type: "rect", x: 10, w: 100 });
    await al("studio_update").run({ id: doc.elements[0]!.id, patch: { fill: "var(--color-red-3)" } });
    const guncel = JSON.parse(await al("studio_get").run({})) as { elements: { fill: string }[] };
    expect(guncel.elements[0]?.fill).toBe("var(--color-red-3)");
    await al("studio_remove").run({ id: doc.elements[0]!.id });
    const bos = JSON.parse(await al("studio_get").run({})) as { elements: unknown[] };
    expect(bos.elements).toHaveLength(0);
    expect(inbox.at(-1)?.action).toBe("studio.apply");
  });
});

describe("tarayici & oturum araclari", () => {
  test("browser_open komut kutusuna duser", async () => {
    const r = await al("browser_open").run({ url: "https://example.com/x" });
    expect(r).toContain("example.com");
    expect(inbox.at(-1)?.action).toBe("browser.open");
  });

  test("browser_read baslik + metin cikarir (script haric)", async () => {
    const r = await al("browser_read").run({ url: `http://127.0.0.1:${web.port}/` });
    expect(r).toContain("Test Sayfa");
    expect(r).toContain("Merhaba");
    expect(r).not.toContain("gizli()");
  });

  test("threads_list / thread_read / thread_search", async () => {
    expect(await al("threads_list").run({})).toContain("Deniz sohbeti");
    expect(await al("thread_read").run({ id: "t1" })).toContain("Deniz bir denizdir.");
    expect(await al("thread_search").run({ query: "deniz" })).toContain("t1");
  });

  test("logs_read + sakai_info", async () => {
    expect(await al("logs_read").run({ limit: 5 })).toContain("files_list");
    const info = JSON.parse(await al("sakai_info").run({})) as { workspace: string; tools: string[] };
    expect(info.workspace).toBe(kok);
    expect(info.tools).toContain("terminal_run");
  });
});
