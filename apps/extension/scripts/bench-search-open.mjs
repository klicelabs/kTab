/**
 * Search-open probe (diagnostic): tap-to-focused-input and tap-to-results
 * latency on the mobile viewport, with long tasks during open.
 * Run: cd apps/extension && bun run build && node scripts/bench-search-open.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension, openNewtab } from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, {});
await page.setViewportSize({ width: 412, height: 915 });
const session = await context.newCDPSession(page);
await session.send("Emulation.setDeviceMetricsOverride", {
	width: 412,
	height: 915,
	deviceScaleFactor: 2.6,
	mobile: true,
});
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(1500);

await page.evaluate(() => {
	window.__searchMarks = [];
	const mark = (name) =>
		window.__searchMarks.push({ t: Math.round(performance.now()), name });
	const mo = new MutationObserver(() => {
		const open = document.querySelector("[data-search-open='true']") !== null;
		const results = document.querySelectorAll(
			"[data-search-option],[role='option']",
		).length;
		const focused = document.activeElement instanceof HTMLInputElement;
		mark(`open=${open} focused=${focused} results=${results}`);
	});
	mo.observe(document.body, {
		subtree: true,
		attributes: true,
		childList: true,
		attributeFilter: ["data-search-open", "aria-expanded"],
	});
	window.__searchObs = mo;
	const longObs = new PerformanceObserver((l) => {
		for (const e of l.getEntries())
			window.__searchMarks.push({
				t: Math.round(e.startTime),
				name: `longtask ${Math.round(e.duration)}ms`,
			});
	});
	try {
		longObs.observe({ type: "longtask", buffered: false });
	} catch {}
});

// Tap the resting search bar in the hero.
const bar = await page.evaluate(() => {
	const el =
		document.querySelector(".speed-dial-search-anchor .ktab-search-field") ??
		document.querySelector("[data-search-open]");
	if (!el) return null;
	const r = el.getBoundingClientRect();
	return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
console.log("search bar box:", JSON.stringify(bar));
const t0 = Date.now();
await page.evaluate(() =>
	window.__searchMarks.push({ t: Math.round(performance.now()), name: "TAP" }),
);
await session.send("Input.dispatchTouchEvent", {
	type: "touchStart",
	touchPoints: [{ x: bar.x, y: bar.y, id: 1 }],
});
await page.waitForTimeout(60);
await session.send("Input.dispatchTouchEvent", {
	type: "touchEnd",
	touchPoints: [],
});
await page.waitForTimeout(2500);
const marks = await page.evaluate(() => window.__searchMarks);
const out = { label, marks, wallMs: Date.now() - t0 };
const file = path.join(OUT, `search-open-${label}.json`);
fs.writeFileSync(file, JSON.stringify(out, null, 2));
console.log(JSON.stringify(marks, null, 2));
console.log("saved", file);
await page
	.screenshot({ path: path.join(OUT, `search-open-${label}.png`) })
	.catch(() => {});
await context.close().catch(() => {});
