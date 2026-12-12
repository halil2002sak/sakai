import { chromium } from "playwright-core";

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 80; i++) {
  try {
    if ((await fetch("http://127.0.0.1:9241/json/version")).ok) break;
  } catch {}
  await bekle(300);
}

const browser = await chromium.connectOverCDP("http://127.0.0.1:9241");
const ctx = browser.contexts()[0];
const page = ctx.pages()[0] ?? (await ctx.waitForEvent("page"));
await page.waitForSelector(".baslik-marka", { timeout: 40000 });
await bekle(1000);

await page.evaluate(() => {
  localStorage.removeItem("sakai_sekmeler");
  localStorage.removeItem("sakai_aktif");
  (window as unknown as { __term: string[] }).__term = [];
  window.sakaiWin!.term.onData((_id, d) => (window as unknown as { __term: string[] }).__term.push(d));
});
await page.reload();
await bekle(1500);

// terminal sekmesi
await page.click(".sekme-ekle");
await bekle(300);
await page.click(".sekme-menu button:nth-child(4)");
await bekle(2500);

// kullanici gibi: terminale tikla
const kutu = page.locator(".terminal-kap");
const b = await kutu.boundingBox();
if (b) await page.mouse.click(b.x + 120, b.y + 40);
await bekle(400);

const odak = await page.evaluate(() => document.activeElement?.className ?? "");
await page.screenshot({ path: "data/desktop/t1-open.png" });

await page.keyboard.type("Get-Location");
await bekle(300);
await page.screenshot({ path: "data/desktop/t2-yaz.png" });
await page.keyboard.press("Enter");
await bekle(1600);
await page.screenshot({ path: "data/desktop/t3-cikti.png" });

await page.keyboard.type("dir");
await bekle(300);
await page.keyboard.press("Enter");
await bekle(2000);
await page.screenshot({ path: "data/desktop/t4-dir.png" });

const veri = await page.evaluate(() => (window as unknown as { __term: string[] }).__term.join(""));
console.log(JSON.stringify({ odak, veri: veri.slice(-500) }, null, 1));
await browser.close();
