import { describe, expect, test } from "bun:test";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { eklentiUyumlulastir } = require("../apps/desktop/electron/extensions-compat.cjs") as {
  eklentiUyumlulastir: (dir: string) => boolean;
};

describe("extension compatibility shim", () => {
  test("wraps module service workers with an API polyfill and is idempotent", () => {
    const dir = mkdtempSync(join(tmpdir(), "sakai-ext-"));
    try {
      mkdirSync(join(dir, "js"));
      writeFileSync(join(dir, "js", "background.js"), "console.log('ok');");
      writeFileSync(
        join(dir, "manifest.json"),
        JSON.stringify({ manifest_version: 3, name: "t", version: "1", background: { service_worker: "/js/background.js", type: "module" } }),
      );
      expect(eklentiUyumlulastir(dir)).toBe(true);
      const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
      expect(manifest.background.service_worker).toBe("/sakai-boot.js");
      expect(readFileSync(join(dir, "sakai-boot.js"), "utf8")).toContain('import "./sakai-polyfill.js";');
      expect(readFileSync(join(dir, "sakai-boot.js"), "utf8")).toContain('import "./js/background.js";');
      expect(existsSync(join(dir, "sakai-polyfill.js"))).toBe(true);
      expect(readFileSync(join(dir, "sakai-polyfill.js"), "utf8")).toContain("sakaiPolyfill(globalThis.browser)");
      expect(eklentiUyumlulastir(dir)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("uses importScripts for classic service workers and ignores non-MV3 background", () => {
    const dir = mkdtempSync(join(tmpdir(), "sakai-ext-"));
    try {
      writeFileSync(join(dir, "bg.js"), "// classic");
      writeFileSync(
        join(dir, "manifest.json"),
        JSON.stringify({ manifest_version: 3, name: "t", version: "1", background: { service_worker: "bg.js" } }),
      );
      expect(eklentiUyumlulastir(dir)).toBe(true);
      expect(readFileSync(join(dir, "sakai-boot.js"), "utf8")).toContain('importScripts("/bg.js");');
      const dir2 = mkdtempSync(join(tmpdir(), "sakai-ext-"));
      try {
        writeFileSync(join(dir2, "manifest.json"), JSON.stringify({ manifest_version: 2, name: "t", version: "1", background: { scripts: ["a.js"] } }));
        expect(eklentiUyumlulastir(dir2)).toBe(false);
      } finally {
        rmSync(dir2, { recursive: true, force: true });
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
