// @ts-expect-error — plain .mjs harness, typed by its JSDoc contract only.
import { buildInteractionSeed } from "../bench-lib.mjs";
import { expect, seedSetup, test } from "./fixtures/extension";

/**
 * Unified search reaches saved pages across folders and the web in one list.
 * Keyboard and pointer must both be able to pick a row.
 */
test.describe("search", () => {
	test.beforeEach(async ({ newtab }) => {
		await seedSetup(newtab, buildInteractionSeed());
		// Settled launcher name is the seeded placeholder ("Search the web",
		// bench-lib buildSeed); auto-wait lands after hydration instead of
		// racing the pre-hydration fallback label.
		await newtab.getByRole("button", { name: "Search the web" }).click();
		// The overlay focuses its input after the open transition; typing before
		// that lands nowhere and the list stays empty.
		await expect(newtab.getByRole("combobox")).toBeFocused();
	});

	test("typing finds saved pages from other folders", async ({ newtab }) => {
		await newtab.keyboard.type("Bookmark 31");
		const results = newtab.getByRole("listbox", { name: "Search results" });
		await expect(results).toBeVisible();
		await expect(
			results.getByRole("option", { name: /Bookmark 31/ }).first(),
		).toBeVisible();
	});

	test("picking a folder result navigates into that folder", async ({
		newtab,
	}) => {
		await newtab.keyboard.type("Subfolder");
		const results = newtab.getByRole("listbox", { name: "Search results" });
		await results
			.getByRole("option", { name: /Subfolder/ })
			.first()
			.click();

		const navigation = newtab.getByRole("navigation", {
			name: "Folder navigation",
		});
		await expect(navigation.getByTitle("Subfolder")).toBeVisible();
		await expect(navigation.getByRole("tablist")).toBeVisible();
	});

	test("Escape closes the overlay without leaving the folder", async ({
		newtab,
	}) => {
		await newtab.keyboard.type("Bookmark");
		await expect(
			newtab.getByRole("listbox", { name: "Search results" }),
		).toBeVisible();
		await newtab.keyboard.press("Escape");
		await expect(
			newtab.getByRole("listbox", { name: "Search results" }),
		).toBeHidden();
		await expect(newtab.locator('[data-marquee-id="card-1"]')).toBeVisible();
	});
});
