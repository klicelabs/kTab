import { chromium } from "playwright";
const out = "C:/Users/joao/.openmausbot/task-workspaces/0dee416e-13cf-4aba-9600-1f53977fb2d5/7f35482c-27db-4201-9e70-4aa4cc3ff703";
const browser = await chromium.launch({ channel: "chrome" });
for (const n of [1, 2]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/aa-${n}.png` });
  await ctx.close();
}
await browser.close();
