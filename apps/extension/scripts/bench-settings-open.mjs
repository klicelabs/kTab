/**
 * Settings open/close probe (diagnostic): tap gear → panel present +
 * interactive, long tasks during open; Esc close similarly.
 * Run: bun run build && node scripts/bench-settings-open.mjs [label]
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
	width: 412, height: 915, deviceScaleFactor: 2.6, mobile: true,
});
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(600);

await page.addInitScript(() => {
	window.__setMarks = [];
	try {
		new PerformanceObserver((l) => {
			for (const e of l.getEntries()) window.__setMarks.push({ t: Math.round(e.startTime), name: `long ${Math.round(e.duration)}ms` });
		}).observe({ type: "longtask" });
	} catch {}
});
await page.reload({ waitUntil: "load" });
await page.waitForTimeout(800);

const waitPanelPageTime = (wantOpen) =>
	page.evaluate(
		(want) =>
			new Promise((resolve) => {
				const started = performance.now();
				const tick = () => {
					const openAttr = document
						.querySelector("[data-settings-open]")
						?.getAttribute("data-settings-open");
					const title = document.getElementById("settings-panel-title");
					const done = want
						? openAttr === "true" && title !== null
						: openAttr === "false";
					if (done) resolve(Math.round(performance.now()));
					else if (performance.now() - started > 8000) resolve(-1);
					else setTimeout(tick, 16);
				};
				tick();
			}),
		wantOpen,
	);

const tapGear = async () => {
	const box = await page.evaluate(() => {
		const el = document.getElementById("settings-trigger");
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	});
	await page.evaluate(() => { window.__setMarks.push({ t: Math.round(performance.now()), name: "TAP" }); });
	await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: box.x, y: box.y, id: 1 }] });
	await page.waitForTimeout(50);
	await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
};
const t0 = await page.evaluate(() => performance.now());
await tapGear();
const tOpen = await waitPanelPageTime(true);
await page.waitForTimeout(1200);
const marksAfterOpen = await page.evaluate(() => window.__setMarks).catch(() => []);
await page.screenshot({ path: path.join(OUT, `settings-open-${label}.png`) }).catch(() => {});

await page.evaluate(() => { window.__setMarks.push({ t: Math.round(performance.now()), name: "ESC" }); });
await page.keyboard.press("Escape");
const tClosed = await waitPanelPageTime(false);
await page.waitForTimeout(600);
const marks = await page.evaluate(() => window.__setMarks).catch(() => []);

const result = { label, tapGearAt: Math.round(t0), panelAt: tOpen, openLatencyMs: tOpen > 0 ? tOpen - Math.round(t0) : null, closedAt: tClosed, marksAfterOpen, marks };
fs.writeFileSync(path.join(OUT, `settings-open-${label}.json`), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await context.close().catch(() => {});
