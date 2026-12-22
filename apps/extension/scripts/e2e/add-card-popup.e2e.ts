// @ts-expect-error — plain .mjs harness, typed by its JSDoc contract only.
import { buildSeed } from "../bench-lib.mjs";
import {
	expect,
	openPopup,
	seedSetup,
	serveArticle,
	test,
	waitForDashboard,
} from "./fixtures/extension";

/**
 * The popup is the main way a page gets into the dashboard: it reads the
 * active tab, prefills the title and saves into the selected folder.
 */
test.describe("add a card from the popup", () => {
	test("the popup saves the active page into the active folder", async ({
		extension,
		newtab,
	}) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 2 }));
		await expect(newtab.locator("[data-marquee-id]")).toHaveCount(2);

		const article = await serveArticle(extension.context);
		const popup = await openPopup(extension, article);

		await expect(
			popup.getByRole("textbox", { name: "Page title" }),
		).toHaveValue("A quiet reading list");
		await expect(
			popup.getByRole("button", { name: "Save page" }),
		).toBeVisible();
		// A successful save closes the popup by itself, like the real action.
		const closed = popup.waitForEvent("close");
		await popup.getByRole("button", { name: "Save page" }).click();
		await closed;

		await newtab.reload();
		await waitForDashboard(newtab);
		await expect(newtab.locator("[data-marquee-id]")).toHaveCount(3);
		await expect(
			newtab.getByText("A quiet reading list").first(),
		).toBeVisible();
	});

	test("saving the same page twice updates the card instead of duplicating it", async ({
		extension,
		newtab,
	}) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 1 }));
		const article = await serveArticle(extension.context);

		for (const expected of [2, 2]) {
			const popup = await openPopup(extension, article);
			await expect(
				popup.getByRole("textbox", { name: "Page title" }),
			).toHaveValue("A quiet reading list");
			const closed = popup.waitForEvent("close");
			await popup.getByRole("button", { name: "Save page" }).click();
			await closed;
			await newtab.reload();
			await waitForDashboard(newtab);
			await expect(newtab.locator("[data-marquee-id]")).toHaveCount(expected);
		}
	});
});
