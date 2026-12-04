import { expect, test } from "bun:test";
import {
	canStepSettingsNavigation,
	createSettingsNavigation,
	pushSettingsNavigation,
	stepSettingsNavigation,
} from "../src/components/newtab/settings/settings-types";

test("opens on General and records visited panes in one history", () => {
	const initial = createSettingsNavigation();
	expect(initial).toEqual({ entries: ["general"], index: 0 });
	expect(canStepSettingsNavigation(initial, "back")).toBe(false);
	expect(canStepSettingsNavigation(initial, "forward")).toBe(false);

	const appearance = pushSettingsNavigation(initial, "appearance");
	expect(appearance).toEqual({
		entries: ["general", "appearance"],
		index: 1,
	});
	expect(canStepSettingsNavigation(appearance, "back")).toBe(true);

	// Re-selecting the active category is not a new history entry.
	expect(pushSettingsNavigation(appearance, "appearance")).toBe(appearance);

	const wallpaper = pushSettingsNavigation(appearance, "wallpaper");
	expect(wallpaper).toEqual({
		entries: ["general", "appearance", "wallpaper"],
		index: 2,
	});
});

test("Back and Forward step through visited panes and stop at both ends", () => {
	const history = pushSettingsNavigation(
		pushSettingsNavigation(
			pushSettingsNavigation(createSettingsNavigation(), "appearance"),
			"wallpaper",
		),
		"search",
	);

	const backToWallpaper = stepSettingsNavigation(history, "back");
	expect(backToWallpaper.index).toBe(2);
	expect(backToWallpaper.entries[backToWallpaper.index]).toBe("wallpaper");

	const backToAppearance = stepSettingsNavigation(backToWallpaper, "back");
	expect(backToAppearance.entries[backToAppearance.index]).toBe("appearance");

	const backToGeneral = stepSettingsNavigation(backToAppearance, "back");
	expect(backToGeneral.entries[backToGeneral.index]).toBe("general");
	expect(stepSettingsNavigation(backToGeneral, "back")).toBe(backToGeneral);

	const forward = stepSettingsNavigation(backToGeneral, "forward");
	expect(forward.entries[forward.index]).toBe("appearance");

	const last = stepSettingsNavigation(
		stepSettingsNavigation(forward, "forward"),
		"forward",
	);
	expect(last.index).toBe(3);
	expect(stepSettingsNavigation(last, "forward")).toBe(last);
});

test("navigating after going back truncates the forward trail", () => {
	const atWallpaper = pushSettingsNavigation(
		pushSettingsNavigation(
			pushSettingsNavigation(createSettingsNavigation(), "appearance"),
			"wallpaper",
		),
		"search",
	);
	const back = stepSettingsNavigation(atWallpaper, "back");
	const next = pushSettingsNavigation(back, "bookmarks");

	expect(next).toEqual({
		entries: ["general", "appearance", "wallpaper", "bookmarks"],
		index: 3,
	});
	expect(canStepSettingsNavigation(next, "forward")).toBe(false);
});

test("a deep-linked pane starts its own single-entry history", () => {
	const search = createSettingsNavigation("search");
	expect(search).toEqual({ entries: ["search"], index: 0 });
	expect(canStepSettingsNavigation(search, "back")).toBe(false);
});
