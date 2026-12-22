/**
 * Search-open CPU profile (diagnostic): CDP Profiler snapshots around the
 * tap that opens search; top self-time functions printed.
 * Run: bun run build && node scripts/bench-search-profile.mjs [label]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	launchExtension,
	openNewtab,
	buildInteractionSeed,
	startCpuProfile,
} from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, { seed: buildInteractionSeed() });
await page.setViewportSize({ width: 412, height: 915 });
const session = await context.newCDPSession(page);
await session.send("Emulation.setDeviceMetricsOverride", {
	width: 412, height: 915, deviceScaleFactor: 2.6, mobile: true,
});
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(2500);

const bar = await page.evaluate(() => {
	const el = document.querySelector(".speed-dial-search-anchor .ktab-search-field");
	const r = el.getBoundingClientRect();
	return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
const profile = await startCpuProfile(page);
await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: bar.x, y: bar.y, id: 1 }] });
await page.waitForTimeout(60);
await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
await page.waitForTimeout(1200);
const summary = await profile.stop();
console.log(JSON.stringify(summary, null, 2));
fs.writeFileSync(path.join(OUT, `search-profile-${label}.json`), JSON.stringify(summary, null, 2));
await context.close().catch(() => {});
