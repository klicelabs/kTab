import type { Page } from "@playwright/test";
// @ts-expect-error — plain .mjs harness, typed by its JSDoc contract only.
import { buildSeed } from "../bench-lib.mjs";
import {
	expect,
	seedSetup,
	test,
	waitForDashboard,
} from "./fixtures/extension";

/** Marquee ids in DOM order — the grid renders in itemOrder order. */
async function marqueeOrder(page: Page): Promise<string[]> {
	return page.evaluate(() =>
		[...document.querySelectorAll("[data-marquee-id]")].map(
			(el) => el.getAttribute("data-marquee-id") ?? "",
		),
	);
}

/**
 * Scripted pointer drag with trusted events, the same shape the interaction
 * bench uses: press, hold briefly so the drag sensor activates, travel in
 * steps, then release. Locator.dragTo is not used because the drop needs the
 * travel to register as a drag, not a click.
 */
async function pointerDrag(
	page: Page,
	from: { x: number; y: number },
	to: { x: number; y: number },
): Promise<void> {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.waitForTimeout(150);
	await page.mouse.move(to.x, to.y, { steps: 40 });
	await page.waitForTimeout(80);
	await page.mouse.up();
}

async function centerOf(
	page: Page,
	selector: string,
): Promise<{ x: number; y: number }> {
	const box = await page.locator(selector).boundingBox();
	if (!box) throw new Error(`no bounding box for ${selector}`);
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test.describe("drag to reorder", () => {
	test("dragging a card past another card changes the persisted order", async ({
		newtab,
	}) => {
		await newtab.setViewportSize({ width: 1600, height: 900 });
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 3 }));
		await expect(newtab.locator("[data-marquee-id]")).toHaveCount(3);
		expect(await marqueeOrder(newtab)).toEqual(["card-1", "card-2", "card-3"]);

		const from = await centerOf(newtab, '[data-marquee-id="card-1"]');
		// Aim at the far edge of card-3, not its center: dropping onto the
		// center combines the cards into a folder, while the edge is the
		// insert-after position that reorders.
		const target = await newtab
			.locator('[data-marquee-id="card-3"]')
			.boundingBox();
		if (!target) throw new Error("no bounding box for card-3");
		const to = {
			x: target.x + target.width * 0.9,
			y: target.y + target.height / 2,
		};
		await pointerDrag(newtab, from, to);

		await expect
			.poll(async () => marqueeOrder(newtab))
			.not.toEqual(["card-1", "card-2", "card-3"]);
		const order = await marqueeOrder(newtab);
		expect(order).toHaveLength(3);
		expect(order.indexOf("card-1")).toBeGreaterThan(order.indexOf("card-3"));

		// The new order is persisted, not just rendered.
		await newtab.reload();
		await waitForDashboard(newtab);
		await expect(newtab.locator("[data-marquee-id]")).toHaveCount(3);
		const persisted = await marqueeOrder(newtab);
		expect(persisted.indexOf("card-1")).toBeGreaterThan(
			persisted.indexOf("card-3"),
		);
	});
});
