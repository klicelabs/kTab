/**
 * Clean desktop probe for the two-section flight: one-notch down flight
 * with landing marks, then one-notch back home sampling the compact
 * search segment exit. Separate from bench-two-section because that
 * bench switches viewports mid-session and settle timers from earlier
 * phases pollute the desktop phase. Run after `bun run build` with Node.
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

function buildSeed() {
	const seed = buildInteractionSeed();
	const folders = [];
	const itemOrder = { __root__: [] };
	const cards = [];
	let seq = 0;
	for (let f = 0; f < 4; f += 1) {
		const id = `folder-${f + 1}`;
		folders.push({ id, name: `Folder ${f + 1}`, order: f, parentId: null });
		itemOrder[id] = [];
		itemOrder.__root__.push(`folder:${id}`);
		for (let c = 0; c < 12; c += 1) {
			seq += 1;
			cards.push({
				id: `card-${seq}`,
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
			itemOrder[id].push(`card:${seq}`);
		}
	}
	seed.state.folders = folders;
	seed.state.cards = cards;
	seed.state.itemOrder = itemOrder;
	seed.state.activeFolderId = "folder-1";
	seed.state.settings.twoSectionLayout = true;
	return seed;
}

function startSampler(page, durationMs = 2500) {
	return page.evaluate((dur) => {
		const t0 = performance.now();
		const marks = {};
		const samples = [];
		const toolbarInner = document.querySelector(
			"[data-speed-dial-app-toolbar]",
		)?.firstElementChild;
		const grid = document.querySelector(".speed-dial-grid-region");
		const scroller = document.querySelector("[data-speed-dial-scroll]");
		const searchBtn = document.querySelector("[data-compact-search-control]");
		const cs = (el) =>
			el instanceof HTMLElement
				? {
						opacity: getComputedStyle(el).opacity,
						transform: getComputedStyle(el).transform,
					}
				: null;
		const gearXOf = () => {
			const gear = document.querySelector("#settings-trigger");
			return gear instanceof HTMLElement
				? Math.round(gear.getBoundingClientRect().x)
				: null;
		};
		const iv = setInterval(() => {
			const t = Math.round(performance.now() - t0);
			samples.push({
				t,
				top: Math.round(scroller?.scrollTop ?? -1),
				toolbar: cs(toolbarInner),
				search: cs(searchBtn),
				gearX: gearXOf(),
			});
			if (!marks.toolbarOpaque && Number(cs(toolbarInner)?.opacity) >= 0.99)
				marks.toolbarOpaque = t;
			if (!marks.landed && Math.abs((scroller?.scrollTop ?? -999) - (window.__flightTarget ?? -999)) < 1.5)
				marks.landed = t;
			if (performance.now() - t0 >= dur) {
				clearInterval(iv);
			}
		}, 40);
		// Resolve via a second interval-free promise: poll in-page.
		return new Promise((resolve) => {
			const done = setInterval(() => {
				if (performance.now() - t0 >= dur) {
					clearInterval(done);
					resolve({ marks, samples });
				}
			}, 60);
		});
	}, durationMs);
}

async function setTarget(page) {
	await page.evaluate(() => {
		const el = document.querySelector("[data-speed-dial-scroll]");
		const grid = document.querySelector('[data-home-section="grid"]');
		if (!el || !grid) return;
		let top = 0;
		let node = grid;
		while (node && node !== el) {
			top += node.offsetTop;
			node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
		}
		window.__flightTarget = Math.max(0, top - 56);
	});
}

async function notch(page, session, deltaY) {
	await session.send("Input.dispatchMouseEvent", {
		type: "mouseWheel",
		x: 720,
		y: 450,
		deltaX: 0,
		deltaY,
	});
}

const { context, extensionId } = await launchExtension({ headless: true });
const page = await openNewtab(context, extensionId, { seed: buildSeed() });
await page.setViewportSize({ width: 1440, height: 900 });
const session = await context.newCDPSession(page);
await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.waitForTimeout(1200);

const result = { label };
// Down: one notch.
await setTarget(page);
const downSampler = startSampler(page);
await notch(page, session, 120);
result.down = await downSampler;
await page.waitForTimeout(600);
// Up: one notch back home, sample search + toolbar exit.
await setTarget(page);
const upSampler = startSampler(page);
await notch(page, session, -120);
result.up = await upSampler;
result.final = await page.evaluate(() => {
	const btn = document.querySelector("[data-compact-search-control]");
	const gear = document.querySelector("#settings-trigger");
	const r = (el) =>
		el instanceof HTMLElement ? el.getBoundingClientRect().toJSON() : null;
	return {
		top: document.querySelector("[data-speed-dial-scroll]")?.scrollTop,
		gs: document
			.querySelector("[data-speed-dial-frame]")
			?.getAttribute("data-grid-section"),
		searchPresent: Boolean(btn),
		searchRect: r(btn),
		gearRect: r(gear),
	};
});

const outDir = path.join(__dirname, "results");
fs.mkdirSync(outDir, { recursive: true });
const file = path.join(outDir, `desktop-flight-${label}.json`);
fs.writeFileSync(file, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
console.log(`saved ${file}`);
await context.close();
