import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../apps/gateway/src/store";

function gecici(): { store: Store; temizle: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "sakai-store-"));
  const store = new Store(join(dir, "t.db"));
  return {
    store,
    temizle: () => {
      store.kapat();
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 60 });
    },
  };
}

describe("thread arsivi", () => {
  test("silinen oturum arsive gider, geri alinir", () => {
    const { store, temizle } = gecici();
    const t = store.olustur("Deneme");
    store.olayEkle(t.id, "user", "message", [{ type: "text", text: "selam" }]);

    expect(store.threads().length).toBe(1);
    expect(store.sil(t.id)).toBe(true);

    expect(store.threads().length).toBe(0);
    expect(store.threads(true).length).toBe(1);
    expect(store.tek(t.id)?.archivedAt).toBeNumber();

    expect(store.geriAl(t.id)).toBe(true);
    expect(store.threads().length).toBe(1);
    expect(store.threads(true).length).toBe(0);

    temizle();
  });

  test("30 gun gecen arsiv kalici silinir", () => {
    const { store, temizle } = gecici();
    const t = store.olustur("Eski");
    store.sil(t.id);
    expect(store.threads(true).length).toBe(1);

    expect(store.temizle(0)).toBe(1);
    expect(store.threads(true).length).toBe(0);
    expect(store.ac(t.id)).toBeNull();

    temizle();
  });
});

describe("yeniden uretme", () => {
  test("cevabi olmayan son mesajda onceki cevabi silmez", () => {
    const { store, temizle } = gecici();
    const t = store.olustur();
    store.olayEkle(t.id, "user", "message", [{ type: "text", text: "ilk soru" }]);
    store.olayEkle(t.id, "assistant", "answer", [{ type: "text", text: "ilk cevap" }]);
    store.olayEkle(t.id, "user", "message", [{ type: "text", text: "ikinci soru" }]);

    expect(store.sonCevapSil(t.id)).toBe(false);
    expect(store.ac(t.id)!.events.filter((e) => e.role === "assistant").length).toBe(1);

    store.olayEkle(t.id, "assistant", "answer", [{ type: "text", text: "ikinci cevap" }]);
    expect(store.sonCevapSil(t.id)).toBe(true);
    const kalan = store.ac(t.id)!.events;
    expect(kalan.filter((e) => e.role === "assistant").map((e) => e.content[0])).toEqual([
      { type: "text", text: "ilk cevap" },
    ]);

    temizle();
  });
});

describe("otomatik oturum detayi", () => {
  test("baslik ve ozet uretilir", () => {
    const { store, temizle } = gecici();
    const t = store.olustur();

    store.olayEkle(t.id, "user", "message", [
      { type: "text", text: "Merhaba, ayarlar sayfasini nasil duzenlerim?" },
    ]);
    store.olayEkle(t.id, "assistant", "answer", [
      {
        type: "text",
        text: "Ayarlar sayfasinda ustteki View/Edit anahtarini kullan. Duzenleme modunda alanlar acilir. Bu ilk cumle ozet olur.",
      },
    ]);

    const kayit = store.tek(t.id)!;
    expect(kayit.title.startsWith("Ayarlar")).toBe(true);
    expect(kayit.summary).toContain("View/Edit");
    expect(kayit.summary.length).toBeLessThan(160);

    temizle();
  });

  test("karsilama basligi konu gelince yenilenir", () => {
    const { store, temizle } = gecici();
    const t = store.olustur();

    store.olayEkle(t.id, "user", "message", [{ type: "text", text: "selam" }]);
    expect(store.tek(t.id)!.title).toBe("Selam");

    store.olayEkle(t.id, "user", "message", [
      { type: "text", text: "Sakai oturumlarini arsivlemek istiyorum" },
    ]);
    expect(store.tek(t.id)!.title.startsWith("Sakai oturumlarini")).toBe(true);

    temizle();
  });
});
