/**
 * Two-section home screenshots (diagnostic, not a test).
 * Desktop + mobile viewports, hero and grid states, mode seeded on
 * (KTAB_TWO_SECTION=off for the classic control). PNGs land in
 * scripts/results/shots-<label>/. Run after `bun run build` with Node.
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
const TWO_SECTION = process.env.KTAB_TWO_SECTION !== "off";
const OUT = path.join(__dirname, "results", `shots-${label}`);
fs.mkdirSync(OUT, { recursive: true });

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
	seed.state.settings.twoSectionLayout = TWO_SECTION;
	return seed;
}

async function scrollToGrid(page, vpName) {
	// Two passes: the first crossing flips the section springs, whose
	// transforms move rects by a few px — land again from settled rects.
	for (let pass = 0; pass < 2; pass += 1) {
		await page.evaluate(() => {
			const el = document.querySelector("[data-speed-dial-scroll]");
			const grid = document.querySelector('[data-home-section="grid"]');
			if (!el || !grid) return;
			const top =
				el.scrollTop +
				(grid.getBoundingClientRect().top - el.getBoundingClientRect().top);
			el.scrollTo({ top: Math.max(0, top - 56), behavior: "instant" });
		});
		await page.waitForTimeout(500);
	}
	await page.waitForTimeout(400);
	console.log(
		vpName,
		await page.evaluate(() => {
			const frame = document.querySelector("[data-speed-dial-frame]");
			const el = document.querySelector("[data-speed-dial-scroll]");
			const grid = document.querySelector('[data-home-section="grid"]');
			const toolbar = document.querySelector("[data-speed-dial-app-toolbar]");
			const firstCell = document.querySelector(
				'[data-folder-pager-track] [aria-hidden="false"] .dial-cell',
			);
			return {
				gridSection: frame?.getAttribute("data-grid-section"),
				scrollTop: el?.scrollTop,
				gridTop: grid?.getBoundingClientRect().top,
				// Navbar bottom → first-row air (stuck glide shifts the
				// toolbar on mobile, so read it unstuck/desktop-first).
				firstRowGapPx:
					toolbar instanceof HTMLElement && firstCell instanceof HTMLElement
						? Math.round(
								firstCell.getBoundingClientRect().top -
									toolbar.getBoundingClientRect().bottom,
							)
						: null,
				toolbarOpacity: toolbar?.firstElementChild
					? getComputedStyle(toolbar.firstElementChild).opacity
					: null,
				toolbarInert: toolbar?.hasAttribute("inert"),
			};
		}),
	);
}

async function main() {
	const { context, extensionId } = await launchExtension({ headless: true });

	for (const vp of [
		{ name: "desktop", width: 1440, height: 900 },
		{ name: "mobile", width: 412, height: 915 },
	]) {
		const page = await openNewtab(context, extensionId, {
			seed: buildSeed(),
		});
		await page.setViewportSize({ width: vp.width, height: vp.height });
		await page.waitForTimeout(1200);
		await page.screenshot({ path: path.join(OUT, `${vp.name}-hero.png`) });
		await scrollToGrid(page, vp.name);
		await page.screenshot({ path: path.join(OUT, `${vp.name}-grid.png`) });
		await page.close();
	}

	console.log(`saved ${OUT}`);
	await context.close();
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
