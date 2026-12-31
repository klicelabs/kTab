import type { TargetBrowser, UserManifest } from "wxt";

/**
 * WXT emits entrypoints/newtab/index.html as newtab.html and writes
 * chrome_url_overrides.newtab from it. Firefox needs the same page declared as
 * the homepage override to offer kTab under Settings → Home → "New windows":
 *
 * - chrome_url_overrides.newtab only feeds Firefox's "New tabs" dropdown.
 * - chrome_settings_overrides.homepage feeds its "New windows" dropdown and is
 *   applied automatically on install, so the most recently installed
 *   homepage-overriding extension wins.
 *
 * Chromium builds get neither key: MV3 dropped homepage overrides there, new
 * windows already open the overridden new tab page, and the key would add an
 * install prompt.
 */
const FIREFOX_HOMEPAGE = "newtab.html";

/** Builds the manifest for the browser passed to WXT (`-b` / `--browser`). */
export function createManifest({
	browser,
}: {
	browser: TargetBrowser;
}): UserManifest {
	const manifest: UserManifest = {
		name: "kTab",
		// Firefox MV3 requires an explicit extension ID.
		browser_specific_settings: {
			gecko: {
				id: "{a1e9c3d2-5b74-4f08-9d26-3c8f70b41e55}",
				data_collection_permissions: { required: ["none"] },
			},
		},
		// No `version` here: WXT writes it from package.json, so a release bumps
		// one number instead of two that can drift.
		default_locale: "en",
		description: "A minimal, high-performance new tab extension & speed dial.",
		permissions: [
			"storage",
			"activeTab",
			"tabs",
			"scripting",
			"contextMenus",
			"bookmarks",
			// Auto-capturing thumbnails for saved-but-thumbless bookmarks needs
			// to know when a relevant site finishes loading. The
			// webNavigation.onCompleted url filter wakes the worker for exactly
			// the http(s) top-frame loads that can match a card.
			"webNavigation",
		],
		// Install-time host permissions for the pages the dashboard reads
		// (webNavigation events, tab URLs). Capturing requires the literal
		// "<all_urls>" pattern (see src/lib/thumbnail-permission.ts), which is
		// declared optional and granted once through the Settings pane's
		// "Allow access" consent flow — keeping the install warning narrow.
		host_permissions: ["http://*/*", "https://*/*"],
		optional_host_permissions: ["<all_urls>"],
		commands: {
			"add-current-page": {
				// Ctrl+Shift+D is Chrome's native "Bookmark all tabs" — it used
				// to fire both actions. Alt+Shift+D is unclaimed in Chromium
				// and Firefox defaults.
				suggested_key: { default: "Alt+Shift+D", mac: "Command+Shift+D" },
				description: "Save current page to kTab",
			},
		},
	};

	if (browser === "firefox") {
		manifest.chrome_settings_overrides = { homepage: FIREFOX_HOMEPAGE };
	} else {
		// Chrome's background thumbnail refresh photographs the lane tab via
		// Page.captureScreenshot (chrome.debugger), which works while the lane
		// window stays minimized and unfocused. Firefox has no chrome.debugger
		// API and uses tabs.captureTab instead, so the permission stays
		// Chromium-only.
		manifest.permissions = [...(manifest.permissions ?? []), "debugger"];
	}

	return manifest;
}
