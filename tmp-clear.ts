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
});
await page.reload();
await bekle(1500);

await page.click(".sekme-ekle");
await bekle(300);
await page.click(".sekme-menu button:nth-child(4)");
await bekle(2200);
await page.keyboard.type("dir");
await page.keyboard.press("Enter");
await bekle(1500);
await page.screenshot({ path: "data/desktop/c1-dir.png" });
await page.keyboard.type("clear");
await page.keyboard.press("Enter");
await bekle(900);
await page.screenshot({ path: "data/desktop/c2-clear.png" });
await page.keyboard.type("cls");
await page.keyboard.press("Enter");
await bekle(900);
await page.screenshot({ path: "data/desktop/c3-cls.png" });
console.log("ok");
await browser.close();
