/**
 * Touch DnD probe (diagnostic): hold-lift a grid card, drag it across
 * neighbours, drop — measuring order before/after, cell rects during the
 * drag (does anything follow the finger?), overlaps after drop, with
 * screenshots at lift / mid-drag / post-drop.
 * Run: bun run build && node scripts/bench-touch-drag.mjs [label]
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
const OUT = path.resolve(__dirname, "results", "touchdrag");
fs.mkdirSync(OUT, { recursive: true });

const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, {
	seed: buildInteractionSeed(),
});
await page.setViewportSize({ width: 412, height: 915 });
const session = await context.newCDPSession(page);
await session.send("Emulation.setDeviceMetricsOverride", {
	width: 412,
	height: 915,
	deviceScaleFactor: 2.6,
	mobile: true,
});
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(2500);

const cellInfo = () =>
	page.evaluate(() => {
		const cells = [...document.querySelectorAll("[data-marquee-id]")].map(
			(el) => {
				const r = el.getBoundingClientRect();
				return {
					id: el.getAttribute("data-marquee-id"),
					x: Math.round(r.x),
					y: Math.round(r.y),
					w: Math.round(r.width),
					h: Math.round(r.height),
					transform: el.style.transform || "",
				};
			},
		);
		return cells;
	});

const before = await cellInfo();
console.log("before:", JSON.stringify(before.slice(0, 4)));
const target = before[0];
const startX = target.x + target.w / 2;
const startY = target.y + target.h / 2;
const dest = before[3] ?? before[1];
const destX = dest.x + dest.w / 2;
const destY = dest.y + dest.h / 2;
console.log(
	`drag ${target.id} from (${startX},${startY}) to (${destX},${destY})`,
);

// Touch down, hold to lift (300ms), then slow drag to destination.
await session.send("Input.dispatchTouchEvent", {
	type: "touchStart",
	touchPoints: [{ x: startX, y: startY, id: 1 }],
});
await page.waitForTimeout(450);
const lifted = await cellInfo();
console.log("after hold (lift?):", JSON.stringify(lifted.slice(0, 2)));
await page
	.screenshot({ path: path.join(OUT, `${label}-lift.png`) })
	.catch(() => {});

const steps = 22;
for (let i = 1; i <= steps; i++) {
	const x = startX + ((destX - startX) * i) / steps;
	const y = startY + ((destY - startY) * i) / steps;
	await session.send("Input.dispatchTouchEvent", {
		type: "touchMove",
		touchPoints: [{ x, y, id: 1 }],
	});
	await page.waitForTimeout(45);
	if (i === 11) {
		const mid = await cellInfo();
		const dragged = mid.find((c) => c.id === target.id);
		console.log(
			"mid-drag dragged cell:",
			JSON.stringify(dragged),
			"expected near finger:",
			Math.round(x),
			Math.round(y),
		);
		await page
			.screenshot({ path: path.join(OUT, `${label}-mid.png`) })
			.catch(() => {});
	}
}
await session.send("Input.dispatchTouchEvent", {
	type: "touchEnd",
	touchPoints: [],
});
await page.waitForTimeout(900);
const after = await cellInfo();
await page
	.screenshot({ path: path.join(OUT, `${label}-after.png`) })
	.catch(() => {});

const orderOf = (cells) => cells.map((c) => c.id).join(",");
const overlaps = [];
for (let i = 0; i < after.length; i++) {
	for (let j = i + 1; j < after.length; j++) {
		const a = after[i];
		const b = after[j];
		const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
		const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
		if (ox > 4 && oy > 4) overlaps.push(`${a.id}x${b.id}:${ox}x${oy}`);
	}
}
// --- Cancel scenario: mid-drag touchCancel must restore the exact order ---
const currentOrder = () =>
	page.evaluate(() =>
		[...document.querySelectorAll("[data-marquee-id]")]
			.slice(0, 31)
			.map((el) => el.getAttribute("data-marquee-id"))
			.join(","),
	);
const cancelBaseline = await currentOrder();
const c2 = (await cellInfo())[1];
await session.send("Input.dispatchTouchEvent", {
	type: "touchStart",
	touchPoints: [{ x: c2.x + c2.w / 2, y: c2.y + c2.h / 2, id: 1 }],
});
await page.waitForTimeout(450);
for (let i = 1; i <= 10; i++) {
	await session.send("Input.dispatchTouchEvent", {
		type: "touchMove",
		touchPoints: [
			{ x: c2.x + c2.w / 2 + i * 18, y: c2.y + c2.h / 2 + i * 12, id: 1 },
		],
	});
	await page.waitForTimeout(45);
}
await session.send("Input.dispatchTouchEvent", {
	type: "touchCancel",
	touchPoints: [],
});
await page.waitForTimeout(900);
const cancelAfter = await currentOrder();
const cancelRestored = cancelAfter === cancelBaseline;
console.log("cancel restored:", cancelRestored);
if (!cancelRestored)
	console.log(" baseline:", cancelBaseline, "\n after:   ", cancelAfter);

// --- Autoscroll scenario: drag held at the bottom edge scrolls the page ---
const scrollBefore = await page.evaluate(
	() => document.querySelector("[data-speed-dial-scroll]")?.scrollTop ?? 0,
);
const c1 = (await cellInfo())[0];
await session.send("Input.dispatchTouchEvent", {
	type: "touchStart",
	touchPoints: [{ x: c1.x + c1.w / 2, y: c1.y + c1.h / 2, id: 1 }],
});
await page.waitForTimeout(450);
for (let i = 1; i <= 8; i++) {
	// Diagonal start (drag establishes), then travel to the bottom edge.
	const x = c1.x + c1.w / 2 + (i <= 4 ? i * 22 : 88);
	const y = c1.y + c1.h / 2 + (i <= 4 ? i * 16 : 64 + (i - 4) * 40);
	await session.send("Input.dispatchTouchEvent", {
		type: "touchMove",
		touchPoints: [{ x, y, id: 1 }],
	});
	await page.waitForTimeout(40);
}
await page.waitForTimeout(1100);
const scrollAfter = await page.evaluate(
	() => document.querySelector("[data-speed-dial-scroll]")?.scrollTop ?? 0,
);
await session.send("Input.dispatchTouchEvent", {
	type: "touchEnd",
	touchPoints: [],
});
await page.waitForTimeout(600);
console.log(
	`autoscroll: ${scrollBefore} -> ${scrollAfter} (delta ${scrollAfter - scrollBefore})`,
);
await page
	.screenshot({ path: path.join(OUT, `${label}-autoscroll.png`) })
	.catch(() => {});

const result = {
	label,
	before: orderOf(before),
	after: orderOf(after),
	overlaps,
	mid: lifted,
	cancelRestored,
	scrollDelta: scrollAfter - scrollBefore,
};
const file = path.join(OUT, `${label}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2));
console.log("order before:", result.before);
console.log("order after: ", result.after);
console.log("overlaps after:", JSON.stringify(overlaps));
console.log("moved:", result.before !== result.after);
console.log("saved", file);
await context.close().catch(() => {});
