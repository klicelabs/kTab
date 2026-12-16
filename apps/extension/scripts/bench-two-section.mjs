/**
 * Two-section home probe (diagnostic, not a test).
 * Galaxy-class phone viewport (412x915 @2.6x) + 4x CPU throttle on the
 * production build, seeded like bench-mobile-perf, with
 * settings.twoSectionLayout=on unless KTAB_TWO_SECTION=off. Measures:
 * hero peek geometry, the section-crossing scroll fps (navbar spring +
 * grid settle run during this scroll), toolbar visibility flips both
 * ways, folder-pill landing on the grid, and a folder swipe inside the
 * grid section. Run: cd apps/extension && bun run build &&
 * node scripts/bench-two-section.mjs [label]
 * (Node, not Bun: Playwright's CDP pipe hangs under Bun on Windows.)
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
const OUTPUT_DIR = path.resolve(__dirname, "../.output/chrome-mv3");
const TWO_SECTION = process.env.KTAB_TWO_SECTION !== "off";

function buildSeed() {
	const seed = buildInteractionSeed();
	const folders = [];
	const itemOrder = { __root__: [] };
	const cards = [];
	let seq = 0;
	for (let f = 0; f < 8; f += 1) {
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
	seed.state.settings.twoSectionLayout = TWO_SECTION;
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

async function sectionState(page) {
	return page.evaluate(() => {
		const frame = document.querySelector("[data-speed-dial-frame]");
		const toolbar = document.querySelector("[data-speed-dial-app-toolbar]");
		const grid = document.querySelector('[data-home-section="grid"]');
		const hero = document.querySelector('[data-home-section="hero"]');
		const scroller = document.querySelector("[data-speed-dial-scroll]");
		const inner = toolbar?.firstElementChild;
		const rect = (el) => {
			if (!el) return null;
			const r = el.getBoundingClientRect();
			return { top: Math.round(r.top), height: Math.round(r.height) };
		};
		return {
			twoSection: frame?.getAttribute("data-two-section") ?? null,
			gridSection: frame?.getAttribute("data-grid-section") ?? null,
			searchStuck: frame?.getAttribute("data-search-stuck") ?? null,
			toolbarInert: toolbar?.hasAttribute("inert") ?? null,
			toolbarOpacity:
				inner instanceof HTMLElement ? getComputedStyle(inner).opacity : null,
			toolbarOuterTransform:
				toolbar instanceof HTMLElement
					? getComputedStyle(toolbar).transform
					: null,
			scrollTop: scroller ? Math.round(scroller.scrollTop) : null,
			heroRect: rect(hero),
			gridRect: rect(grid),
			viewportHeight: window.innerHeight,
		};
	});
}

async function main() {
	if (!fs.existsSync(OUTPUT_DIR))
		throw new Error("build missing: bun run build");
	const { context, extensionId } = await launchExtension({ headless: true });
	const page = await openNewtab(context, extensionId, { seed: buildSeed() });
	await page.setViewportSize({ width: 412, height: 915 });
	const session = await context.newCDPSession(page);
	await session.send("Emulation.setDeviceMetricsOverride", {
		width: 412,
		height: 915,
		deviceScaleFactor: 2.6,
		mobile: true,
	});
	await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
	await page.waitForTimeout(800);

	const result = {
		label,
		twoSectionSeeded: TWO_SECTION,
		viewport: "412x915@2.6 cpu4x",
		initial: await sectionState(page),
	};

	// Section-crossing scroll: vertical touch drags down through the hero.
	await page.evaluate(() => {
		window.__ktabBench.reset();
		window.__ktabBench.enabled = true;
		window.__ktabBench.startFps();
	});
	for (let i = 0; i < 3; i += 1) {
		await touchDrag(page, session, {
			fromX: 206,
			fromY: 700,
			toX: 206,
			toY: 320,
		});
		await page.waitForTimeout(120);
	}
	await page.waitForTimeout(700);
	result.crossingScroll = await page.evaluate(() => {
		const fps = window.__ktabBench.stopFps();
		const lt = window.__ktabBench.longTasks;
		window.__ktabBench.enabled = false;
		return {
			...fps,
			longTasks: lt.length,
			longTaskMs: lt.map((t) => t.duration),
		};
	});
	result.afterScrollDown = await sectionState(page);

	// Deepen the scroll a little (user browsing the grid), then choose
	// another folder from the navbar: the new folder must start at the
	// top of the grid section, not where the scroll was left (Q3 obs).
	await page.evaluate(() => {
		const el = document.querySelector("[data-speed-dial-scroll]");
		el?.scrollTo({ top: (el?.scrollTop ?? 0) + 400 });
	});
	await page.waitForTimeout(500);
	result.deepInGrid = await sectionState(page);

	// Back to the hero (instant programmatic, the user gesture reversed).
	await page.evaluate(() => {
		document.querySelector("[data-speed-dial-scroll]")?.scrollTo({ top: 0 });
	});
	await page.waitForTimeout(700);
	result.backOnHero = await sectionState(page);

	// Return to the grid section, then click a folder pill there.
	await page.evaluate(() => {
		const el = document.querySelector("[data-speed-dial-scroll]");
		const grid = document.querySelector('[data-home-section="grid"]');
		if (!el || !grid) return;
		const top =
			el.scrollTop +
			(grid.getBoundingClientRect().top - el.getBoundingClientRect().top);
		el.scrollTo({ top: Math.max(0, top - 56) });
	});
	await page.waitForTimeout(700);
	result.backOnGrid = await sectionState(page);

	const pill = page.locator('[data-tab-id="folder-2"]').first();
	if ((await pill.count()) > 0 && TWO_SECTION) {
		await pill.click({ timeout: 3000 }).catch(() => undefined);
		await page.waitForTimeout(1100);
		result.afterPillClick = await sectionState(page);
		result.afterPillClick.activeFolder = await page.evaluate(() => {
			const el = document.querySelector('[data-tab-id][aria-selected="true"]');
			return el?.getAttribute("data-tab-id") ?? null;
		});
	}

	// Folder swipe inside the grid section (already parked there).
	await page.evaluate(() => {
		window.__ktabBench.reset();
		window.__ktabBench.enabled = true;
		window.__ktabBench.startFps();
	});
	const before = await page.evaluate(() => {
		const el = document.querySelector('[data-tab-id][aria-selected="true"]');
		return el?.getAttribute("data-tab-id") ?? null;
	});
	await touchDrag(page, session, {
		fromX: 350,
		fromY: 640,
		toX: 80,
		toY: 640,
		steps: 18,
		stepMs: 30,
	});
	await page
		.waitForFunction(
			(prev) => {
				const el = document.querySelector(
					'[data-tab-id][aria-selected="true"]',
				);
				return el && el.getAttribute("data-tab-id") !== prev;
			},
			before,
			{ timeout: 4000 },
		)
		.catch(() => {});
	await page.waitForTimeout(500);
	result.gridSwipe = {
		before,
		after: await page.evaluate(() => {
			const el = document.querySelector('[data-tab-id][aria-selected="true"]');
			return el?.getAttribute("data-tab-id") ?? null;
		}),
		...(await page.evaluate(() => {
			const fps = window.__ktabBench.stopFps();
			const lt = window.__ktabBench.longTasks;
			window.__ktabBench.enabled = false;
			return {
				...fps,
				longTasks: lt.length,
				longTaskMs: lt.map((t) => t.duration),
			};
		})),
	};
	result.final = await sectionState(page);

	const outDir = path.join(__dirname, "results");
	fs.mkdirSync(outDir, { recursive: true });
	const file = path.join(outDir, `two-section-${label}.json`);
	fs.writeFileSync(file, JSON.stringify(result, null, 2));
	console.log(JSON.stringify(result, null, 2));
	console.log(`saved ${file}`);
	await context.close();
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
