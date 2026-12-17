// geometri4/core/wasm.ts - Rust (geo-core) WASM koprusu
// Rust geometri cekirdegi (crates/geo-core) yuklenince hizli yollar; yoksa TS yedekleri kullanilir.

type GeoExports = {
  memory: WebAssembly.Memory;
  geo_alloc: (len: number) => number;
  geo_free: (ptr: number, len: number) => void;
  geo_area: (ptr: number, len: number) => number;
  geo_point_in_ring: (ptr: number, len: number, x: number, y: number) => number;
  geo_seg_intersect: (ptr: number, out: number) => number;
};

let ex: GeoExports | null = null;
let baslatildi = false;

/** Uygulama acilirken bir kez cagrilir (asenkron). */
export function wasmHazirla(): Promise<void> {
  if (baslatildi) return Promise.resolve();
  baslatildi = true;
  return fetch("/geo_core.wasm")
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`wasm ${r.status}`))))
    .then((buf) => WebAssembly.instantiate(buf, {}))
    .then(({ instance }) => {
      ex = instance.exports as unknown as GeoExports;
      (globalThis as { __geoWasm?: boolean }).__geoWasm = true;
    })
    .catch(() => {
      ex = null;
    });
}

export function wasmVar(): boolean {
  return ex !== null;
}

/** Ring'deki noktalari WASM bellegine yazip fonksiyonu cagirir. */
function ringle<T>(ring: readonly (readonly [number, number] | number[])[], fn: (ptr: number, len: number) => T): T | null {
  if (!ex) return null;
  const len = ring.length * 2;
  if (len === 0) return fn(ex.geo_alloc(1), 0);
  const ptr = ex.geo_alloc(len);
  const arr = new Float64Array(ex.memory.buffer, ptr, len);
  for (let i = 0; i < ring.length; i++) {
    arr[i * 2] = ring[i]![0]!;
    arr[i * 2 + 1] = ring[i]![1]!;
  }
  try {
    return fn(ptr, len);
  } finally {
    ex.geo_free(ptr, len);
  }
}

export function wasmAlan(ring: readonly (readonly [number, number] | number[])[]): number | null {
  return ringle(ring, (ptr, len) => ex!.geo_area(ptr, len));
}

export function wasmNoktaHalkada(ring: readonly (readonly [number, number] | number[])[], x: number, y: number): boolean | null {
  return ringle(ring, (ptr, len) => ex!.geo_point_in_ring(ptr, len, x, y) === 1);
}

export function wasmKesisim(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number): [number, number] | null | false {
  if (!ex) return null;
  const ptr = ex.geo_alloc(8);
  const out = ex.geo_alloc(2);
  const arr = new Float64Array(ex.memory.buffer, ptr, 8);
  arr.set([x1, y1, x2, y2, x3, y3, x4, y4]);
  try {
    const ok = ex.geo_seg_intersect(ptr, out);
    if (!ok) return false;
    const o = new Float64Array(ex.memory.buffer, out, 2);
    return [o[0]!, o[1]!];
  } finally {
    ex.geo_free(ptr, 8);
    ex.geo_free(out, 2);
  }
}
