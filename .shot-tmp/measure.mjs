import { chromium } from "playwright";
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
  await page.waitForTimeout(700);
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForTimeout(800);
  const m = await page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Main"]');
    const content = nav.querySelector(":scope > div");
    const [logo, links, right] = [...content.children];
    const b = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
    const n = b(nav), l = b(logo), li = b(links), c = b(right);
    return { nav: n, logo: l, links: li, cta: c, gapLogo: li.x - (l.x + l.w), gapCta: c.x - (li.x + li.w), radius: getComputedStyle(nav.querySelector("span")).borderRadius };
  });
  console.log(s.key, JSON.stringify(m));
  await ctx.close();
}
await browser.close();
