import { chromium } from "playwright";
const out = "C:/Users/joao/.openmausbot/task-workspaces/0dee416e-13cf-4aba-9600-1f53977fb2d5/7f35482c-27db-4201-9e70-4aa4cc3ff703";
const browser = await chromium.launch({ channel: "chrome" });
const results = {};
for (const s of [
  { key: "1440-light", width: 1440, height: 900, color: "light" },
  { key: "1440-dark", width: 1440, height: 900, color: "dark" },
  { key: "390-light", width: 390, height: 844, color: "light" },
  { key: "390-dark", width: 390, height: 844, color: "dark" },
]) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height }, colorScheme: s.color, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/nav-top-${s.key}.png` });
  const box = (el) => el && (() => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })();
  const measure = () => page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Main"]');
    const content = nav?.querySelector(":scope > div");
    const [logo, links, right] = content ? [...content.children] : [];
    const b = (el) => el && (() => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })();
    return { nav: b(nav), logo: b(logo), links: b(links), cta: b(right), styles: nav ? { height: getComputedStyle(nav).height, maxWidth: getComputedStyle(nav).maxWidth, radius: getComputedStyle(nav.querySelector("span")).borderRadius } : null };
  });
  await page.evaluate(() => window.scrollTo(0, 420));
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/nav-docked-${s.key}.png` });
  results[s.key] = { top: await (async () => { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400); return measure(); })(), docked: await measure() };
  if (s.width === 1440) {
    const nav = await page.evaluate(() => { const r = document.querySelector('nav[aria-label="Main"]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    await page.screenshot({ path: `${out}/nav-corner-${s.color}.png`, clip: { x: nav.x - 10, y: nav.y - 10, width: 120, height: 90 } });
  }
  if (s.width === 390) {
    await page.locator("button[aria-controls=l1-mobile-menu]").click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/nav-menu-docked-${s.color}.png` });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}/nav-menu-top-${s.color}.png` });
  }
  await ctx.close();
}
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
const page = await ctx.newPage();
await page.goto("http://localhost:3001/", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
const states = [];
for (const y of [30, 50, 30, 20, 0]) {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await page.waitForTimeout(120);
  states.push({ y, height: await page.evaluate(() => getComputedStyle(document.querySelector('nav[aria-label="Main"]')).height) });
}
console.log(JSON.stringify({ results, hysteresis: states }, null, 2));
await browser.close();
