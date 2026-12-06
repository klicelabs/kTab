/** Regression: a large folder must render its last rows after scrolling.
 * Run after build: node scripts/verify-dial-grid-virtual-rows.mjs
 * Seeds one folder with 120 cards and checks the virtualized grid's tail.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import { buildSeed, launchExtension, openNewtab } from "./bench-lib.mjs";

const { context, extensionId, userDataDir } = await launchExtension({
	executablePath: process.env.BROWSER_EXE || undefined,
});
try {
	const cards = Number(process.env.CARDS ?? 120);
	const layout = process.env.LAYOUT ?? "card";
	const [width, height] = (process.env.VIEWPORT ?? "1280x800")
		.split("x")
		.map(Number);
	const twoFolders = process.env.NAVIGATE === "2";
	const lastId = twoFolders ? `card-${cards * 2}` : `card-${cards}`;
	const seed = buildSeed({ cardsPerFolder: cards, folders: twoFolders ? 2 : 1 });
	seed.state.settings.dialLayout = layout;
	// GRID_FIT=1 exercises the fit layout, whose per-cell alignment used to
	// force windowing on every folder — the regression this run guards.
	if (process.env.GRID_FIT === "1") seed.state.settings.gridFit = true;
	if (process.env.NAVIGATE === "1") {
		seed.state.folders[0].name = "Design";
		seed.state.folders.push({
			id: "folder-2",
			name: "Other",
			order: 1,
			parentId: null,
		});
		seed.state.itemOrder.__root.push("folder:folder-2");
		seed.state.itemOrder["folder-2"] = [];
		seed.state.activeFolderId = "folder-2";
	}
	const page = await openNewtab(context, extensionId, { seed });
	await page.setViewportSize({ width, height });
	if (process.env.NAVIGATE === "1") {
		await page.getByRole("tab", { name: "Design" }).click();
	}
	if (twoFolders) {
		await page.getByRole("tab", { name: "Folder 2" }).click();
	}
	await page.waitForSelector('[data-marquee-id="card-1"]', { timeout: 20000 });
	await page.waitForTimeout(600);
	if (process.env.RESTORE === "1") {
		await page
			.locator("[data-speed-dial-scroll]")
			.evaluate((el) => {
				el.scrollTop = el.scrollHeight;
			});
		await page.reload({ waitUntil: "load" });
		await page.waitForSelector('[data-marquee-id]', { timeout: 20000 });
		await page.waitForTimeout(600);
	}

	const scroller = page.locator("[data-speed-dial-scroll]");
	const before = await page.locator(".dial-grid [data-marquee-id]").count();
	const metrics = await scroller.evaluate((el) => ({
		scrollTop: el.scrollTop,
		scrollHeight: el.scrollHeight,
		clientHeight: el.clientHeight,
	}));
	await scroller.evaluate((el) => {
		el.scrollTop = el.scrollHeight;
	});
	await page.waitForTimeout(600);
	const after = await page.locator(".dial-grid [data-marquee-id]").count();
	const lastCard = await page
		.locator(`[data-marquee-id="${lastId}"]`)
		.count();
	const scrolled = await scroller.evaluate((el) => el.scrollTop);
	const lastInfo = lastCard
		? await page
				.locator(`[data-marquee-id="${lastId}"]`)
				.evaluate((el) => {
					const rect = el.getBoundingClientRect();
					return {
						visible: el.checkVisibility({
							checkVisibilityCSS: true,
							checkOpacity: true,
						}),
						contentVisibility: getComputedStyle(el).contentVisibility,
						top: Math.round(rect.top),
						bottom: Math.round(rect.bottom),
						width: Math.round(rect.width),
						height: Math.round(rect.height),
					};
				})
		: null;

	const virtualized = await page
		.locator(".dial-grid")
		.first()
		.getAttribute("data-virtualized");
	console.log(
		JSON.stringify({
			before,
			after,
			lastCard,
			lastInfo,
			scrolled,
			...metrics,
			virtualized,
		}),
	);
	assert.equal(lastCard, 1, "last card must render after scrolling to the bottom");
	if (process.env.GRID_FIT === "1" && cards < 250) {
		// Fit alignment is per cell, but the floor still applies: a small fit
		// grid is fully mounted, so every card is in the DOM before scrolling.
		assert.notEqual(
			virtualized,
			"true",
			"a fit grid under the threshold must not window",
		);
		assert.equal(before, cards, "fit grids under the threshold render every card");
	} else if (virtualized === "true") {
		assert.ok(after > before, "scrolling must reveal further rows");
	} else {
		assert.equal(before, cards, "non-virtualized grids render every card");
	}
	assert.equal(lastInfo?.visible, true, "last card must be visibly painted");
} finally {
	await context.close();
	fs.rmSync(userDataDir, { recursive: true, force: true });
}
