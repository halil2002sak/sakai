import { chromium } from "playwright-core";

const bekle = (ms: number) => new Promise((r) => setTimeout(r, ms));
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
  localStorage.setItem("sakai_bolts", "false");
});
await page.reload();
await bekle(1500);

await page.click(".girdi-alani");
await page.keyboard.type("Reply with OK only.");
await page.keyboard.press("Enter");
await page.waitForSelector(".mesaj.model .mesaj-eylem", { timeout: 90000 });
const cevap1 = await page.locator(".mesaj.model .mesaj-govde").last().textContent();
const eylem = await page.locator(".mesaj-eylem").last().locator("button").allTextContents();
await page.screenshot({ path: "data/desktop/retry-1.png" });

const retry = page.locator(".mesaj-eylem button", { hasText: /regenerate/i }).last();
await retry.click();
await bekle(1500);
await page.waitForSelector(".mesaj.model .mesaj-eylem", { timeout: 90000 });
const cevap2 = await page.locator(".mesaj.model .mesaj-govde").last().textContent();
const kullaniciSayi = await page.locator(".mesaj.ben").count();
const modelSayi = await page.locator(".mesaj.model").count();
await page.screenshot({ path: "data/desktop/retry-2.png" });

const thread = await page.evaluate(() => {
  const a = JSON.parse(localStorage.getItem("sakai_sekmeler") || "[]");
  return a.find((x: { kind: string }) => x.kind === "chat")?.threadId ?? "";
});
let olay = 0;
let roller = "";
if (thread) {
  const r = await fetch(`http://127.0.0.1:8520/sakai/v1/threads/${thread}`);
  const d = await r.json();
  olay = d.events?.length ?? 0;
  roller = (d.events ?? []).map((e: { role: string }) => e.role).join(",");
}

console.log(
  JSON.stringify({ cevap1, cevap2, eylem, kullaniciSayi, modelSayi, thread, olay, roller }, null, 1),
);
await browser.close();
