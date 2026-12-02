import { chromium } from "playwright";
const out = "C:/Users/joao/.openmausbot/task-workspaces/0dee416e-13cf-4aba-9600-1f53977fb2d5/7f35482c-27db-4201-9e70-4aa4cc3ff703";
const browser = await chromium.launch({ channel: "chrome" });
for (const s of [
  { key: "1440-light", width: 1440, height: 900, color: "light" },
  { key: "1440-dark", width: 1440, height: 900, color: "dark" },
  { key: "390-light", width: 390, height: 844, color: "light" },
  { key: "390-dark", width: 390, height: 844, color: "dark" },
]) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, colorScheme: s.color, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/final-top-${s.key}.png` });
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/final-docked-${s.key}.png` });
  if (s.width === 1440) {
    await page.screenshot({ path: `${out}/final-corner-${s.color}.png`, clip: { x: 250, y: 10, width: 120, height: 90 } });
  } else {
    await page.locator("button[aria-controls=l1-mobile-menu]").click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/final-menu-docked-${s.color}.png` });
    await page.locator("button[aria-controls=l1-mobile-menu]").click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.locator("button[aria-controls=l1-mobile-menu]").click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/final-menu-top-${s.color}.png` });
  }
  await ctx.close();
}
await browser.close();
console.log("done");
