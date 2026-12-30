// @ts-expect-error — plain .mjs harness, typed by its JSDoc contract only.
import { buildSeed } from "../bench-lib.mjs";
import {
	expect,
	seedSetup,
	test,
	waitForDashboard,
} from "./fixtures/extension";

/**
 * Settings is where every preference lives. The pane must open from the
 * toolbar, keep its categories navigable, and persist a change across a cold
 * reload of the dashboard.
 */
test.describe("settings", () => {
	test.beforeEach(async ({ newtab }) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 2 }));
	});

	test("the toolbar opens settings and the categories switch panes", async ({
		newtab,
	}) => {
		await newtab.getByRole("button", { name: "Settings" }).click();
		const settings = newtab.getByRole("dialog", { name: "Settings" });
		await expect(settings).toBeVisible();
		await expect(
			newtab.getByRole("heading", { name: "General" }),
		).toBeVisible();
		await settings.getByRole("button", { name: "Appearance" }).click();
		await expect(
			newtab.getByRole("heading", { name: "Appearance" }),
		).toBeVisible();
		await settings.getByRole("button", { name: "Bookmarks" }).click();
		await expect(
			newtab.getByRole("heading", { name: "Bookmarks" }),
		).toBeVisible();
		await settings.getByRole("button", { name: "Close settings" }).click();
		await expect(settings).toBeHidden();
		await expect(newtab.locator('[data-marquee-id="card-1"]')).toBeVisible();
	});

	test("a toggle hides site titles and survives a reload", async ({
		newtab,
	}) => {
		// The footer row is the site title the toggle owns; the centered
		// fallback title on a thumbnail-less tile is the tile's identity and
		// stays. Assert on the footer, not on bare text.
		const footerTitle = newtab.locator(
			'[data-marquee-id="card-1"] .card-footer .title',
		);
		await expect(footerTitle).toHaveText("Bookmark 1");

		await newtab.getByRole("button", { name: "Settings" }).click();
		const titles = newtab.getByRole("switch", { name: "Show site titles" });
		await expect(titles).toHaveAttribute("aria-checked", "true");
		await titles.click();
		await expect(titles).toHaveAttribute("aria-checked", "false");

		await newtab.getByRole("button", { name: "Close settings" }).click();
		await expect(footerTitle).toHaveCount(0);

		await newtab.reload();
		await waitForDashboard(newtab);
		await expect(footerTitle).toHaveCount(0);
		await newtab.getByRole("button", { name: "Settings" }).click();
		await expect(
			newtab.getByRole("switch", { name: "Show site titles" }),
		).toHaveAttribute("aria-checked", "false");
	});
});
