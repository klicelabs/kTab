import { Buffer } from "node:buffer";
import { expect, settleUi, test, waitForDashboard } from "./fixtures/extension";

/** A minimal Netscape bookmark export with one folder, one subfolder, two links. */
const IMPORTED_HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1720000000" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
  <DL><p>
    <DT><H3 ADD_DATE="1720000001">Imported Work</H3>
    <DL><p>
      <DT><A HREF="https://alpha.example.test/">Imported Alpha</A>
      <DT><H3 ADD_DATE="1720000002">Imported Deep</H3>
      <DL><p><DT><A HREF="https://beta.example.test/">Imported Beta</A></DL><p>
    </DL><p>
  </DL><p>
</DL><p>
`;

/**
 * Importing a browser bookmarks HTML file is the migration path into kTab:
 * Settings → Bookmarks → Import from file, then confirm the merge dialog
 * (a fresh profile already holds the default Home folder, so the import is
 * staged behind the Keep/Replace choice instead of landing directly).
 */
test.describe("import bookmarks", () => {
	test("a Netscape HTML file imports its folders and links", async ({
		newtab,
	}) => {
		await newtab.getByRole("button", { name: "Settings" }).click();
		const settings = newtab.getByRole("dialog", { name: "Settings" });
		await expect(settings).toBeVisible();
		await settings.getByRole("button", { name: "Bookmarks" }).click();
		await expect(
			newtab.getByRole("heading", { name: "Bookmarks" }),
		).toBeVisible();
		await settleUi(newtab);

		await newtab.locator('input[type="file"]').setInputFiles({
			name: "bookmarks.html",
			mimeType: "text/html",
			buffer: Buffer.from(IMPORTED_HTML, "utf8"),
		});

		const dialog = newtab.getByRole("dialog", { name: "Import bookmarks?" });
		await expect(dialog).toBeVisible();
		await dialog.getByRole("button", { name: "Import", exact: true }).click();
		await expect(dialog).toBeHidden();

		await settings.getByRole("button", { name: "Close settings" }).click();
		await expect(settings).toBeHidden();
		await waitForDashboard(newtab);

		// The import reveals its first folder: the imported link and the
		// subfolder tile are on the grid, and the folder is a root tab.
		// (Footer and thumbnail fallback titles both carry a card's name.)
		await expect(newtab.getByText("Imported Alpha").first()).toBeVisible();
		await expect(newtab.getByText("Imported Deep").first()).toBeVisible();
		const tabs = newtab.getByRole("tablist", { name: "Folders" });
		await expect(
			tabs.getByRole("tab", { name: "Imported Work" }),
		).toBeVisible();

		// Imported content is persisted, not just rendered.
		await newtab.reload();
		await waitForDashboard(newtab);
		await expect(newtab.getByText("Imported Alpha").first()).toBeVisible();
	});
});
