import { chromium } from "playwright";
const outDir = "C:/Users/joao/.openmausbot/task-workspaces/0dee416e-13cf-4aba-9600-1f53977fb2d5/7f35482c-27db-4201-9e70-4aa4cc3ff703";
const browser = await chromium.launch({ channel: "chrome" });
for (const s of [
  { name: "after-1440-light", width: 1440, height: 900, color: "light" },
  { name: "after-1440-dark", width: 1440, height: 900, color: "dark" },
  { name: "after-390-light", width: 390, height: 844, color: "light" },
  { name: "after-390-dark", width: 390, height: 844, color: "dark" },
]) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, colorScheme: s.color, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${outDir}/${s.name}.png` });
  const m = await page.evaluate(() => {
    const h1 = document.querySelector("h1");
    const nav = document.querySelector('nav[aria-label="Main"]');
    const logo = nav?.querySelector("a");
    const cta = nav?.querySelector("a[target=_blank]");
    const b = (el) => el && (() => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })();
    return { h1: b(h1), nav: b(nav), logo: b(logo), cta: b(cta) };
  });
  console.log(s.name, JSON.stringify(m));
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${outDir}/docked-${s.color}-${s.width}.png` });
  await ctx.close();
}
await browser.close();
