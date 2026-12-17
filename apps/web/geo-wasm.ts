// geo-wasm.ts - Rust geometri cekirdegini (crates/geo-core) WASM'e derler ve public/geo_core.wasm'a kopyalar.
// cargo yoksa/derleme basarisizsa mevcut wasm kalir (uyari verir, build'i kesmez).
import { join } from "node:path";
import { copyFileSync, existsSync } from "node:fs";

const kok = join(import.meta.dir, "..", "..");
const crate = join(kok, "crates", "geo-core");
const wasm = join(crate, "target", "wasm32-unknown-unknown", "release", "geo_core.wasm");
const hedef = join(import.meta.dir, "public", "geo_core.wasm");

export async function geoWasmDerle(): Promise<boolean> {
  if (existsSync(join(crate, "Cargo.toml"))) {
    const r = await Bun.$`cargo build --manifest-path ${join(crate, "Cargo.toml")} --target wasm32-unknown-unknown --release`.nothrow().quiet();
    if (r.exitCode !== 0) {
      console.warn("geo-core wasm derlenemedi (mevcut dosya kullanilacak):", r.stderr.toString().split("\n").slice(-2).join(" "));
    }
  }
  if (existsSync(wasm)) {
    copyFileSync(wasm, hedef);
    return true;
  }
  return false;
}
