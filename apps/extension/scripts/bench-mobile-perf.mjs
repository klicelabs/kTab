/**
 * Mobile/tablet perf probe (diagnostic, not a test).
 * Emulates Galaxy-class phone viewport (412x915 @2.6x) + 4x CPU throttle on
 * the production build, seeds folders/cards/quick-links, then measures:
 * cold-load time-to-cards, backdrop-filter surface area, DOM size, vertical
 * scroll fps, folder-swipe latency/fps, quick-links drag fps, long tasks.
 * Run: cd apps/extension && bun run build && node scripts/bench-mobile-perf.mjs [label]
 * (Node, not Bun: Playwright's CDP pipe hangs under Bun on Windows.)
 * Env: KTAB_APPEARANCE=flat|liquid (default liquid), KTAB_BG_BLUR=px (default 0).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
	buildInteractionSeed,
	countBackdropNodes,
	launchExtension,
	openNewtab,
} from "./bench-lib.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const label = process.argv[2] ?? "run";
const OUTPUT_DIR = path.resolve(__dirname, "../.output/chrome-mv3");

function buildMobileSeed() {
	const seed = buildInteractionSeed();
	const folders = [];
	const itemOrder = { __root__: [] };
	const cards = [];
	let seq = 0;
	const roots = 8;
	for (let f = 0; f < roots; f += 1) {
		const id = `folder-${f + 1}`;
		folders.push({ id, name: `Folder ${f + 1}`, order: f, parentId: null });
		itemOrder[id] = [];
		itemOrder.__root__.push(`folder:${id}`);
		const count = f === 0 ? 40 : 20;
		for (let c = 0; c < count; c += 1) {
			seq += 1;
			const cid = `card-${seq}`;
			cards.push({
				id: cid,
				folderId: id,
				title: `Bookmark ${seq}`,
				url: `https://example.com/${seq}`,
				favicon: null,
				thumbId: null,
				order: c,
				titleSource: null,
				origin: "local",
				capturedAt: null,
			});
			itemOrder[id].push(`card:${cid}`);
		}
	}
	seed.state.folders = folders;
	seed.state.cards = cards;
	seed.state.itemOrder = itemOrder;
	seed.state.activeFolderId = "folder-1";
	if (process.env.KTAB_APPEARANCE) {
		seed.state.settings.appearanceMode = process.env.KTAB_APPEARANCE;
	}
	if (process.env.KTAB_BG_BLUR) {
		seed.state.settings.background.blur = Number(process.env.KTAB_BG_BLUR);
	}
	seed.state.settings.quickLinks = {
		enabled: true,
		items: Array.from({ length: 9 }, (_, i) => ({
			id: `ql-${i + 1}`,
			label: `Site ${i + 1}`,
			url: `https://example${i + 1}.com/`,
		})),
	};
	return seed;
}

async function touchDrag(
	page,
	session,
	{ fromX, fromY, toX, toY, steps = 24, stepMs = 24 },
) {
	await session.send("Input.dispatchTouchEvent", {
		type: "touchStart",
		touchPoints: [{ x: fromX, y: fromY, id: 1 }],
	});
	for (let i = 1; i <= steps; i += 1) {
		const x = fromX + ((toX - fromX) * i) / steps;
		const y = fromY + ((toY - fromY) * i) / steps;
		await session.send("Input.dispatchTouchEvent", {
			type: "touchMove",
			touchPoints: [{ x, y, id: 1 }],
		});
		await page.waitForTimeout(stepMs);
	}
	await session.send("Input.dispatchTouchEvent", {
		type: "touchEnd",
		touchPoints: [],
	});
}

async function main() {
	if (!fs.existsSync(OUTPUT_DIR))
		throw new Error("build missing: bun run build");
	const { context, extensionId } = await launchExtension({ headless: true });
	const page = await openNewtab(context, extensionId, {
		seed: buildMobileSeed(),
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
	await page.waitForTimeout(600);

	const result = {
		label,
		viewport: "412x915@2.6 cpu4x",
		appearance: process.env.KTAB_APPEARANCE ?? "liquid",
		bgBlur: Number(process.env.KTAB_BG_BLUR ?? 0),
	};

	// Cold load: cards-on-first-paint timing (snapshot present after seed reload).
	result.coldLoad = await page.evaluate(async () => {
		const t0 = performance.now();
		const first = await new Promise((resolve) => {
			const check = () => {
				const n = document.querySelectorAll("[data-marquee-id]").length;
				if (n >= 1) resolve(performance.now() - t0 + n);
				else requestAnimationFrame(check);
			};
			check();
		});
		return { alreadyVisibleMs: Math.round(first) };
	});
	await page.reload({ waitUntil: "load" });
	result.coldReload = await page.evaluate(
		() =>
			new Promise((resolve) => {
				const t0 = performance.now();
				let maxN = 0;
				const deadline = t0 + 8000;
				const tick = () => {
					const n = document.querySelectorAll("[data-marquee-id]").length;
					maxN = Math.max(maxN, n);
					if (n >= 40)
						resolve({ msTo40: Math.round(performance.now() - t0), cells: n });
					else if (performance.now() > deadline)
						resolve({ msTo40: -1, cells: maxN });
					else requestAnimationFrame(tick);
				};
				tick();
			}),
	);
	// Preload timeline: neighbour mounts land at idle — when, and at what
	// main-thread cost, shows up as cell-count jumps + long tasks.
	result.preloadTimeline = [];
	for (const waitMs of [400, 800, 1300]) {
		await page.waitForTimeout(waitMs);
		result.preloadTimeline.push(
			await page.evaluate(() => ({
				cells: document.querySelectorAll("[data-marquee-id]").length,
				longTasks: (window.__ktabBench?.longTasks ?? []).map((t) => t.duration),
			})),
		);
	}

	result.backdrop = await countBackdropNodes(page);
	result.domNodes = await page.evaluate(
		() => document.querySelectorAll("*").length,
	);
	result.cellsActive = await page.evaluate(
		() => document.querySelectorAll("[data-marquee-id]").length,
	);

	const activeFolder = () =>
		page.evaluate(() => {
			const el = document.querySelector('[data-tab-id][aria-selected="true"]');
			return el?.getAttribute("data-tab-id") ?? null;
		});

	// Vertical scroll fps.
	await page.evaluate(() => {
		window.__ktabBench.reset();
		window.__ktabBench.enabled = true;
		window.__ktabBench.startFps();
	});
	for (let i = 0; i < 4; i += 1) {
		await touchDrag(page, session, {
			fromX: 206,
			fromY: 700,
			toX: 206,
			toY: 350,
		});
		await page.waitForTimeout(120);
	}
	result.verticalScroll = await page.evaluate(() => {
		const fps = window.__ktabBench.stopFps();
		const lt = window.__ktabBench.longTasks;
		window.__ktabBench.enabled = false;
		return {
			...fps,
			longTasks: lt.length,
			longTaskMs: lt.map((t) => t.duration),
		};
	});
	// Back to top of page for swipe measures.
	await page.evaluate(() => {
		document.querySelector("[data-speed-dial-scroll]")?.scrollTo({ top: 0 });
	});
	await page.waitForTimeout(400);

	// Folder swipe: horizontal drag left on the grid. Also records when the
	// active pill flips relative to touch-down/up (mid-gesture badge).
	const beforeFolder = await activeFolder();
	await page.evaluate(() => {
		window.__ktabBench.reset();
		window.__ktabBench.enabled = true;
		window.__ktabBench.startFps();
		window.__pillMarks = [];
		window.__pillObs = new MutationObserver(() => {
			const el = document.querySelector('[data-tab-id][aria-selected="true"]');
			window.__pillMarks.push({
				t: Math.round(performance.now()),
				id: el?.getAttribute("data-tab-id") ?? null,
			});
		});
		window.__pillObs.observe(document.body, {
			subtree: true,
			attributes: true,
			attributeFilter: ["aria-selected"],
		});
	});
	const swipeT0 = Date.now();
	await page.evaluate(() => {
		window.__pillMarks.push({ t: Math.round(performance.now()), id: "DOWN" });
	});
	await touchDrag(page, session, {
		fromX: 350,
		fromY: 640,
		toX: 80,
		toY: 640,
		steps: 18,
		stepMs: 30,
	});
	await page.evaluate(() => {
		window.__pillMarks.push({ t: Math.round(performance.now()), id: "UP" });
	});
	await page
		.waitForFunction(
			(prev) => {
				const el = document.querySelector(
					'[data-tab-id][aria-selected="true"]',
				);
				return el && el.getAttribute("data-tab-id") !== prev;
			},
			beforeFolder,
			{ timeout: 4000 },
		)
		.catch(() => {});
	const folderChangedMs = Date.now() - swipeT0;
	await page.waitForTimeout(500);
	result.folderSwipe = {
		before: beforeFolder,
		after: await activeFolder(),
		msUntilFolderChanged: folderChangedMs,
		...(await page.evaluate(() => {
			const fps = window.__ktabBench.stopFps();
			const lt = window.__ktabBench.longTasks;
			window.__ktabBench.enabled = false;
			window.__pillObs?.disconnect();
			return {
				...fps,
				longTasks: lt.length,
				longTaskMs: lt.map((t) => t.duration),
				longTaskTimes: lt.map((t) => t.t),
				pillMarks: window.__pillMarks,
			};
		})),
	};
	result.cellsAfterSwipe = await page.evaluate(
		() => document.querySelectorAll("[data-marquee-id]").length,
	);

	// Quick-links horizontal drag fps.
	const railBox = await page.evaluate(() => {
		const el = document.querySelector("[data-quick-links]");
		if (!el) return null;
		const r = el.getBoundingClientRect();
		return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
	});
	if (railBox) {
		await page.evaluate(() => {
			window.__ktabBench.reset();
			window.__ktabBench.enabled = true;
			window.__ktabBench.startFps();
		});
		await touchDrag(page, session, {
			fromX: railBox.x + 120,
			fromY: railBox.y,
			toX: railBox.x - 120,
			toY: railBox.y,
			steps: 16,
			stepMs: 30,
		});
		await page.waitForTimeout(400);
		result.quickLinksDrag = await page.evaluate(() => {
			const fps = window.__ktabBench.stopFps();
			const lt = window.__ktabBench.longTasks;
			window.__ktabBench.enabled = false;
			return {
				...fps,
				longTasks: lt.length,
				longTaskMs: lt.map((t) => t.duration),
			};
		});
	} else {
		result.quickLinksDrag = "rail not found";
	}

	const outDir = path.join(__dirname, "results");
	fs.mkdirSync(outDir, { recursive: true });
	const file = path.join(outDir, `mobile-perf-${label}.json`);
	fs.writeFileSync(file, JSON.stringify(result, null, 2));
	console.log(JSON.stringify(result, null, 2));
	console.log(`saved ${file}`);
	await context.close();
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
