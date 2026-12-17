// geo-core - SVG/CAD geometri cekirdegi (Rust -> WASM, bagimliliksiz)
// Bellek: JS f64 dizisini geo_alloc ile ayirip yazar, fonksiyonu cagirir, geo_free ile siler.

#[no_mangle]
pub extern "C" fn geo_alloc(len: usize) -> *mut f64 {
    let mut v: Vec<f64> = Vec::with_capacity(len);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

#[no_mangle]
pub extern "C" fn geo_free(ptr: *mut f64, len: usize) {
    unsafe { drop(Vec::from_raw_parts(ptr, 0, len)); }
}

/// Isaretli alan (shoelace). ring: x0,y0,x1,y1,...
#[no_mangle]
pub extern "C" fn geo_area(ptr: *const f64, len: usize) -> f64 {
    let s = unsafe { std::slice::from_raw_parts(ptr, len) };
    let n = len / 2;
    if n < 3 { return 0.0; }
    let mut a = 0.0;
    for i in 0..n {
        let j = (i + 1) % n;
        a += s[2 * i] * s[2 * j + 1] - s[2 * j] * s[2 * i + 1];
    }
    a / 2.0
}

/// Nokta halka icinde mi (isaretli alan yontemiyle).
#[no_mangle]
pub extern "C" fn geo_point_in_ring(ptr: *const f64, len: usize, x: f64, y: f64) -> i32 {
    let s = unsafe { std::slice::from_raw_parts(ptr, len) };
    let n = len / 2;
    let mut iceride = false;
    let mut j = n - 1;
    for i in 0..n {
        let xi = s[2 * i]; let yi = s[2 * i + 1];
        let xj = s[2 * j]; let yj = s[2 * j + 1];
        if (yi > y) != (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi {
            iceride = !iceride;
        }
        j = i;
    }
    if iceride { 1 } else { 0 }
}

/// Iki dogru parcasinin kesisimi: (x, y) veya -1,-1 (yok). p: x1,y1,x2,y2,x3,y3,x4,y4
#[no_mangle]
pub extern "C" fn geo_seg_intersect(ptr: *const f64, out: *mut f64) -> i32 {
    let s = unsafe { std::slice::from_raw_parts(ptr, 8) };
    let (x1, y1, x2, y2, x3, y3, x4, y4) = (s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7]);
    let d = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
    if d.abs() < 1e-12 { return 0; }
    let t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / d;
    let u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / d;
    if t < 0.0 || t > 1.0 || u < 0.0 || u > 1.0 { return 0; }
    let o = unsafe { std::slice::from_raw_parts_mut(out, 2) };
    o[0] = x1 + t * (x2 - x1);
    o[1] = y1 + t * (y2 - y1);
    1
}
