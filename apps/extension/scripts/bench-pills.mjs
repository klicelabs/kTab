/**
 * Folder pills touch probe (diagnostic):
 *  A) tap pill 2: navigates, order unchanged.
 *  B) hold pill 2 stationary: menu opens, lane does not scroll by itself,
 *     order unchanged.
 *  C) lift + drag pill 1 rightward across pill 3: order changes.
 *  D) lift + drag pill 1 rightward then touchCancel: order restored.
 * Run: bun run build && node scripts/bench-pills.mjs [label]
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

const pillState = () =>
	page.evaluate(() => {
		const pills = [...document.querySelectorAll("[data-tab-id]")].map((el) =>
			el.getAttribute("data-tab-id"),
		);
		const lane = document.querySelector("[data-toolbar-pill-carousel]");
		return {
			pills,
			laneScrollLeft: lane?.scrollLeft ?? -1,
			menuOpen: document.querySelector("[data-context-menu-portal]") !== null,
		};
	});
const pillBox = (idx) =>
	page.evaluate((i) => {
		const el = document.querySelectorAll("[data-tab-id]")[i];
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
	}, idx);

const touch = (type, x, y) =>
	session.send("Input.dispatchTouchEvent", {
		type,
		touchPoints:
			type === "touchEnd" || type === "touchCancel" ? [] : [{ x, y, id: 1 }],
	});
const tap = async (x, y) => {
	await touch("touchStart", x, y);
	await page.waitForTimeout(90);
	await touch("touchEnd");
	await page.waitForTimeout(600);
};

// A) tap pill 2
const a = await pillBox(1);
const aBefore = await pillState();
await tap(a.x, a.y);
const aAfter = await pillState();

// B) hold pill 2 stationary
const b = await pillBox(1);
await touch("touchStart", b.x, b.y);
await page.waitForTimeout(1000);
const bMid = await pillState();
await touch("touchEnd");
await page.waitForTimeout(600);
const bAfter = await pillState();
// close menu by tap outside
await tap(30, 300);
await page.waitForTimeout(400);

// C) lift + drag first pill rightward
await page.evaluate(() => {
	window.__pillEvents = [];
	for (const t of [
		"pointerdown",
		"pointermove",
		"pointerup",
		"pointercancel",
		"click",
		"contextmenu",
	]) {
		window.addEventListener(
			t,
			(e) => {
				window.__pillEvents.push(
					`${t}:${e.pointerType ?? ""}@${Math.round(e.clientX)},${Math.round(e.clientY)} target=${e.target?.dataset?.tabId ?? e.target?.tagName}`,
				);
			},
			true,
		);
	}
});
const c = await pillBox(0);
console.log("C start box:", JSON.stringify(c));
const cBefore = await pillState();
await touch("touchStart", c.x, c.y);
await page.waitForTimeout(450);
for (let i = 1; i <= 20; i++) {
	await touch("touchMove", c.x + i * 10, c.y);
	await page.waitForTimeout(40);
}
await page
	.screenshot({ path: path.join(OUT, `pills-${label}-drag.png`) })
	.catch(() => {});
console.log(
	"pillEvents during C drag:",
	JSON.stringify(
		await page.evaluate(() => window.__pillEvents ?? []).catch(() => []),
	),
);
console.log(
	"pillDebug:",
	JSON.stringify(
		await page.evaluate(() => window.__pillDebug ?? []).catch(() => []),
	),
);
await touch("touchEnd");
await page.waitForTimeout(700);
const cAfter = await pillState();
console.log("after C:", JSON.stringify(cAfter), "url:", page.url());

// D) lift + drag first pill then cancel
const d = await pillBox(0);
if (!d) {
	console.log("D skipped: no pills");
	const result = {
		label,
		tap: {
			orderBefore: aBefore.pills,
			orderAfter: aAfter.pills,
			unchanged: aBefore.pills.join() === aAfter.pills.join(),
		},
		hold: {
			menuOpenWhileHeld: bMid.menuOpen,
			laneScrollBefore: aAfter.laneScrollLeft,
			laneScrollMid: bMid.laneScrollLeft,
			orderUnchanged: bMid.pills.join() === aAfter.pills.join(),
			menuAfterRelease: bAfter.menuOpen,
		},
		drag: {
			orderBefore: cBefore.pills,
			orderAfter: cAfter.pills,
			reordered: cBefore.pills.join() !== cAfter.pills.join(),
		},
		cancel: { skipped: true },
	};
	fs.writeFileSync(
		path.join(OUT, `pills-${label}.json`),
		JSON.stringify(result, null, 2),
	);
	console.log(JSON.stringify(result, null, 2));
	await context.close().catch(() => {});
	process.exit(0);
}
const dBefore = await pillState();
await touch("touchStart", d.x, d.y);
await page.waitForTimeout(450);
for (let i = 1; i <= 16; i++) {
	await touch("touchMove", d.x + i * 10, d.y);
	await page.waitForTimeout(40);
}
await touch("touchCancel");
await page.waitForTimeout(700);
const dAfter = await pillState();

const result = {
	label,
	tap: {
		orderBefore: aBefore.pills,
		orderAfter: aAfter.pills,
		unchanged: aBefore.pills.join() === aAfter.pills.join(),
	},
	hold: {
		menuOpenWhileHeld: bMid.menuOpen,
		laneScrollBefore: aAfter.laneScrollLeft,
		laneScrollMid: bMid.laneScrollLeft,
		orderUnchanged: bMid.pills.join() === aAfter.pills.join(),
		menuAfterRelease: bAfter.menuOpen,
	},
	drag: {
		orderBefore: cBefore.pills,
		orderAfter: cAfter.pills,
		reordered: cBefore.pills.join() !== cAfter.pills.join(),
	},
	cancel: {
		orderBefore: dBefore.pills,
		orderAfter: dAfter.pills,
		restored: dBefore.pills.join() === dAfter.pills.join(),
	},
};
fs.writeFileSync(
	path.join(OUT, `pills-${label}.json`),
	JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
await context.close().catch(() => {});
