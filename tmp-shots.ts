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
await page.evaluate(() => {
  localStorage.setItem("sakai_lang", JSON.stringify("en"));
  localStorage.setItem("sakai_tema", "graphite");
  localStorage.setItem("sakai_ai", "true");
  localStorage.setItem("sakai_shell", "pwsh");
  localStorage.removeItem("sakai_sekmeler");
  localStorage.removeItem("sakai_aktif");
  localStorage.setItem(
    "sakai_gezinti",
    JSON.stringify([
      { url: "https://example.com/", ad: "Example Domain" },
      { url: "https://developer.mozilla.org/", ad: "MDN Web Docs" },
      { url: "https://github.com/", ad: "GitHub" },
    ]),
  );
  localStorage.setItem(
    "sakai_klasor",
    "C:\\\\Users\\\\h2002s\\\\Workspace\\\\projects\\\\sakai\\\\data\\\\desktop\\\\testdir",
  );
});
await page.reload();
await bekle(1800);

const cek = async (ad: string) => {
  await bekle(500);
  await page.screenshot({ path: `docs/screenshots/${ad}.png` });
  console.log(ad);
};

await cek("01-home");

// chat: oturumlar > markdown testi
await page.click(".sekme-ekle");
await bekle(300);
await page.click(".sekme-menu button:nth-child(3)");
await bekle(900);
await page.locator(".oturum-kart").filter({ hasText: "Arayuz tasarimi" }).first().click();
await bekle(1200);
await cek("02-chat");

// sessions
await page.click(".sekme-ekle");
await bekle(300);
await page.click(".sekme-menu button:nth-child(3)");
await bekle(900);
await cek("03-sessions");

// settings models
await page.click(".sekme-ekle");
await bekle(300);
await page.click(".sekme-menu button:last-child");
await bekle(900);
await page.click(".ayar-nokta button:nth-child(4)");
await bekle(900);
await cek("04-models");

// files
await page.click(".sekme-ekle");
await bekle(300);
await page.click(".sekme-menu button:nth-child(6)");
await bekle(1000);
await page.locator(".dosya-satir", { hasText: "a.txt" }).first().click();
await bekle(800);
await cek("05-files");

// terminal
await page.click(".sekme-ekle");
await bekle(300);
await page.click(".sekme-menu button:nth-child(5)");
await bekle(2500);
await cek("06-terminal");

// info
await page.click('.durum-sag button[title="Shortcuts"]');
await bekle(600);
await cek("07-info");
await page.keyboard.press("Escape");

console.log("bitti");
await browser.close();
