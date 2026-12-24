import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { createManifest } from "../manifest";

// WXT turns entrypoints/newtab/index.html into newtab.html; the homepage
// override must name that emitted page or Firefox points at nothing.
const NEWTAB_ENTRYPOINT = "../entrypoints/newtab/index.html";
const NEWTAB_PAGE = "newtab.html";

test("Firefox overrides the homepage with the new tab page", () => {
	const manifest = createManifest({ browser: "firefox" });
	expect(manifest.chrome_settings_overrides).toEqual({
		homepage: NEWTAB_PAGE,
	});
	expect(existsSync(new URL(NEWTAB_ENTRYPOINT, import.meta.url))).toBe(true);
});

test("Chromium builds keep chrome_settings_overrides out", () => {
	for (const browser of ["chrome", "edge", "opera"] as const) {
		const manifest = createManifest({ browser });
		expect(manifest.chrome_settings_overrides).toBeUndefined();
	}
});

test("the homepage override is the only key Firefox adds", () => {
	const { chrome_settings_overrides: _firefoxOnly, ...firefox } =
		createManifest({ browser: "firefox" });
	const chrome = createManifest({ browser: "chrome" });
	// Chromium's background thumbnail refresh uses chrome.debugger
	// (Page.captureScreenshot). Firefox has no such API and captures through
	// tabs.captureTab, so the permission is Chromium-only.
	const chromePermissions = chrome.permissions ?? [];
	expect(chromePermissions).toContain("debugger");
	expect(firefox.permissions).not.toContain("debugger");
	expect(firefox).toEqual({
		...chrome,
		permissions: chromePermissions.filter((permission) => permission !== "debugger"),
	});
});
