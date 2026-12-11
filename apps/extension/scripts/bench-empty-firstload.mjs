/**
 * Empty-state-first-load probe (diagnostic, not a test).
 * Reproduces the device report "new tab opens showing only Add a link;
 * bookmarks appear after changing folder" with NO first-paint mirror
 * (seeded-cold: chrome.storage written via the service worker before any
 * page load, so the first load starts from store defaults until hydration).
 * Records when the empty CTA is visible vs when cells arrive.
 * Run: cd apps/extension && bun run build && node scripts/bench-empty-firstload.mjs [label]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildInteractionSeed, launchExtension } from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUT = path.resolve(__dirname, "results");
fs.mkdirSync(OUT, { recursive: true });

const RECORDER = `
(() => {
	const rec = (window.__ktabEmpty = { events: [] });
	const sample = () => {
		const cta = [...document.querySelectorAll("button")].some((b) => (b.textContent ?? "").includes("Add a link"));
		const cells = document.querySelectorAll("[data-marquee-id]").length;
		const key = cta + "|" + cells;
		const last = rec.events[rec.events.length - 1];
		if (!last || last.key !== key) rec.events.push({ t: Math.round(performance.now()), key, cta, cells });
	};
	const mo = new MutationObserver(sample);
	const begin = () => { mo.observe(document.documentElement, { childList: true, subtree: true }); sample(); };
	if (document.documentElement) begin(); else document.addEventListener("DOMContentLoaded", begin);
})();
`;

async function scenario(name, mutate) {
	const { context, extensionId } = await launchExtension({ headless: true });
	const seed = buildInteractionSeed();
	mutate?.(seed);
	// Pre-seed storage via the service worker: first page load has data in
	// chrome.storage but NO localStorage mirror (seeded-cold).
	let [sw] = context.serviceWorkers();
	if (!sw) sw = await context.waitForEvent("serviceworker", { timeout: 15000 });
	await sw.evaluate(
		(data) =>
			new Promise((res, rej) => {
				chrome.storage.local.set({ "perch-setup": JSON.stringify(data) }, () =>
					chrome.runtime.lastError ? rej(chrome.runtime.lastError) : res(),
				);
			}),
		seed,
	);

	const page = await context.newPage();
	await page.setViewportSize({ width: 412, height: 915 });
	await page.addInitScript(RECORDER);
	const session = await context.newCDPSession(page);
	await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	await page.goto(`chrome-extension://${extensionId}/newtab.html`, {
		waitUntil: "commit",
		timeout: 30000,
	});
	await page.waitForTimeout(4000);
	const events = await page
		.evaluate(() => window.__ktabEmpty?.events)
		.catch(() => null);
	const mirror = await page
		.evaluate(() => {
			try {
				return localStorage.getItem("setup-snapshot")?.length ?? null;
			} catch {
				return "err";
			}
		})
		.catch(() => null);
	const firstCtaMs = events?.find((e) => e.cta)?.t ?? null;
	const firstCellsMs = events?.find((e) => e.cells > 0)?.t ?? null;
	console.log(
		`[${name}] mirrorBytes=${mirror} firstCtaMs=${firstCtaMs} firstCellsMs=${firstCellsMs}`,
	);
	console.log(`[${name}] events=${JSON.stringify(events)}`);
	await context.close().catch(() => {});
	return { name, mirror, events, firstCtaMs, firstCellsMs };
}

const a = await scenario("no-mirror first load");
const b = await scenario("oversized favicons", (seed) => {
	// ~30KB data: favicon per card pushes the mirror JSON past its cap.
	const big = "data:image/png;base64," + "A".repeat(30_000);
	for (const c of seed.state.cards) c.favicon = big;
});
const result = { label, a, b };
const file = path.join(OUT, `empty-firstload-${label}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2));
console.log("saved", file);
