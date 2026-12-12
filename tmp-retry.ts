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
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.waitForSelector(".baslik-marka", { timeout: 40000 });
await page.evaluate(() => {
  localStorage.removeItem("sakai_sekmeler");
  localStorage.removeItem("sakai_aktif");
  localStorage.setItem("sakai_effort", JSON.stringify("low"));
  localStorage.setItem("sakai_rounds", JSON.stringify("low"));
});
await page.reload();
await bekle(1500);

// yeni sohbet, kisa istek
await page.keyboard.type("Reply with OK only.");
await page.keyboard.press("Enter");
await bekle(800);
const ilkMetin = await page.locator(".mesaj.model .mesaj-govde").last().textContent();
await bekle(12000);
const cevap1 = await page.locator(".mesaj.model .mesaj-govde").last().textContent();

const eylem = await page.locator(".mesaj-eylem").last().locator("button").allTextContents();
await page.screenshot({ path: "data/desktop/retry-1.png" });

// yeniden uret
const retry = page.locator(".mesaj-eylem").last().locator("button", { hasText: /regenerate/i });
if (await retry.count()) {
  await retry.click();
  await bekle(12000);
}
const cevap2 = await page.locator(".mesaj.model .mesaj-govde").last().textContent();
const kullaniciSayi = await page.locator(".mesaj.ben").count();
const modelSayi = await page.locator(".mesaj.model").count();
await page.screenshot({ path: "data/desktop/retry-2.png" });

const thread = await page.evaluate(() => {
  const a = JSON.parse(localStorage.getItem("sakai_sekmeler") || "[]");
  return a.find((x: { kind: string }) => x.kind === "chat")?.threadId ?? "";
});
let olay = 0;
if (thread) {
  const r = await fetch(`http://127.0.0.1:8520/sakai/v1/threads/${thread}`);
  const d = await r.json();
  olay = d.events?.length ?? 0;
}

console.log(
  JSON.stringify({ ilkMetin, cevap1, cevap2, eylem, kullaniciSayi, modelSayi, thread, olay }, null, 1),
);
await browser.close();
