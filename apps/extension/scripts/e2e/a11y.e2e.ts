import type { Page } from "@playwright/test";
// @ts-expect-error — plain .mjs harness, typed by its JSDoc contract only.
import { buildInteractionSeed, buildSeed } from "../bench-lib.mjs";
import { scanA11y } from "./fixtures/a11y";
import {
	expect,
	openNewtab,
	openPopup,
	seedSetup,
	serveArticle,
	settleUi,
	test,
} from "./fixtures/extension";

/**
 * Accessibility scans over the covered flows: every surface below must stay
 * at zero axe violations (WCAG 2.0/2.1/2.2 A+AA, layout and contrast included).
 * The non-layout rules also run headlessly in `scripts/verify-a11y.test.ts`;
 * this file is the layer that needs a real browser.
 *
 * Page-level scans cover the whole settled page. Dialog scans scope to the
 * dialog subtree: the dashboard behind a modal is inert by then, and its
 * (already scanned) chrome is not this surface's regression.
 */

/** Right-clicks the empty page surface until the page context menu opens. */
async function openPageContextMenu(page: Page) {
	const menu = page.getByRole("menu");
	await settleUi(page);
	for (const [x, y] of [
		[640, 650],
		[900, 650],
		[300, 650],
		[640, 500],
		[1100, 600],
	] as const) {
		await page.mouse.click(x, y, { button: "right" });
		// The menu mounts a few frames after the press; polling briefly per
		// point keeps the next right-click from closing a just-opening menu.
		await expect(menu)
			.toBeVisible({ timeout: 2000 })
			.catch(() => undefined);
		if (await menu.isVisible().catch(() => false)) return menu;
	}
	await expect(menu).toBeVisible();
	return menu;
}

/** Hover paints the active pill, the state a keyboard user lands on. */
async function activateFirstMenuItem(menu: ReturnType<Page["getByRole"]>) {
	const first = menu.getByRole("menuitem").first();
	await first.hover();
	await expect(first).toBeVisible();
}

