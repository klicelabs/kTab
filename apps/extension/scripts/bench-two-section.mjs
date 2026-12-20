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
const REDUCED = process.env.KTAB_REDUCED === "1";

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
		// Folder 8 is the near-one-row folder: its max scroll sits inside
		// the old corridor (landing+~190), the parked-content repro.
		const count = f === 0 ? 40 : f === 7 ? 12 : 20;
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

async function wheelBurst(page, session, deltaY, count = 6) {
	// Under DSF 2.6 emulation each dispatched 120 arrives as ~46px
	// (line-mode conversion), so 6 events ≈ a deliberate 3-notch burst
	// on a real desktop wheel (accumulated ~277px ≥ the 240px intent).
	for (let i = 0; i < count; i += 1) {
		await session.send("Input.dispatchMouseEvent", {
			type: "mouseWheel",
			x: 206,
			y: 480,
			deltaX: 0,
			deltaY,
		});
		// No inter-event wait: real wheels/touchpads emit at 60–125Hz;
		// the intent window is 250ms, so the burst must land inside it.
	}
}

async function waitForSection(page, predicate, timeoutMs = 3000) {
	const t0 = Date.now();
	try {
		await page.waitForFunction(predicate, undefined, { timeout: timeoutMs });
		return { landed: true, ms: Date.now() - t0 };
	} catch {
		return { landed: false, ms: Date.now() - t0 };
	}
}

const AT_GRID_TOP = () => {
	const frame = document.querySelector("[data-speed-dial-frame]");
	const grid = document.querySelector('[data-home-section="grid"]');
	// Compact two-section lands 68px earlier (grid top at 56 + clearance) so
	// the first row clears the stuck chrome without a pager transform.
	const compact = frame?.getAttribute("data-two-section-compact") === "true";
	return (
		frame?.getAttribute("data-grid-section") === "grid" &&
		Math.abs(
			(grid?.getBoundingClientRect().top ?? 999) - (compact ? 124 : 56),
		) <= 8
	);
};

const AT_HERO = () => {
	const frame = document.querySelector("[data-speed-dial-frame]");
	const el = document.querySelector("[data-speed-dial-scroll]");
	return (
		frame?.getAttribute("data-grid-section") === "hero" && el?.scrollTop === 0
	);
};

/**
 * Start (don’t await) a landing-marks sampler in the page: resolves with
 * ms-from-sampler-start to toolbar-opaque, grid-items-opaque, and landed
 * (scrollTop at window.__flightTarget). Set __flightTarget first.
 */
function startFlightMarks(page) {
	return page.evaluate(
		() =>
			new Promise((resolve) => {
				const t0 = performance.now();
				const marks = {};
				const check = () => {
					const toolbarInner = document.querySelector(
						"[data-speed-dial-app-toolbar]",
					)?.firstElementChild;
					const grid = document.querySelector(".speed-dial-grid-region");
					const scroller = document.querySelector("[data-speed-dial-scroll]");
					if (
						!marks.toolbarOpaque &&
						toolbarInner instanceof HTMLElement &&
						Number(getComputedStyle(toolbarInner).opacity) >= 0.99
					)
						marks.toolbarOpaque = Math.round(performance.now() - t0);
					if (
						!marks.itemsOpaque &&
						grid instanceof HTMLElement &&
						Number(getComputedStyle(grid).opacity) >= 0.99
					)
						marks.itemsOpaque = Math.round(performance.now() - t0);
					if (
						!marks.landed &&
						scroller &&
						Math.abs(scroller.scrollTop - window.__flightTarget) < 1.5
					)
						marks.landed = Math.round(performance.now() - t0);
					if (marks.toolbarOpaque && marks.itemsOpaque && marks.landed) {
						resolve(marks);
						return;
					}
					if (performance.now() - t0 > 4000) {
						resolve(marks);
						return;
					}
					requestAnimationFrame(check);
				};
				requestAnimationFrame(check);
			}),
	);
}

async function setFlightTarget(page) {
	await page.evaluate(() => {
		const el = document.querySelector("[data-speed-dial-scroll]");
		const grid = document.querySelector('[data-home-section="grid"]');
		if (!el || !grid) return;
		// offsetTop chain (transform-free), mirroring the product's own
		// landing math — rects would include the 12px entrance offset.
		let top = 0;
		let node = grid;
		while (node && node !== el) {
			top += node.offsetTop;
			node =
				node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
		}
		const compact =
			document
				.querySelector("[data-speed-dial-frame]")
				?.getAttribute("data-two-section-compact") === "true";
		window.__flightTarget = Math.max(0, top - 56 - (compact ? 68 : 0));
	});
}

