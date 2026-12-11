/**
 * Quick-links touch probe (diagnostic):
 *  A) long-press a chip (stationary + small jitter): does the carousel
 *     scroll by itself while the menu tries to open?
 *  B) lift + drag a chip sideways: does the order change (touch DnD)?
 * Run: bun run build && node scripts/bench-quicklinks.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension, openNewtab, buildInteractionSeed } from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const seed = buildInteractionSeed();
seed.state.settings.quickLinks = {
	enabled: true,
	items: Array.from({ length: 9 }, (_, i) => ({
		id: `ql-${i + 1}`, label: `Site ${i + 1}`, url: `https://example${i + 1}.com/`,
	})),
};
const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, { seed });
await page.setViewportSize({ width: 412, height: 915 });
const session = await context.newCDPSession(page);
await session.send("Emulation.setDeviceMetricsOverride", {
	width: 412, height: 915, deviceScaleFactor: 2.6, mobile: true,
});
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(2000);
await page.evaluate(() => window.scrollTo(0, 0));

const chipState = () =>
	page.evaluate(() => {
		const content = document.querySelector('[data-slot="carousel-content"]');
		const chips = [...document.querySelectorAll("[data-quick-link-id]")].map((el) =>
			el.getAttribute("data-quick-link-id"),
		);
		const menuOpen = document.querySelector("[data-context-menu-portal]") !== null;
		return { transform: content?.style.transform ?? "", chips, menuOpen };
	});
const chipBox = (idx) =>
	page.evaluate((i) => {
		const el = document.querySelectorAll("[data-quick-link-id]")[i];
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	}, idx);

const touch = (type, x, y) =>
	session.send("Input.dispatchTouchEvent", {
		type,
		touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
	});

// A) long-press with jitter drift
const a = await chipBox(1);
const aBefore = await chipState();
await touch("touchStart", a.x, a.y);
for (let i = 1; i <= 14; i++) {
	await touch("touchMove", a.x + (i % 2 === 0 ? 3 : -2), a.y + (i % 3));
	await page.waitForTimeout(60);
}
await page.waitForTimeout(400);
const aMid = await chipState();
await page.screenshot({ path: path.join(OUT, `quicklinks-${label}-longpress.png`) }).catch(() => {});
await touch("touchEnd");
await page.waitForTimeout(600);
const aAfter = await chipState();

// B) lift + drag chip 2 rightward across chip 4
const b = await chipBox(1);
const bBefore = await chipState();
await touch("touchStart", b.x, b.y);
await page.waitForTimeout(450);
for (let i = 1; i <= 16; i++) {
	await touch("touchMove", b.x + i * 11, b.y);
	await page.waitForTimeout(40);
}
await page.screenshot({ path: path.join(OUT, `quicklinks-${label}-drag.png`) }).catch(() => {});
await touch("touchEnd");
await page.waitForTimeout(700);
const bAfter = await chipState();

const result = {
	label,
	longpress: { before: aBefore.transform, mid: aMid.transform, menuOpen: aMid.menuOpen, menuAfterRelease: aAfter.menuOpen, scrolledByItself: aBefore.transform !== aMid.transform },
	drag: { orderBefore: bBefore.chips, orderAfter: bAfter.chips, reordered: bBefore.chips.join() !== bAfter.chips.join() },
};
fs.writeFileSync(path.join(OUT, `quicklinks-${label}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await context.close().catch(() => {});
