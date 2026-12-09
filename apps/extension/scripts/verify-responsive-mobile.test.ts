/**
 * Mobile/responsive corrections (#15 rework): selection reveal, Settings
 * full-page shell, floating folder-pill carousel, free quick-link scroll,
 * plain photo credit, and long-press context menus that fit the viewport.
 *
 * These are contract tests over the shipped sources (the same style as
 * verify-sidebar-frost / verify-dial-grid-gutter): each correction is a
 * behavior of a specific rule or option, and the test fails if that rule or
 * option regresses, whatever the surrounding code looks like.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);

const productCss = read("../../../packages/ui/src/styles/product.css");
const toolbarPill = read("../../../packages/ui/src/product/toolbar-pill.tsx");
const navigationToolbar = read(
	"../src/components/newtab/toolbar/navigation-toolbar.tsx",
);
const quickLinks = read("../src/components/newtab/quick-links.tsx");
const backgroundLayer = read(
	"../src/components/newtab/background-layer.tsx",
);
const contextMenu = read(
	"../../../packages/ui/src/components/motion/context-menu.tsx",
);

test("touch reveals the selection checkbox only once selection exists", () => {
	// The old `@media (hover: none)` block forced every checkbox on at all
	// times on touch. It must be gone entirely: the three standing rules —
	// keyboard focus-visible, this card selected, selection mode active —
	// are the whole contract, and selection starts from the long-press menu.
	expect(productCss).not.toContain(
		"@media (hover: none) {\n\t.dial-card .selection-checkbox",
	);
	expect(productCss).toContain(
		'.dial-grid-wrap[data-selection-active="true"] .selection-checkbox',
	);
	expect(productCss).toContain(
		'.dial-card[data-selected="true"] .selection-checkbox',
	);
	expect(productCss).toContain(
		".dial-card:focus-within:has(:focus-visible) .selection-checkbox",
	);
	// And the grid really carries the active flag the rule keys on.
	const dialGrid = read("../src/components/newtab/dial-grid.tsx");
	expect(dialGrid).toContain('data-selection-active={selectedIds.length > 0');
});

test("compact folder pills are individual surfaces in a free scroller", () => {
	// No shared nav container on compact: a plain overflow-x-auto lane whose
	// children are per-folder glass surfaces (the spacious tier keeps its
	// single KtabGlassSurface shell).
	expect(toolbarPill).toContain('data-toolbar-pill-carousel="true"');
	expect(toolbarPill).toContain("overflow-x-auto");
	expect(toolbarPill).toContain("scrollbar-hidden");
	// Keyboard focus must be able to reach off-screen pills: each compact
	// pill scrolls itself into view when focused.
	expect(toolbarPill).toContain("scrollIntoView");
	// The spacious branch is untouched — one shell surface around the tabs.
	expect(toolbarPill).toContain('variant="toolbar"');
	// NavigationToolbar feeds the carousel every folder (no overflow split)
	// and hides Forward on the compact tier only.
	expect(navigationToolbar).toContain(
		"layout.compact ? sorted : sorted.slice(0, visibleCount)",
	);
	expect(navigationToolbar).toContain("layout.compact ? [] : sorted.slice");
	expect(navigationToolbar).toContain("hideForward={layout.compact}");
	expect(navigationToolbar).toContain("canGoForward && !hideForward");
});

test("compact quick links scroll free without a mandatory snap", () => {
	expect(quickLinks).toContain("dragFree: true");
	expect(quickLinks).toContain("skipSnaps: true");
	// The rail still owns only the horizontal axis and trims end-snap space.
	expect(quickLinks).toContain('axis: "x"');
	expect(quickLinks).toContain('containScroll: "trimSnaps"');
	expect(quickLinks).not.toContain("dragFree: false");
	expect(quickLinks).not.toContain("skipSnaps: false");
});

test("the photo credit drops its badge on mobile, plain text only", () => {
	// Badge (GlassSurface) hidden at ≤760px, plain credit shown there; the
	// desktop rendering keeps its shape above that width.
	expect(backgroundLayer).toContain('"max-[760px]:hidden"');
	expect(backgroundLayer).toContain('"hidden max-[760px]:flex"');
	// Legibility without a surface comes from the shared hero text shadow.
	expect(backgroundLayer).toContain("HERO_TEXT_SHADOW");
	expect(backgroundLayer).toContain("Photo by");
});

test("long-press menus fit the viewport and grow 44px touch rows", () => {
	// A menu taller than a landscape phone must scroll inside its panel:
	// both the menu and its submenu cap their height/width to the viewport.
	const caps = contextMenu.match(/max-h-\[calc\(100dvh-16px\)\]/g) ?? [];
	expect(caps.length).toBeGreaterThanOrEqual(2);
	expect(contextMenu).toContain("overflow-y-auto");
	// Positioning still clamps inside the 8px viewport padding on both axes.
	expect(contextMenu).toContain("VIEWPORT_PADDING");
	expect(contextMenu).toContain("window.innerHeight - rect.height");
	expect(contextMenu).toContain("window.innerWidth - rect.width");
	// Touch rows reach the 44px minimum; desktop density is unchanged.
	expect(productCss).toContain(
		'[data-context-menu-portal] [data-context-menu-item="true"]',
	);
	expect(productCss).toContain("min-height: 44px");
});