test.describe("accessibility", () => {
	test("fresh newtab home", async ({ newtab }) => {
		await scanA11y(newtab, "fresh newtab home");
	});

	test("seeded home grid and folder view", async ({ newtab }) => {
		await seedSetup(newtab, buildInteractionSeed());
		await expect(newtab.locator('[data-marquee-id="card-1"]')).toBeVisible();
		await scanA11y(newtab, "seeded home grid");

		await newtab.locator('[data-marquee-id="folder-4"]').click();
		await expect(newtab.getByRole("button", { name: "Back" })).toBeVisible();
		await scanA11y(newtab, "folder view");
	});

	test("weather forecast panel", async ({ extension }) => {
		// Deterministic forecast: intercept open-meteo BEFORE the dashboard
		// first navigates. The weather runtime caches a reading in IndexedDB, so
		// a single un-intercepted early load (real network, CI slow path) would
		// otherwise be restored fresh by the seeded reload and win over this
		// payload.
		const dates = [
			"2026-12-22",
			"2026-12-23",
			"2026-12-24",
			"2026-12-25",
			"2026-12-26",
			"2026-12-27",
			"2026-12-28",
		];
		await extension.context.route(
			"https://api.open-meteo.com/**",
			(route) =>
				route.fulfill({
					contentType: "application/json",
					body: JSON.stringify({
						current: {
							time: "2026-12-22T12:00",
							temperature_2m: 24,
							weather_code: 0,
							is_day: 1,
							wind_speed_10m: 5,
						},
						hourly: {
							time: [],
							temperature_2m: [],
							weather_code: [],
							is_day: [],
						},
						daily: {
							time: dates,
							weather_code: [0, 0, 1, 2, 3, 61, 80],
							temperature_2m_max: [28, 27, 26, 25, 24, 23, 22],
							temperature_2m_min: [18, 17, 16, 15, 14, 13, 12],
							sunrise: dates.map(() => "06:00"),
							sunset: dates.map(() => "18:00"),
						},
						timezone: "America/Sao_Paulo",
					}),
				}),
		);
		const newtab = await openNewtab(
			extension,
			buildSeed({ folders: 1, cardsPerFolder: 2 }),
		);
		const widget = newtab.locator('[data-widget="weather"]').first();
		await expect(widget).toContainText("24°", { timeout: 15000 });
		await widget.click();
		await expect(
			newtab.getByRole("button", { name: /28°/ }).first(),
		).toBeVisible({ timeout: 10000 });
		// The panel is the "7-day forecast" dialog; scope to it like the other
		// dialog scans. The dashboard behind it is covered by the settled-home
		// scans, and axe's icon-ligature text heuristic is unstable over the
		// duplicated no-thumb card titles once an overlay adds text ahead of
		// the grid.
		const panel = newtab.getByRole("dialog", { name: "7-day forecast" });
		await expect(panel).toBeVisible();
		await expect(
			panel.getByRole("button", { name: /28°/ }).first(),
		).toBeVisible();
		await scanA11y(newtab, "weather forecast panel", {
			include: '[role="dialog"][aria-label="7-day forecast"]',
		});
	});

	test("settings wallpaper custom image", async ({ newtab }) => {
		// Seed the custom-wallpaper branch (slot button + pencil replace):
		// the settings-category scan above only covers the empty slot.
		const seed = buildSeed({ folders: 1, cardsPerFolder: 2 });
		seed.state.settings.background = {
			...seed.state.settings.background,
			type: "image",
			imageId: "custom-1",
			customWallpaper: { id: "custom-1", name: "Photo" },
		};
		await seedSetup(newtab, seed);
		await newtab.getByRole("button", { name: "Settings" }).click();
		const settings = newtab.getByRole("dialog", { name: "Settings" });
		await expect(settings).toBeVisible();
		await settings
			.getByRole("button", { name: "Wallpaper", exact: true })
			.click();
		await expect(
			newtab.getByRole("heading", { name: "Wallpaper", exact: true }),
		).toBeVisible();
		// Non-vacuous: the custom branch itself must be on screen.
		await expect(
			newtab.getByRole("button", { name: /Custom image/ }).first(),
		).toBeVisible();
		await expect(
			newtab.getByRole("button", { name: "Replace custom wallpaper" }),
		).toBeVisible();
		await scanA11y(newtab, "settings wallpaper (custom image)", {
			include: '[role="dialog"]',
		});
	});

	test("every settings category", async ({ newtab }) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 2 }));
		await newtab.getByRole("button", { name: "Settings" }).click();
		const settings = newtab.getByRole("dialog", { name: "Settings" });
		await expect(settings).toBeVisible();

		for (const pane of [
			"General",
			"Appearance",
			"Wallpaper",
			"Widgets",
			"Search",
			"Bookmarks",
			"Advanced",
		]) {
			// Scope to the sidebar nav: pane bodies can carry same-named buttons
			// (Widgets has its own "Search" button).
			await newtab
				.getByRole("navigation", { name: "Settings categories" })
				.getByRole("button", { name: pane, exact: true })
				.click();
			await expect(
				newtab.getByRole("heading", { name: pane, exact: true }),
			).toBeVisible();
			await scanA11y(newtab, `settings ${pane}`, {
				include: '[role="dialog"]',
			});
		}
	});

	test("search overlay and results", async ({ newtab }) => {
		await seedSetup(newtab, buildInteractionSeed());
		// Settled launcher name is the seeded placeholder ("Search the web",
		// bench-lib buildSeed); auto-wait lands after hydration.
		await newtab.getByRole("button", { name: "Search the web" }).click();
		await expect(newtab.getByRole("combobox")).toBeFocused();
		await scanA11y(newtab, "search overlay");

		await newtab.keyboard.type("Bookmark 31");
		await expect(
			newtab.getByRole("listbox", { name: "Search results" }),
		).toBeVisible();
		await scanA11y(newtab, "search results");
	});

	test("popup", async ({ extension, newtab }) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 2 }));
		const article = await serveArticle(extension.context);
		const popup = await openPopup(extension, article);
		await expect(
			popup.getByRole("textbox", { name: "Page title" }),
		).toHaveValue("A quiet reading list");
		await scanA11y(popup, "popup");
	});

	test("page context menu and selection tray", async ({ newtab }) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 2 }));
		const menu = await openPageContextMenu(newtab);
		await activateFirstMenuItem(menu);
		await scanA11y(newtab, "page context menu");

		await menu.getByRole("menuitem", { name: /Select all/ }).click();
		await expect(newtab.locator("[data-selection-tray]")).toBeVisible();
		await scanA11y(newtab, "selection tray");
	});

	test("folder tab context menu", async ({ newtab }) => {
		await seedSetup(newtab, buildInteractionSeed());
		await newtab
			.getByRole("tab", { name: "Folder 1" })
			.click({ button: "right" });
		const menu = newtab.getByRole("menu");
		await expect(menu).toBeVisible();
		await activateFirstMenuItem(menu);
		await scanA11y(newtab, "folder context menu");
	});

	test("recent actions dialog", async ({ newtab }) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 2 }));
		// Creating a folder commits a history entry, which is what makes the
		// page menu offer Recent actions at all.
		await newtab.getByRole("button", { name: "New folder" }).click();
		const rename = newtab.getByLabel(/Rename folder/);
		await expect(rename).toBeVisible();
		await rename.fill("History Probe");
		await rename.press("Enter");
		await expect(
			newtab.getByRole("tab", { name: "History Probe" }),
		).toBeVisible();

		const menu = await openPageContextMenu(newtab);
		await menu.getByRole("menuitem", { name: /Recent actions/ }).click();
		const dialog = newtab.getByRole("dialog", { name: "Recent actions" });
		await expect(dialog).toBeVisible();
		await scanA11y(newtab, "recent actions dialog", {
			include: '[role="dialog"]',
		});
	});

	test("quick link editor dialog", async ({ newtab }) => {
		await seedSetup(newtab, buildSeed({ folders: 1, cardsPerFolder: 2 }));
		const chip = newtab.locator("[data-quick-link-id]").first();
		await expect(chip).toBeVisible();
		await chip.click({ button: "right" });
		await newtab.getByRole("menuitem", { name: /Add Quick Link/ }).click();
		const dialog = newtab.getByRole("dialog", { name: /Quick Link/ }).last();
		await expect(dialog).toBeVisible();
		await scanA11y(newtab, "quick link editor dialog", {
			include: '[role="dialog"]',
		});
	});
});
