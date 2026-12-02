import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
for (const s of [{w:1440,h:900},{w:390,h:844}]) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const q = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    return { nav: q('nav[aria-label="Main"]'), logo: q('nav[aria-label="Main"] a'), cta: q('nav[aria-label="Main"] a[target=_blank]'), h1: q("h1") };
  });
  console.log(s.w, JSON.stringify(m));
  await ctx.close();
}
await browser.close();
