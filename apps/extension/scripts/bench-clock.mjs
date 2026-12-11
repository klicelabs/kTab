/**
 * Clock/greeting context menu probe (diagnostic):
 *  A) long-press the time: menu opens with the display toggles.
 *  B) tap "Show seconds": the readout gains a seconds field.
 *  C) toggle it back off and hide the greeting.
 * Run: bun run build && node scripts/bench-clock.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildInteractionSeed,
	launchExtension,
	openNewtab,
} from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const seed = buildInteractionSeed();
const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, { seed });
await page.setViewportSize({ width: 412, height: 915 });
const session = await context.newCDPSession(page);
await session.send("Emulation.setDeviceMetricsOverride", {
	width: 412,
	height: 915,
	deviceScaleFactor: 2.6,
	mobile: true,
});
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(2000);
await page.evaluate(() => window.scrollTo(0, 0));

const touch = (type, x, y) =>
	session.send("Input.dispatchTouchEvent", {
		type,
		touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
	});
const tap = async (x, y) => {
	await touch("touchStart", x, y);
	await page.waitForTimeout(90);
	await touch("touchEnd");
	await page.waitForTimeout(500);
};
const timeText = () =>
	page.evaluate(() => document.querySelector(".clock-time")?.textContent ?? "");
const timeBox = () =>
	page.evaluate(() => {
		const el = document.querySelector(".clock-time");
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	});
const menuItems = () =>
	page.evaluate(() =>
		[
			...document.querySelectorAll(
				"[data-context-menu-portal] [role^='menuitem']",
			),
		].map((el) => el.textContent?.trim()),
	);
const tapMenuItem = async (text) => {
	const box = await page.evaluate((t) => {
		const el = [
			...document.querySelectorAll(
				"[data-context-menu-portal] [role^='menuitem']",
			),
		].find((node) => node.textContent?.includes(t));
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	}, text);
	if (!box) return false;
	await tap(box.x, box.y);
	return true;
};

const before = await timeText();
const box = await timeBox();
await touch("touchStart", box.x, box.y);
await page.waitForTimeout(1100);
const itemsA = await menuItems();
await page
	.screenshot({ path: path.join(OUT, `clock-${label}-menu.png`) })
	.catch(() => {});
await touch("touchEnd");
await page.waitForTimeout(500);

const tappedSeconds = await tapMenuItem("Show seconds");
await page.waitForTimeout(1300);
const withSeconds = await timeText();

const box2 = await timeBox();
await touch("touchStart", box2.x, box2.y);
await page.waitForTimeout(1100);
const itemsC = await menuItems();
await touch("touchEnd");
await page.waitForTimeout(400);
const tappedSecondsOff = await tapMenuItem("Show seconds");
await page.waitForTimeout(600);
const afterOff = await timeText();
const box3 = await timeBox();
await touch("touchStart", box3.x, box3.y);
await page.waitForTimeout(1100);
await touch("touchEnd");
await page.waitForTimeout(400);
const tappedGreeting = await tapMenuItem("Show greeting");
await page.waitForTimeout(600);
const greetingGone = await page.evaluate(
	() => document.querySelector(".clock-greeting") === null,
);

const result = {
	label,
	before,
	menuItems: itemsA,
	withSeconds,
	afterOff,
	steps: {
		tappedSeconds,
		tappedSecondsOff,
		tappedGreeting,
		greetingGone,
		itemsC,
	},
};
fs.writeFileSync(
	path.join(OUT, `clock-${label}.json`),
	JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
await context.close().catch(() => {});
