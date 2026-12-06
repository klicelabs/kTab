/**
 * Hover effect for the Home's tiles: one setting, four combinable parts, and
 * one attribute on <html> that CSS reads. "Selection" is the shared hover
 * frame the product shipped with; the rest are additive.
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
const lightTracker = read("../src/lib/hover-light.ts");
const cardTile = read("../../../packages/ui/src/product/card-tile.tsx");
const iconAppTile = read("../src/components/newtab/icon-app-tile.tsx");
const iconModeTile = read("../src/components/newtab/icon-mode-tile.tsx");

test("the six choices ship in the authored order", () => {
	expect(HOVER_EFFECTS.map((effect) => effect.label)).toEqual([
		"None",
		"Zoom",
		"Selection",
		"Light",
		"Zoom and light",
		"Selection and light",
	]);
});

test("selection is the default and an unknown value falls back to it", () => {
	expect(DEFAULT_SETTINGS.hoverEffect).toBe("selection");
	expect(normalizeHoverEffect(undefined)).toBe("selection");
	expect(normalizeHoverEffect("sparkle")).toBe("selection");
	expect(normalizeHoverEffect(7)).toBe("selection");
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
	expect(hoverEffectParts("none")).toEqual({
		selection: false,
		zoom: false,
		light: false,
	});
	expect(hoverEffectParts("zoom")).toEqual({
		selection: false,
		zoom: true,
		light: false,
	});
	expect(hoverEffectParts("selection")).toEqual({
		selection: true,
		zoom: false,
		light: false,
	});
	expect(hoverEffectParts("light")).toEqual({
		selection: false,
		zoom: false,
		light: true,
	});
	expect(hoverEffectParts("zoom-light")).toEqual({
		selection: false,
		zoom: true,
		light: true,
	});
	expect(hoverEffectParts("selection-light")).toEqual({
		selection: true,
		zoom: false,
		light: true,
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

test("zoom and light are CSS-owned, gated and cheap", () => {
	// Zoom: a transform on the tile, only for the choices that ask for it.
	expect(tokens).toMatch(
		/html\[data-hover-effect="zoom"\] \[data-hover-light\]:hover,\s*html\[data-hover-effect="zoom-light"\] \[data-hover-light\]:hover \{\s*transform: scale\(1\.04\);/s,
	);
	// Light: a pseudo-element radial gradient positioned by the tracker's vars.
	expect(tokens).toContain("--hover-light-x, 50%");
	expect(tokens).toContain("--hover-light-y, 50%");
	// Touch answers no hover; reduced motion keeps the light and drops the lift.
	expect(tokens).toMatch(/@media \(hover: none\) \{[\s\S]*?transform: none;/s);
	expect(tokens).toMatch(
		/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?data-hover-effect="zoom"[\s\S]*?transform: none;/s,
	);
	// The sheet lights the whole tile: above the thumbnail and the icon, or the
	// light only ever fell on the sliver of card surface they leave free.
	expect(tokens).toMatch(
		/z-index: 3;\s*pointer-events: none;\s*border-radius: inherit;\s*opacity: 0;\s*background: radial-gradient\(/s,
	);
	// ... and it spills around the tile: a halo the tile's own overflow cannot
	// clip (a child layer would be clipped on cards).
	expect(tokens).toMatch(
		/html\[data-hover-effect="light"\] \[data-hover-light\]:hover,\s*html\[data-hover-effect="zoom-light"\][\s\S]*?box-shadow:\s*0 0 0 1px/s,
	);
	// The zoom lifts the CARD, so the cell must stop clipping it — otherwise the
	// scale is cropped at the cell edge and reads as a thumbnail-only zoom. The
	// selector is layout-scoped on purpose: the containment rules it overrides
	// (.dial-grid[data-layout="card"] .dial-cell) win a bare `.dial-cell`.
	expect(tokens).toMatch(
		/html\[data-hover-effect="zoom"\] \.dial-grid \.dial-cell,\s*html\[data-hover-effect="zoom-light"\] \.dial-grid \.dial-cell \{\s*content-visibility: visible;\s*overflow: visible;/s,
	);
	// Exactly one hover target per tile: a glass pane wraps a flat app square,
	// and marking both nested a zoom inside another zoom (which clipped the icon).
	expect(iconAppTile).toContain(
		'data-hover-light={hoverLight ? "" : undefined}',
	);
	expect(iconModeTile).toContain("hoverLight");
	// Tiles carry the marker the tracker and the CSS key off.
	expect(cardTile).toContain('data-hover-light=""');
	// Tracking is delegated from one listener and idles unless the choice asks
	// for the light — a grid of hundreds of tiles must not add listeners.
	expect(lightTracker).toContain(
		'window.addEventListener("pointermove", onPointerMove, { passive: true })',
	);
	expect(lightTracker).toContain("LIGHT_EFFECTS.includes(effect)");
});
