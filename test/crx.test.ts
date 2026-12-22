import { describe, expect, test } from "bun:test";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { zipSync, strToU8 } = require("fflate") as {
  zipSync: (files: Record<string, Uint8Array>) => Uint8Array;
  strToU8: (s: string) => Uint8Array;
};
const { crxCikar, crxZip, magazaIdAl } = require("../apps/desktop/electron/crx.cjs") as {
  crxZip: (buf: Uint8Array) => Uint8Array;
  crxCikar: (buf: Uint8Array, dir: string) => number;
  magazaIdAl: (girdi: string) => string;
};

function crx3Yap(zip: Uint8Array): Uint8Array {
  const baslik = new Uint8Array(8);
  const out = new Uint8Array(12 + baslik.length + zip.length);
  out.set(strToU8("Cr24"), 0);
  new DataView(out.buffer).setUint32(4, 3, true);
  new DataView(out.buffer).setUint32(8, baslik.length, true);
  out.set(zip, 12 + baslik.length);
  return out;
}

describe("chrome web store crx", () => {
  test("extracts extension id from store urls and raw ids", () => {
    const id = "ddkjiahejlhfcafbddmgiahcphecmpfh";
    expect(magazaIdAl(`https://chromewebstore.google.com/detail/ublock-origin-lite/${id}?hl=en`)).toBe(id);
    expect(magazaIdAl(`https://chrome.google.com/webstore/detail/name/${id}`)).toBe(id);
    expect(magazaIdAl(id)).toBe(id);
    expect(magazaIdAl("bozuk")).toBe("");
  });

  test("unwraps CRX3 header and extracts files safely", () => {
    const zip = zipSync({
      "manifest.json": strToU8('{"manifest_version":3,"name":"t","version":"1"}'),
      "_locales/": strToU8(""),
      "_locales/en/messages.json": strToU8("{}"),
      "src/run.js": strToU8("console.log(1);"),
      "../kotu.txt": strToU8("nope"),
    });
    const crx = crx3Yap(zip);
    expect(crxZip(crx).length).toBe(zip.length);
    const dir = mkdtempSync(join(tmpdir(), "sakai-crx-"));
    try {
      crxCikar(crx, dir);
      expect(existsSync(join(dir, "manifest.json"))).toBe(true);
      expect(existsSync(join(dir, "src", "run.js"))).toBe(true);
      expect(existsSync(join(dir, "_locales", "en", "messages.json"))).toBe(true);
      expect(readFileSync(join(dir, "manifest.json"), "utf8")).toContain("manifest_version");
      expect(existsSync(join(dir, "..", "kotu.txt"))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
