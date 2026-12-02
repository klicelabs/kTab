import { chromium } from "playwright";
const out = "C:/Users/joao/.openmausbot/task-workspaces/0dee416e-13cf-4aba-9600-1f53977fb2d5/7f35482c-27db-4201-9e70-4aa4cc3ff703";
const browser = await chromium.launch({ channel: "chrome" });
for (const color of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: color });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/final-corner-${color}.png`, clip: { x: 330, y: 10, width: 120, height: 90 } });
  await ctx.close();
}
await browser.close();
