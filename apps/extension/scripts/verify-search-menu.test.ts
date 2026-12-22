/**
 * Main search bar context menu contract.
 *
 * Long-press/right-click on the collapsed (or mobile-stuck) bar opens the
 * shared context menu with quick settings that already exist in Settings:
 * engine and icon-mode radios, search-bar / toolbar-shortcut visibility,
 * open-in-new-tab. The menu gesture must never open Search or focus the
 * input on release (the post-long-press click is swallowed), while a short
 * tap still opens Search exactly as before. The anchor stays a direct
 * child of .speed-dial-search-anchor — its CSS keys layout/hiding off that
 * relationship, so the menu wraps the field inside the anchor.
 * Behavioral evidence: scripts/bench-search-menu.mjs (tap/long-press/
 * submenu/right-click/swipe/keyboard scenarios).
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const source = readFileSync(
	new URL(
		"../src/components/newtab/search/unified-search.tsx",
		import.meta.url,
	),
	"utf8",
)
	.replace(/\r\n/g, "\n")
	.replace(/\s+/g, " ");

test("menu wraps the collapsed field inside the anchor, not around it", () => {
	// Anchor keeps its direct-child relationship with .speed-dial-search-anchor.
	expect(source).toContain("data-unified-search");
	expect(source.indexOf("data-unified-search")).toBeLessThan(
		source.indexOf("<ContextMenuTrigger>"),
	);
	expect(source).toContain("<ContextMenuTrigger>");
});

test("every item writes an existing setting through its settings action", () => {
	expect(source).toContain("updateSearch({ engine: value })");
	expect(source).toContain("iconMode: value as typeof search.iconMode");
	expect(source).toContain("updateSearch({ enabled: checked })");
	expect(source).toContain("updateSearch({ quickAccessEnabled: checked })");
	expect(source).toContain("updateSettings({ openInNewTab: checked })");
	expect(source).toContain("SEARCH_ENGINES.map");
});

test("the menu gesture cannot open search or focus the input", () => {
	// Menu opening arms suppression; the anchor's capture click swallows the
	// release click that would otherwise launch Search under the menu.
	expect(source).toContain("suppressLaunchRef.current = true");
	expect(source).toContain("onClickCapture");
	expect(source).toContain("stopPropagation()");
	// Short taps still launch: suppression only clears, never blocks outright.
	expect(source).toContain("onLauncherClick={openSearch}");
});