async function scrollToHero(page) {
	await page.evaluate(() => {
		document.querySelector("[data-speed-dial-scroll]")?.scrollTo({ top: 0 });
	});
	await page.waitForTimeout(500);
}

async function scrollToGridTop(page) {
	await page.evaluate(() => {
		const el = document.querySelector("[data-speed-dial-scroll]");
		const grid = document.querySelector('[data-home-section="grid"]');
		if (!el || !grid) return;
		const top =
			el.scrollTop +
			(grid.getBoundingClientRect().top - el.getBoundingClientRect().top);
		const compact =
			document
				.querySelector("[data-speed-dial-frame]")
				?.getAttribute("data-two-section-compact") === "true";
		el.scrollTo({ top: Math.max(0, top - 56 - (compact ? 68 : 0)) });
	});
	await page.waitForTimeout(600);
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
		// Navbar → first-row air: app-toolbar bottom to the current
		// slide's first cell (only meaningful while the grid is parked
		// at the top; goes negative once the grid scrolls under it).
		const firstCell = document.querySelector(
			'[data-folder-pager-track] [aria-hidden="false"] .dial-cell',
		);
		const firstRowGapPx =
			toolbar instanceof HTMLElement && firstCell instanceof HTMLElement
				? Math.round(
						firstCell.getBoundingClientRect().top -
							toolbar.getBoundingClientRect().bottom,
					)
				: null;
		return {
			twoSection: frame?.getAttribute("data-two-section") ?? null,
			gridSection: frame?.getAttribute("data-grid-section") ?? null,
			searchStuck: document
				.querySelector(".speed-dial-search-anchor")
				?.hasAttribute("data-stuck-anchor")
				? "true"
				: "false",
			toolbarInert: toolbar?.hasAttribute("inert") ?? null,
			toolbarOpacity:
				inner instanceof HTMLElement ? getComputedStyle(inner).opacity : null,
			toolbarOuterTransform:
				toolbar instanceof HTMLElement
					? getComputedStyle(toolbar).transform
					: null,
			scrollTop: scroller ? Math.round(scroller.scrollTop) : null,
			firstRowGapPx,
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
		const compact =
			document
				.querySelector("[data-speed-dial-frame]")
				?.getAttribute("data-two-section-compact") === "true";
		el.scrollTo({ top: Math.max(0, top - 56 - (compact ? 68 : 0)) });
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
	// ── One-gesture flights ─────────────────────────────────────────────
	if (REDUCED) {
		await session.send("Emulation.setEmulatedMedia", {
			media: "screen",
			features: [{ name: "prefers-reduced-motion", value: "reduce" }],
		});
		await page.waitForTimeout(300);
		result.reducedMediaMatches = await page.evaluate(
			() => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
		);
	}
	await scrollToHero(page);
	await page.evaluate(() => {
		window.__ktabBench.reset();
		window.__ktabBench.enabled = true;
		window.__ktabBench.startFps();
	});
	const flightT0 = Date.now();
	await setFlightTarget(page);
	const marksPromise = startFlightMarks(page);
	await wheelBurst(page, session, 120);
	await page.waitForTimeout(120);
	const earlySample = await page.evaluate(() => {
		const el = document.querySelector("[data-speed-dial-scroll]");
		const cell = document.querySelector('[aria-hidden="false"] .dial-cell');
		return {
			scrollTop: el ? Math.round(el.scrollTop) : null,
			cellTransform:
				cell instanceof HTMLElement
					? getComputedStyle(cell).transform
					: null,
		};
	});
	result._earlySample = earlySample;
	const wheelLanding = await waitForSection(page, AT_GRID_TOP, 3000);
	result.flightMarks = await marksPromise;
	const wheelSample80 = earlySample;
	result.oneGestureWheel = {
		...wheelLanding,
		msFromGesture: Date.now() - flightT0,
		scrollTopAtSample: wheelSample80,
		gridTop: (await sectionState(page)).gridRect?.top ?? null,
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

	// Reverse gesture mid-flight: burst down, reverse before landing.
	await scrollToHero(page);
	await wheelBurst(page, session, 120);
	await page.waitForTimeout(180);
	const midFlightTop = (await sectionState(page)).scrollTop;
	await wheelBurst(page, session, -120);
	const reversed = await waitForSection(page, AT_HERO, 3000);
	result.reverseMidFlight = {
		...reversed,
		midFlightScrollTop: midFlightTop,
		final: await sectionState(page),
	};

	// One fast touch fling from the hero (momentum must cross + park).
	await scrollToHero(page);
	await page.evaluate(() => {
		window.__ktabBench.reset();
		window.__ktabBench.enabled = true;
		window.__ktabBench.startFps();
	});
	await touchDrag(page, session, {
		fromX: 206,
		fromY: 760,
		toX: 206,
		toY: 260,
		steps: 8,
		stepMs: 6,
	});
	// A hard fling may overshoot the park (by design, beyond tolerance the
	// native momentum keeps its depth) — arriving in the section counts.
	const flingLanding = await waitForSection(
		page,
		() =>
			document
				.querySelector("[data-speed-dial-frame]")
				?.getAttribute("data-grid-section") === "grid",
		3500,
	);
	result.oneGestureTouchFling = {
		...flingLanding,
		final: await sectionState(page),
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

	// One wheel burst back home from the grid section's top.
	await scrollToGridTop(page);
	await wheelBurst(page, session, -120);
	const homeLanding = await waitForSection(page, AT_HERO, 3000);
	result.oneGestureBackHome = {
		...homeLanding,
		final: await sectionState(page),
	};

	// Slow-motion stills of the flight (judge seam/strobing/origin):
	// hero→grid via wheel burst, frames at 120/300/550ms.
	{
		const dir = path.join(__dirname, "results", `shots-flight-${label}`);
		fs.mkdirSync(dir, { recursive: true });
		await scrollToHero(page);
		await setFlightTarget(page);
		await wheelBurst(page, session, 120);
		for (const ms of [120, 300, 550]) {
			await page.waitForTimeout(ms === 120 ? 120 : ms === 300 ? 180 : 250);
			await page.screenshot({ path: path.join(dir, `mobile-down-${ms}ms.png`) });
		}
		await scrollToGridTop(page);
		await wheelBurst(page, session, -120);
		for (const ms of [120, 300, 550]) {
			await page.waitForTimeout(ms === 120 ? 120 : ms === 300 ? 180 : 250);
			await page.screenshot({ path: path.join(dir, `mobile-up-${ms}ms.png`) });
		}
		result.flightStillsDir = dir;
	}

	// Cold first flight vs warm repeat (first-animation jank attribution):
	// identical wheel bursts back-to-back, fps window + marks each.
	for (const [name, heroFirst] of [
		["coldFlight", true],
		["warmFlight", false],
	]) {
		await scrollToHero(page);
		await setFlightTarget(page);
		await page.evaluate(() => {
			window.__ktabBench.reset();
			window.__ktabBench.enabled = true;
			window.__ktabBench.startFps();
		});
		const sampler = startFlightMarks(page);
		await wheelBurst(page, session, 120);
		const landed = await waitForSection(page, AT_GRID_TOP, 3000);
		const fps = await page.evaluate(() => {
			const f = window.__ktabBench.stopFps();
			const lt = window.__ktabBench.longTasks;
			window.__ktabBench.enabled = false;
			return { ...f, longTasks: lt.length, longTaskMs: lt.map((t) => t.duration) };
		});
		result[name] = { landed: landed.landed, marks: await sampler, ...fps };
	}
	// Corridor behavior from deep in a big folder (seeded scrollTop 2000,
	// landing 787, corridor floor 1027):
	//  - moderate up-fling stops MID-LIST (native physics, > landing+240)
	//  - hard up-fling whose projection reaches the rest captures there
	//  - stream tail right after capture must not refire to hero
	//  - fresh notch after quietude at the rest flies home
	{
		const deepScroll = () =>
			page.evaluate(() => {
				const el = document.querySelector("[data-speed-dial-scroll]");
				if (el) el.scrollTop = 2000;
			});
		await deepScroll();
		await page.waitForTimeout(700);
		await touchDrag(page, session, {
			fromX: 206,
			fromY: 300,
			toX: 206,
			toY: 700,
			steps: 16,
			stepMs: 140,
		});
		await page.waitForTimeout(1800);
		const afterModerate = await sectionState(page);

		await deepScroll();
		await page.waitForTimeout(700);
		const timelinePromise = page.evaluate(
			() =>
				new Promise((resolve) => {
					const el = document.querySelector("[data-speed-dial-scroll]");
					const samples = [];
					const t0 = performance.now();
					const iv = setInterval(() => {
						samples.push([
							Math.round(performance.now() - t0),
							Math.round(el?.scrollTop ?? -1),
						]);
						if (performance.now() - t0 >= 6000) {
							clearInterval(iv);
							resolve(samples);
						}
					}, 100);
				}),
		);
		await touchDrag(page, session, {
			fromX: 206,
			fromY: 120,
			toX: 206,
			toY: 800,
			steps: 6,
			stepMs: 5,
		});
		// Tail DURING the capture flight: synthetic reverse burst in a tight
		// synchronous loop (CDP round-trips are slower than the 250ms stream
		// window and would fake a fresh gesture). Deep origin must block the
		// retarget; the capture still lands at the grid rest.
		await page.waitForTimeout(120);
		await page.evaluate(() => {
			const el = document.querySelector("[data-speed-dial-scroll]");
			for (let i = 0; i < 6; i += 1) {
				el?.dispatchEvent(
					new WheelEvent("wheel", {
						deltaY: -120,
						deltaMode: 0,
						bubbles: true,
						cancelable: true,
					}),
				);
			}
		});
		await waitForSection(page, AT_GRID_TOP, 3000);
		const afterCapture = await sectionState(page);
		await page.waitForTimeout(900);
		const afterTail = await sectionState(page);
		result.deepTimeline = await timelinePromise;
		// Fresh intent after quietude: same burst must now fly home.
		await page.waitForTimeout(600);
		await wheelBurst(page, session, -120);
		const freshHome = await waitForSection(page, AT_HERO, 3000);
		result.deepCapture = {
			afterModerate: {
				scrollTop: afterModerate.scrollTop,
				gs: afterModerate.gridSection,
			},
			afterCapture: {
				scrollTop: afterCapture.scrollTop,
				gs: afterCapture.gridSection,
			},
			afterTail: {
				scrollTop: afterTail.scrollTop,
				gs: afterTail.gridSection,
			},
			freshHome,
			final: await sectionState(page),
		};
	}
	// Wheel from deep rolls natively notch by notch (no flight at all).
	{
		// Let any flight/settle from the previous phase fully quiesce first.
		await page.waitForTimeout(1500);
		const jumpSamples = [];
		await page.evaluate(() => {
			const el = document.querySelector("[data-speed-dial-scroll]");
			if (el) el.scrollTop = 2000;
		});
		for (const wait of [0, 200, 400]) {
			if (wait) await page.waitForTimeout(wait);
			jumpSamples.push((await sectionState(page)).scrollTop);
		}
		const before = await sectionState(page);
		await wheelBurst(page, session, -120, 2);
		await page.waitForTimeout(700);
		const after = await sectionState(page);
		result.deepWheelNative = {
			before: before.scrollTop,
			after: after.scrollTop,
			jumpSamples,
		};
	}

	// One-row folder parked content: max scroll sits just past the landing.
	// Wheel down from the rest must ADVANCE and stay parked (quiet ×3),
	// a small drag release past the landing must stay, and max scroll
	// must hold indefinitely — no snap-back to the grid rest ever.
	{
		await scrollToHero(page);
		await wheelBurst(page, session, 120);
		await waitForSection(page, AT_GRID_TOP, 3000);
		const pill = page.locator('[data-tab-id="folder-8"]').first();
		if ((await pill.count()) > 0) await pill.click({ timeout: 3000 }).catch(() => undefined);
		await page.waitForTimeout(1200);
		const landing = await page.evaluate(() => {
			const el = document.querySelector("[data-speed-dial-scroll]");
			const frame = document.querySelector("[data-speed-dial-frame]");
			return {
				top: Math.round(el?.scrollTop ?? -1),
				max: el ? el.scrollHeight - el.clientHeight : -1,
				gs: frame?.getAttribute("data-grid-section"),
				active: document
					.querySelector('[data-tab-id][aria-selected="true"]')
					?.getAttribute("data-tab-id"),
			};
		});
		// One wheel notch down from the rest.
		await wheelBurst(page, session, 120, 1);
		await page.waitForTimeout(350);
		const parked1 = (await sectionState(page)).scrollTop;
		await page.waitForTimeout(450);
		const parked2 = (await sectionState(page)).scrollTop;
		// Small drag down, released past the landing.
		await touchDrag(page, session, {
			fromX: 206,
			fromY: 720,
			toX: 206,
			toY: 600,
			steps: 8,
			stepMs: 40,
		});
		await page.waitForTimeout(1000);
		const afterDrag = (await sectionState(page)).scrollTop;
		// To max scroll, hold.
		await page.evaluate(() => {
			const el = document.querySelector("[data-speed-dial-scroll]");
			if (el) el.scrollTop = el.scrollHeight;
		});
		await page.waitForTimeout(1000);
		const atMax = await sectionState(page);
		result.oneRowParked = {
			landing,
			parked1,
			parked2,
			afterDrag,
			atMax: { top: atMax.scrollTop, gs: atMax.gridSection },
		};
	}

	// Toolbar exit samples (mirrored path: scale/opacity/translate
	// intermediate, never a dry cut) + item zoom mid-flight, both ways.
	// Page-side timed sampler started BEFORE the burst (sequential Node
	// sampling would miss the flight entirely under emulation).
	function startTimedSampler(page, durationMs = 1000) {
		return page.evaluate((dur) => {
			const t0 = performance.now();
			const samples = [];
			const snap = () => {
				const toolbarInner = document.querySelector(
					"[data-speed-dial-app-toolbar]",
				)?.firstElementChild;
				const cell = document.querySelector('[aria-hidden="false"] .dial-cell');
				const heroItem =
					document.querySelector('[data-home-section="hero"]')
						?.firstElementChild;
				const searchBtn = document.querySelector(
					"[data-compact-search-control]",
				);
				const cs = (el) =>
					el instanceof HTMLElement
						? {
								opacity: getComputedStyle(el).opacity,
								transform: getComputedStyle(el).transform,
							}
						: null;
				return {
					t: Math.round(performance.now() - t0),
					scrollTop: Math.round(
						document.querySelector("[data-speed-dial-scroll]")
							?.scrollTop ?? -1,
					),
					toolbar: cs(toolbarInner),
					cell: cs(cell),
					heroItem: cs(heroItem),
					search: cs(searchBtn),
				};
			};
			return new Promise((resolve) => {
				const iv = setInterval(() => {
					samples.push(snap());
					if (performance.now() - t0 >= dur) {
						clearInterval(iv);
						resolve(samples);
					}
				}, 40);
			});
		}, durationMs);
	}
	const near = (samples, t) =>
		samples.reduce((best, s) =>
			Math.abs(s.t - t) < Math.abs(best.t - t) ? s : best,
		);

	{
		await scrollToGridTop(page);
		const sampler = startTimedSampler(page);
		await wheelBurst(page, session, -120);
		const samples = await sampler;
		result.toolbarExitSamples = [near(samples, 150), near(samples, 350), near(samples, 700)];
		result.toolbarExitSearch = [near(samples, 150), near(samples, 350), near(samples, 700)].map(
			(s) => ({ t: s.t, search: s.search }),
		);
		await waitForSection(page, AT_HERO, 3000);
	}
	{
		await scrollToHero(page);
		await setFlightTarget(page);
		const samplerDown = startTimedSampler(page);
		await wheelBurst(page, session, 120);
		const downSamples = await samplerDown;
		result.itemZoomDown = [near(downSamples, 250)];
		result.itemZoomDownSamples = downSamples;
		await waitForSection(page, AT_GRID_TOP, 3000);
		await scrollToGridTop(page);
		const samplerUp = startTimedSampler(page);
		await wheelBurst(page, session, -120);
		const upSamples = await samplerUp;
		result.itemZoomUp = [near(upSamples, 250)];
		result.itemZoomUpSamples = upSamples;
		await waitForSection(page, AT_HERO, 3000);
	}
	// Interruption during the exit: grab mid-flight, expect no jump and a
	// valid rest afterwards (settle completes to the nearest rest).
	{
		await scrollToGridTop(page);
		await wheelBurst(page, session, -120);
		await page.waitForTimeout(150);
		await page.mouse.move(206, 480);
		await page.mouse.down();
		const mid = await page.evaluate(() => ({
			scrollTop: Math.round(
				document.querySelector("[data-speed-dial-scroll]")?.scrollTop ?? -1,
			),
			toolbarOpacity: (() => {
				const el = document.querySelector(
					"[data-speed-dial-app-toolbar]",
				)?.firstElementChild;
				return el instanceof HTMLElement
					? getComputedStyle(el).opacity
					: null;
			})(),
		}));
		await page.mouse.up();
		await page.waitForTimeout(2500);
		result.exitInterrupt = { mid, final: await sectionState(page) };
	}

	// Weak drag (~30% of the trip, slow release): must spring BACK to the
	// hero rest, never strand mid-hero.
	const dragTimelinePromise = page.evaluate(
		() =>
			new Promise((resolve) => {
				const el = document.querySelector("[data-speed-dial-scroll]");
				const samples = [];
				const t0 = performance.now();
				const tick = () => {
					samples.push([
						Math.round(performance.now() - t0),
						Math.round(el?.scrollTop ?? -1),
					]);
					if (samples.length < 110) setTimeout(tick, 100);
					else resolve(samples);
				};
				tick();
			}),
	);
	await scrollToHero(page);
	await touchDrag(page, session, {
		fromX: 206,
		fromY: 700,
		toX: 206,
		toY: 470,
		steps: 16,
		stepMs: 55,
	});
	const weakDrag = await waitForSection(page, AT_HERO, 3500);
	result.weakDragHome = { ...weakDrag, final: await sectionState(page) };

	// Strong drag (~70%, slow-ish release): past the midpoint, must
	// complete to the grid landing.
	await scrollToHero(page);
	await touchDrag(page, session, {
		fromX: 206,
		fromY: 760,
		toX: 206,
		toY: 210,
		steps: 16,
		stepMs: 45,
	});
	const strongDrag = await waitForSection(
		page,
		() =>
			document
				.querySelector("[data-speed-dial-frame]")
				?.getAttribute("data-grid-section") === "grid",
		3500,
	);
	result.strongDragGrid = {
		...strongDrag,
		final: await sectionState(page),
	};
	result.dragTimeline = await dragTimelinePromise;

	// Desktop wheel: ONE notch (120px, real desktop delta) must fly.
	if (TWO_SECTION && !REDUCED) {
		await session.send("Emulation.clearDeviceMetricsOverride");
		await page.setViewportSize({ width: 1440, height: 900 });
		await page.waitForTimeout(800);
		await scrollToHero(page);
		await setFlightTarget(page);
		const desktopMarks = startFlightMarks(page);
		await session.send("Input.dispatchMouseEvent", {
			type: "mouseWheel",
			x: 720,
			y: 450,
			deltaX: 0,
			deltaY: 120,
		});
		result.desktopOneNotch = {
			marks: await desktopMarks,
			final: await sectionState(page),
		};
		// Desktop search-button exit: one notch back home, sample the
		// compact search segment materializing out (inverse path).
		{
			await page.waitForTimeout(900);
			await scrollToGridTop(page);
			const sampler = startTimedSampler(page);
			await session.send("Input.dispatchMouseEvent", {
				type: "mouseWheel",
				x: 720,
				y: 450,
				deltaX: 0,
				deltaY: -120,
			});
			const samples = await sampler;
			result.searchExitDesktop = [near(samples, 150), near(samples, 350), near(samples, 700)].map(
				(s) => ({ t: s.t, top: s.scrollTop, search: s.search }),
			);
			await waitForSection(page, AT_HERO, 3000);
		}
		// Desktop slow-motion stills of the same flight.
		{
			const dir = path.join(__dirname, "results", `shots-flight-${label}`);
			fs.mkdirSync(dir, { recursive: true });
			await scrollToHero(page);
			await session.send("Input.dispatchMouseEvent", {
				type: "mouseWheel",
				x: 720,
				y: 450,
				deltaX: 0,
				deltaY: 120,
			});
			for (const ms of [120, 300, 550]) {
				await page.waitForTimeout(ms === 120 ? 120 : ms === 300 ? 180 : 250);
				await page.screenshot({
					path: path.join(dir, `desktop-down-${ms}ms.png`),
				});
			}
		}
	}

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
