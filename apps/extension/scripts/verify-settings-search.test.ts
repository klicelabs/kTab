import { expect, test } from "bun:test";
import {
	filterSettingsPaneGroups,
	normalizeSettingsQuery,
	searchSettingsEntries,
} from "../src/components/newtab/settings/settings-search";
import { SETTINGS_PANE_GROUPS } from "../src/components/newtab/settings/settings-types";

const allPanes = SETTINGS_PANE_GROUPS.flatMap((group) => group.panes);

test("an empty query returns no result rows and restores every category", () => {
	expect(searchSettingsEntries("")).toEqual([]);
	expect(searchSettingsEntries("   ")).toEqual([]);

	const groups = filterSettingsPaneGroups("");
	expect(groups).toEqual(SETTINGS_PANE_GROUPS);
	expect(groups.flatMap((group) => group.panes)).toEqual(allPanes);
});

test("search matches row labels first and keeps catalogue order", () => {
	const hits = searchSettingsEntries("clock");
	const labels = hits.map((hit) => hit.label);

	expect(labels[0]).toBe("Clock");
	expect(labels).toContain("Clock size");
	expect(labels.indexOf("Clock")).toBeLessThan(labels.indexOf("Clock size"));
	expect(hits.every((hit) => hit.pane === "widgets")).toBe(true);
});

test("search falls back to keywords and folds case and accents", () => {
	expect(normalizeSettingsQuery("  GLASS  ")).toBe("glass");
	const hits = searchSettingsEntries("dark");
	expect(hits[0]?.label).toBe("Theme");
	expect(hits[0]?.match).toBe("keywords");

	expect(searchSettingsEntries("squircle").map((hit) => hit.label)).toContain(
		"Corner rounding",
	);
	expect(searchSettingsEntries("hotkey").map((hit) => hit.label)).toContain(
		"Tab switcher shortcut",
	);
});

test("categories narrow to panes with matching rows or a matching label", () => {
	const clockGroups = filterSettingsPaneGroups("clock");
	expect(clockGroups).toHaveLength(1);
	expect(clockGroups[0]?.id).toBe("home");
	expect(clockGroups[0]?.panes).toEqual(["widgets"]);

	const bookmarkGroups = filterSettingsPaneGroups("bookmark");
	expect(bookmarkGroups.flatMap((group) => group.panes)).toContain("bookmarks");
	expect(bookmarkGroups.flatMap((group) => group.panes)).not.toContain(
		"appearance",
	);

	const wallpaperGroups = filterSettingsPaneGroups("wall");
	expect(wallpaperGroups.flatMap((group) => group.panes)).toEqual([
		"appearance",
		"wallpaper",
	]);
});

test("widget rows live only in the Widgets pane", () => {
	const seconds = searchSettingsEntries("seconds");
	expect(seconds[0]?.pane).toBe("widgets");
	expect(seconds[0]?.label).toBe("Show seconds");
	expect(
		filterSettingsPaneGroups("seconds").flatMap((group) => group.panes),
	).toEqual(["widgets"]);
	expect(
		searchSettingsEntries("name").some(
			(hit) => hit.pane === "widgets" && hit.label === "Your name",
		),
	).toBe(true);
	expect(
		searchSettingsEntries("date").some(
			(hit) => hit.pane === "widgets" && hit.label === "Date",
		),
	).toBe(true);
});

test("a query with no matches empties the category list", () => {
	expect(searchSettingsEntries("zzzzz")).toEqual([]);
	expect(filterSettingsPaneGroups("zzzzz")).toEqual([]);
});

test("clearing a query restores the full category list", () => {
	filterSettingsPaneGroups("clock");
	const restored = filterSettingsPaneGroups("");
	expect(restored.flatMap((group) => group.panes)).toEqual(allPanes);
});
