/**
 * Hover effect for the Home's tiles: one setting, one attribute on <html>, and
 * CSS for the look. "Selection" is the shared hover frame the product shipped
 * with; "zoom" lifts the whole tile.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { DEFAULT_SETTINGS } from "../src/lib/constants";
import {
	HOVER_EFFECTS,
	hoverEffectParts,
	normalizeHoverEffect,
} from "../src/lib/hover-effect";
import { normalizeState } from "../src/lib/storage";

const read = (path: string) =>
	readFileSync(new URL(path, import.meta.url), "utf8");

const tokens = read("../../../packages/ui/src/styles/product.css");
const provider = read("../src/components/newtab/appearance-provider.tsx");
const dialGrid = read("../src/components/newtab/dial-grid.tsx");
const quickLinks = read("../src/components/newtab/quick-links.tsx");
const generalPane = read(
	"../src/components/newtab/settings/panes/general-pane.tsx",
);
const cardTile = read("../../../packages/ui/src/product/card-tile.tsx");
const folderTile = read("../../../packages/ui/src/product/folder-tile.tsx");
const iconAppTile = read("../src/components/newtab/icon-app-tile.tsx");
const iconModeTile = read("../src/components/newtab/icon-mode-tile.tsx");

test("the three choices ship in the authored order", () => {
	expect(HOVER_EFFECTS.map((effect) => effect.label)).toEqual([
		"None",
		"Zoom",
		"Selection",
	]);
});

test("selection is the default and an unknown value falls back to it", () => {
	expect(DEFAULT_SETTINGS.hoverEffect).toBe("selection");
	expect(normalizeHoverEffect(undefined)).toBe("selection");
	expect(normalizeHoverEffect("sparkle")).toBe("selection");
	expect(normalizeHoverEffect(7)).toBe("selection");
	// The removed light choices must not resurrect a half effect.
	expect(normalizeHoverEffect("light")).toBe("selection");
	expect(normalizeHoverEffect("zoom-light")).toBe("selection");
	for (const effect of HOVER_EFFECTS) {
		expect(normalizeHoverEffect(effect.value)).toBe(effect.value);
	}
	const stored = structuredClone(DEFAULT_SETTINGS);
	(stored as unknown as Record<string, unknown>).hoverEffect = "nope";
	expect(
		normalizeState({ settings: stored } as never).settings.hoverEffect,
	).toBe("selection");
});

test("each choice switches on exactly its parts", () => {
	expect(hoverEffectParts("none")).toEqual({ selection: false, zoom: false });
	expect(hoverEffectParts("zoom")).toEqual({ selection: false, zoom: true });
	expect(hoverEffectParts("selection")).toEqual({
		selection: true,
		zoom: false,
	});
});

test("the choice reaches CSS as one attribute and gates the shared frame", () => {
	expect(provider).toContain("root.dataset.hoverEffect = hoverEffect;");
	// The selection frame is a component: it must not mount when the choice has
	// no selection in it, or the frame would appear over a "none" hover.
	expect(dialGrid).toContain("{hoverParts.selection ? (");
	expect(quickLinks).toContain("{hoverParts.selection ? (");
	expect(generalPane).toContain('label="Hover effect"');
});

test("zoom lifts the whole tile and every tile kind answers", () => {
	expect(tokens).toMatch(
		/html\[data-hover-effect="zoom"\] \[data-hover-tile\]:hover \{\s*transform: scale\(1\.04\);/s,
	);
	// Cards, folders (card AND icon variants share the folder shell), icons and
	// quick links all carry the marker.
	expect(cardTile).toContain('data-hover-tile=""');
	expect(folderTile).toContain('data-hover-tile=""');
	expect(quickLinks).toContain('data-hover-tile=""');
	expect(iconModeTile).toContain('data-hover-tile=""');
	// One target per tile: the flat app square only marks itself when it IS the
	// outer element (flat mode), never inside a glass pane.
	expect(iconAppTile).toContain('data-hover-tile={hoverTile ? "" : undefined}');
	expect(iconModeTile).toContain("hoverTile");
});

test("the lifted tile is not clipped by its cell", () => {
	// Paint containment on the cell cropped the scale into a thumbnail-only
	// zoom. The selector is layout-scoped so it outranks the containment rules.
	expect(tokens).toMatch(
		/html\[data-hover-effect="zoom"\] \.dial-grid \.dial-cell,\s*html\[data-hover-effect="zoom"\] \.dial-grid \.dial-icon-folder-cell \{\s*content-visibility: visible;\s*overflow: visible;/s,
	);
	// Touch and reduced motion get no lift.
	expect(tokens).toMatch(
		/@media \(hover: none\) \{\s*html\[data-hover-effect="zoom"\] \[data-hover-tile\]:hover \{\s*transform: none;/s,
	);
	expect(tokens).toMatch(
		/@media \(prefers-reduced-motion: reduce\) \{\s*html\[data-hover-effect="zoom"\] \[data-hover-tile\]:hover \{\s*transform: none;/s,
	);
});

test("the light effect is gone: no tracker, no halo, no sheen", () => {
	expect(tokens).not.toContain("data-hover-light");
	expect(tokens).not.toContain("--hover-light-x");
	expect(tokens).not.toMatch(/data-hover-effect="light"/);
	for (const source of [cardTile, folderTile, quickLinks, iconModeTile]) {
		expect(source).not.toContain("data-hover-light");
	}
	expect(read("../entrypoints/newtab/App.tsx")).not.toContain(
		"startHoverLightTracking",
	);
	expect(HOVER_EFFECTS.map((effect) => effect.value)).not.toContain("light");
});
