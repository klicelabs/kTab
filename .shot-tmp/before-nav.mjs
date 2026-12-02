import { chromium } from "playwright";
const outDir = "C:/Users/joao/.openmausbot/task-workspaces/0dee416e-13cf-4aba-9600-1f53977fb2d5/7f35482c-27db-4201-9e70-4aa4cc3ff703";
const browser = await chromium.launch({ channel: "chrome" });
for (const s of [
  { name: "before-1440-light", width: 1440, height: 900, color: "light" },
  { name: "before-1440-dark", width: 1440, height: 900, color: "dark" },
  { name: "before-390-light", width: 390, height: 844, color: "light" },
  { name: "before-390-dark", width: 390, height: 844, color: "dark" },
]) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, colorScheme: s.color, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${outDir}/${s.name}.png` });
  if (s.width === 1440) {
    const m = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Main"]');
      const logo = nav?.firstElementChild;
      const r = nav?.getBoundingClientRect();
      return { nav: r && { x: r.x, y: r.y, w: r.width, h: r.height }, logo: logo && (() => { const b = logo.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })() };
    });
    console.log(s.name, JSON.stringify(m));
  }
  await ctx.close();
}
await browser.close();
