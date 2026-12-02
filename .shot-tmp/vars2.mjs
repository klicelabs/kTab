import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
const page = await ctx.newPage();
await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
const v = await page.evaluate(() => {
  const root = getComputedStyle(document.documentElement);
  const l1 = document.querySelector(".landing-l1");
  const l1s = l1 ? getComputedStyle(l1) : null;
  return {
    rootVars: ["--landing-container", "--shape-panel", "--landing-nav-bar-height", "--landing-background"].map((n) => [n, root.getPropertyValue(n)]),
    l1: l1s ? { bg: l1s.getPropertyValue("--background"), card: l1s.getPropertyValue("--card"), border: l1s.getPropertyValue("--border") } : null,
    sheets: [...document.styleSheets].map((s) => s.href).filter(Boolean),
  };
});
console.log(JSON.stringify(v, null, 2));
await browser.close();
