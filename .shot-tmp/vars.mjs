import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
const v = await page.evaluate(() => {
  const cs = getComputedStyle(document.documentElement);
  return { bar: cs.getPropertyValue("--landing-nav-bar-height"), dock: cs.getPropertyValue("--landing-nav-dock-height"), width: cs.getPropertyValue("--landing-nav-dock-width") };
});
console.log(v);
await browser.close();
