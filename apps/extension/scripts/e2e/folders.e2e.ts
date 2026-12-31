// @ts-expect-error — plain .mjs harness, typed by its JSDoc contract only.
import { buildInteractionSeed } from "../bench-lib.mjs";
import {
	expect,
	seedSetup,
	test,
	waitForNavigationSettled,
} from "./fixtures/extension";

/**
 * Folder navigation is the product's spine: a folder in the grid opens into
 * its own page, the tab bar keeps the root reachable, and Back returns to
 * where the user came from.
 */
test.describe("folders", () => {
	test.beforeEach(async ({ newtab }) => {
		const seed = buildInteractionSeed();
		await seedSetup(newtab, seed);
		await expect(newtab.locator('[data-marquee-id="card-1"]')).toBeVisible();
		// The folder stack and browser Back are live only after navigation init
		// stamps the boot entry; pressing Back or opening a folder before that
		// races the hydration-time initializer.
		await waitForNavigationSettled(newtab, seed.state.activeFolderId);
	});

	test("opening a folder shows its contents and Back returns to the parent", async ({
		newtab,
	}) => {
		const navigation = newtab.getByRole("navigation", {
			name: "Folder navigation",
		});

		await newtab.locator('[data-marquee-id="folder-4"]').click();
		// Inside the subfolder the toolbar names it and the (empty) grid offers
		// the same add-link entry a first-use folder does.
		await expect(navigation.getByTitle("Subfolder")).toBeVisible();
		await expect(
			newtab.getByRole("button", { name: "Add a link" }),
		).toBeVisible();
		await newtab.getByRole("button", { name: "Back" }).click();
		await expect(newtab.locator('[data-marquee-id="card-1"]')).toBeVisible();
		await expect(newtab.locator('[data-marquee-id="folder-4"]')).toBeVisible();
	});

	test("the tab bar creates a root folder and renames it inline", async ({
		newtab,
	}) => {
		const tabs = newtab.getByRole("tablist", { name: "Folders" });
		await expect(tabs.getByRole("tab")).toHaveCount(3);

		// "New folder" creates a root folder and immediately opens its inline
		// rename, Vivaldi-style; Enter commits the typed name.
		await newtab.getByRole("button", { name: "New folder" }).click();
		const rename = newtab.getByLabel("Rename folder New Folder");
		await expect(rename).toBeVisible();
		await rename.fill("Side Projects");
		await rename.press("Enter");

		await expect(tabs.getByRole("tab")).toHaveCount(4);
		await expect(
			tabs.getByRole("tab", { name: "Side Projects" }),
		).toBeVisible();

		// The rename commits in memory first; folder data then persists to
		// IndexedDB (the chrome.storage envelope is compacted without the
		// bookmark tree). Wait for the tree to carry the new name so the
		// reload below cannot race the write.
		await expect
			.poll(async () =>
				newtab.evaluate(
					() =>
						new Promise<boolean>((resolve) => {
							const open = indexedDB.open("perch-db");
							open.onerror = () => resolve(false);
							open.onsuccess = () => {
								const tx = open.result.transaction("bookmark-tree", "readonly");
								const req = tx.objectStore("bookmark-tree").getAll();
								req.onsuccess = () =>
									resolve(JSON.stringify(req.result).includes("Side Projects"));
								req.onerror = () => resolve(false);
							};
						}),
				),
			)
			.toBe(true);

		// The new folder is persisted, not just rendered.
		await newtab.reload();
		await expect(
			newtab
				.getByRole("tablist", { name: "Folders" })
				.getByRole("tab", { name: "Side Projects" }),
		).toBeVisible();
	});

	test("the tab bar switches between root folders", async ({ newtab }) => {
		const tabs = newtab.getByRole("tablist", { name: "Folders" });
		await expect(tabs.getByRole("tab")).toHaveCount(3);

		await tabs.getByRole("tab", { name: "Folder 2" }).click();
		await expect(newtab.locator('[data-marquee-id="card-31"]')).toBeVisible();
		await expect(newtab.locator('[data-marquee-id="card-1"]')).toHaveCount(0);

		await tabs.getByRole("tab", { name: "Folder 1" }).click();
		await expect(newtab.locator('[data-marquee-id="card-1"]')).toBeVisible();
	});
});
