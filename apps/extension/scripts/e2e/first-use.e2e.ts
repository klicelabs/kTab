import { expect, settleUi, test, waitForDashboard } from "./fixtures/extension";

/**
 * First run of a brand-new profile: no folders, no cards. This is the state a
 * store install boots into, so it must be usable without any pre-existing data
 * and without a network round trip.
 */
test.describe("first use", () => {
	test("a fresh profile boots on one empty Home folder", async ({ newtab }) => {
		const tabs = newtab.getByRole("tablist", { name: "Folders" });
		await expect(tabs.getByRole("tab")).toHaveCount(1);
		await expect(tabs.getByRole("tab", { name: "Home" })).toBeVisible();
		await expect(newtab.locator("[data-marquee-id]")).toHaveCount(0);
		await expect(
			newtab.getByRole("button", { name: "Add a link" }),
		).toBeVisible();
	});

	test("the empty-state CTA creates the first bookmark", async ({ newtab }) => {
		await newtab.getByRole("button", { name: "Add a link" }).click();
		const settings = newtab.getByRole("dialog", { name: "Settings" });
		await expect(settings).toBeVisible();
		await expect(
			settings.getByRole("heading", { name: "Bookmarks" }),
		).toBeVisible();
		// The add-link form is mounted by the settings transition: wait for the
		// pane to stop re-rendering before typing, or the fill lands on a node
		// that is about to be replaced.
		await settleUi(newtab);

		const url = newtab.locator("#bookmark-url-input");
		await url.fill("https://news.ycombinator.com/");
		await expect(url).toHaveValue("https://news.ycombinator.com/");
		await newtab.locator("#bookmark-title-input").fill("Hacker News");
		const submit = newtab
			.getByRole("button", { name: "Add link", exact: true })
			.last();
		await expect(submit).toBeEnabled();
		await submit.click();

		await waitForDashboard(newtab);
		await expect(newtab.locator("[data-marquee-id]")).toHaveCount(1);
		// Footer title and thumbnail fallback title both carry the name.
		await expect(newtab.getByText("Hacker News").first()).toBeVisible();

		// The bookmark is persisted, not just rendered: a cold reload reads it
		// back from storage + IndexedDB.
		await newtab.reload();
		await waitForDashboard(newtab);
		await expect(newtab.locator("[data-marquee-id]")).toHaveCount(1);
		await expect(newtab.getByText("Hacker News").first()).toBeVisible();
	});
});
