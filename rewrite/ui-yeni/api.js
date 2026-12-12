// api.js - gateway + Rust koprusu
export const GATEWAY = "http://127.0.0.1:8520";

async function json(url, secenek) {
  const r = await fetch(url, secenek);
  const t = await r.text();
  let v = null;
  try { v = t ? JSON.parse(t) : null; } catch { v = null; }
  if (!r.ok) {
    const m = (v && v.message) || `HTTP ${r.status}`;
    throw new Error(m);
  }
  return v;
}

export const gateway = {
  threadler: (arsiv = false) => json(`${GATEWAY}/sakai/v1/threads${arsiv ? "?archived=1" : ""}`),
  thread: (id) => json(`${GATEWAY}/sakai/v1/threads/${encodeURIComponent(id)}`),
  threadOlustur: () => json(`${GATEWAY}/sakai/v1/threads`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
  threadSil: (id, kalici = false) => json(`${GATEWAY}/sakai/v1/threads/${encodeURIComponent(id)}${kalici ? "?kalici=1" : ""}`, { method: "DELETE" }),
  threadGeriAl: (id) => json(`${GATEWAY}/sakai/v1/threads/${encodeURIComponent(id)}/restore`, { method: "POST", body: "{}" }),
  threadAdlandir: (id, baslik) => json(`${GATEWAY}/sakai/v1/threads/${encodeURIComponent(id)}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: baslik }) }),
  saglayicilar: () => json(`${GATEWAY}/sakai/v1/providers`),
  saglayiciKaydet: (govde) => json(`${GATEWAY}/sakai/v1/providers`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(govde) }),
  saglayiciSil: (id) => json(`${GATEWAY}/sakai/v1/providers/${encodeURIComponent(id)}`, { method: "DELETE" }),
  saglayiciTest: (id) => json(`${GATEWAY}/sakai/v1/providers/${encodeURIComponent(id)}/test`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
  amaclar: () => json(`${GATEWAY}/sakai/v1/purposes`),
  amaclarKaydet: (purposes) => json(`${GATEWAY}/sakai/v1/purposes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ purposes }) }),
  tiers: () => json(`${GATEWAY}/sakai/v1/tiers`),
};

// akan sohbet: parca parca metin
export async function* akis(govde) {
  const r = await fetch(`${GATEWAY}/sakai/v1/calls`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(govde),
  });
  if (!r.ok || !r.body) {
    const t = await r.text().catch(() => "");
    let m = `HTTP ${r.status}`;
    try { m = JSON.parse(t).message || m; } catch {}
    throw new Error(m);
  }
  const okuyucu = r.body.getReader();
  const cozucu = new TextDecoder();
  let tampon = "";
  while (true) {
    const { done, value } = await okuyucu.read();
    if (done) break;
    tampon += cozucu.decode(value, { stream: true });
    const parcalar = tampon.split("\n\n");
    tampon = parcalar.pop() || "";
    for (const p of parcalar) {
      const satir = p.split("\n").find((s) => s.startsWith("data:"));
      if (!satir) continue;
      try {
        yield JSON.parse(satir.slice(5).trim());
      } catch {}
    }
  }
}

// Rust shell uclari
export const yerel = {
  prefs: {
    get: () => fetch("/api/prefs").then((r) => r.json()),
    set: (v) => fetch("/api/prefs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(v) }).then((r) => r.json()),
  },
  dosya: {
    kok: (path) => fetch("/api/files/root", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path }) }).then((r) => r.json()),
    sec: () => fetch("/api/files/choose", { method: "POST" }).then((r) => r.json()),
    liste: (rel) => fetch(`/api/files/list?rel=${encodeURIComponent(rel || "")}`).then((r) => r.json()),
    oku: (yol) => fetch(`/api/files/read?yol=${encodeURIComponent(yol)}`).then((r) => (r.ok ? r.text() : r.text().then((t) => Promise.reject(new Error(t))))),
    yaz: (yol, icerik) => fetch("/api/files/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ yol, icerik }) }).then((r) => r.json()),
    yeni: (yol) => fetch("/api/files/new", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ yol }) }).then((r) => r.json()),
  },
};
