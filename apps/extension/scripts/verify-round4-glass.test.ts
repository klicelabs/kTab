/**
 * Glass round 4 contract (João's manual retest of PR #27 after round 3):
 * lib-standard segmented + switches, clearly visible lib-surface accent
 * selection across hover affordances, lib-style outer-edge rounding for menu
 * rows + the inset search-folders field, the unconditional search-open morph
 * wrapper, reduced search-results radius, folders/cards/icons on one shape
 * scale, a single settings surface with matched outer radii, and the
 * tab-switcher highlight canvas receiving the lib's canvas CSS inside its
 * closed shadow root.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);

const glass = read("../../../packages/ui/src/product/glass.ts");
const toolbarPill = read("../../../packages/ui/src/product/toolbar-pill.tsx");
const productCss = read("../../../packages/ui/src/styles/product.css");
const contextMenu = read(
	"../../../packages/ui/src/components/motion/context-menu.tsx",
);
const select = read("../../../packages/ui/src/components/select.tsx");
const cardTile = read("../../../packages/ui/src/product/card-tile.tsx");
const folderTile = read("../../../packages/ui/src/product/folder-tile.tsx");
const unifiedSearch = read(
	"../src/components/newtab/search/unified-search.tsx",
);
const settingsSwitch = read(
	"../src/components/newtab/settings/shared/settings-switch.tsx",
);
const settingsTokens = read(
	"../src/components/newtab/settings/shared/settings-tokens.ts",
);
const settingsSidebar = read(
	"../src/components/newtab/settings/settings-sidebar.tsx",
);
const tabSwitcher = read("../src/lib/tab-switcher.ts");

function cssBlock(source: string, marker: string) {
	const start = source.indexOf(marker);
	if (start < 0) return "";
	return source.slice(start, source.indexOf("}", start));
}

function rootVars(source: string, selector: string, mustContain = "") {
	let from = 0;
	while (true) {
		const start = source.indexOf(selector, from);
		if (start < 0) return "";
		const open = source.indexOf("{", start);
		const block = source.slice(open, source.indexOf("}", open));
		if (!mustContain || block.includes(mustContain)) return block;
		from = start + selector.length;
	}
}

test("round 4 segmented keeps the lib default selection colour (blue active text)", () => {
	// Only toolbar geometry is overridden; the lib's own selected label ink and
	// lens tint (its default blue) are left untouched.
	for (const name of ["LIQUID_SPACIOUS_VARS", "LIQUID_COMPACT_VARS"]) {
		const start = toolbarPill.indexOf(`const ${name} = {`);
		expect(start).toBeGreaterThan(-1);
		const block = toolbarPill.slice(
			start,
			toolbarPill.indexOf("} as CSSProperties", start),
		);
		expect(block).toContain("--lg-segment-height");
		expect(block).not.toContain("selected-color");
		expect(block).not.toContain("--lg-selection");
	}
	expect(toolbarPill).toContain("<GlassSegmented");
	expect(toolbarPill).toContain("labelsInGlass={false}");
});

test("round 4 switches use the lib standard GlassSwitch with resolved theme", () => {
	expect(settingsSwitch).toContain("<GlassSwitch");
	expect(settingsSwitch).toContain(
		'appearance={resolvedDark ? "dark" : "light"}',
	);
	// The lib owns geometry (54x24), the green on-track and glass thumb; we
	// must not override its style or classes.
	expect(settingsSwitch).not.toContain("--lg-switch");
	expect(settingsSwitch).not.toContain("style=");
	expect(settingsSwitch).not.toContain("bg-[#34c759]");
	// Flat keeps the pure CSS Base UI switch (no lib surface).
	expect(settingsSwitch).toContain("<BaseSwitch");
	expect(settingsSwitch).toContain("if (isLiquid)");
});

test("round 4 hover/selection uses the solid lib-surface selection fill locally", () => {
	const veil = cssBlock(productCss, ".dial-hover-veil {");
	expect(veil).toContain("background: var(--ktab-nav-selection);");
	expect(veil).not.toContain("color-mix");
	expect(cssBlock(productCss, ".dial-hover-veil.on {")).toContain(
		"opacity: 1;",
	);

	const pill = cssBlock(productCss, ".ktab-search-option-pill {");
	expect(pill).toContain("background: var(--ktab-nav-selection);");
	const selected = cssBlock(
		productCss,
		'.ktab-search-option[aria-selected="true"] {',
	);
	expect(selected).toContain("color: var(--ktab-nav-selection-foreground);");
	expect(selected).not.toContain("background");
	const scope = cssBlock(
		productCss,
		'.ktab-search-scope[aria-pressed="true"] {',
	);
	expect(scope).toContain("background: var(--ktab-nav-selection);");
	expect(scope).toContain("color: var(--ktab-nav-selection-foreground);");

	// Solid selection fills pair with white ink, so they use the decoupled
	// contrast-safe selection blue (the axe a11y contract: white on the user
	// accent fails 4.5:1 for some accents).
	expect(glass).toContain(
		"hover:bg-[var(--ktab-nav-selection)] hover:text-[var(--ktab-nav-selection-foreground)]",
	);
	expect(glass).toContain(
		"focus:bg-[var(--ktab-nav-selection)] focus:text-[var(--ktab-nav-selection-foreground)]",
	);
	expect(
		contextMenu.match(/ktab-menu-active-pill/g)?.length,
	).toBeGreaterThanOrEqual(2);
	expect(select).toContain(
		"data-highlighted:bg-[var(--ktab-nav-selection)] data-highlighted:text-[var(--ktab-nav-selection-foreground)]",
	);
	// Settings nav / rows / mobile / search-hits / weather results.
	expect(settingsTokens).toContain(
		"hover:bg-[color-mix(in_srgb,var(--ktab-nav-selection)_86%,transparent)]",
	);
	expect(settingsTokens).toContain(
		"hover:text-[var(--ktab-nav-selection-foreground)]",
	);
	expect(settingsTokens).toContain(
		"hover:bg-[color-mix(in_srgb,var(--ktab-accent)_14%,transparent)]",
	);
	expect(settingsTokens).toContain("rounded-[var(--shape-menu-control,10px)]");
	expect(settingsSidebar).toContain("hover:bg-[var(--ktab-nav-selection)]");
	expect(settingsSidebar).toContain(
		"hover:text-[var(--ktab-nav-selection-foreground)]",
	);
	const mobileList = read(
		"../src/components/newtab/settings/settings-mobile-list.tsx",
	);
	expect(mobileList).toContain("hover:bg-[var(--ktab-nav-selection)]");
	expect(mobileList).toContain(
		"hover:text-[var(--ktab-nav-selection-foreground)]",
	);
	const weather = read(
		"../src/components/newtab/settings/panes/weather-settings.tsx",
	);
	expect(weather).toContain("hover:bg-[var(--ktab-nav-selection)]");
	expect(toolbarPill).toContain("ktab-menu-row-active");
	expect(cssBlock(productCss, ".ktab-menu-row-active {")).toContain(
		"background: var(--ktab-nav-selection);",
	);
});

test("round 4 menu rows follow the container edge curve (lib --_lg-edge formula)", () => {
	// The edge derives from the container radius minus the menu inset (our
	// section - control inset resolves the edge to the control tier), never a
	// fixed per-tier number.
	expect(productCss).toContain("--ktab-menu-edge: max(");
	expect(productCss).toContain(
		"calc(var(--shape-section, 22px) - var(--ktab-menu-pad))",
	);
	expect(productCss).toContain(
		'.ktab-menu > button[role^="menuitem"]:first-of-type',
	);
	expect(productCss).toContain(
		'.ktab-menu > button[role^="menuitem"]:last-of-type',
	);
	expect(productCss).toContain(".ktab-menu .ktab-menu-edge-top");
	expect(productCss).toContain(".ktab-menu .ktab-menu-edge-bottom");
	expect(productCss).toContain(
		'.ktab-menu > button[role^="menuitem"]:last-of-type > .ktab-menu-active-pill',
	);
	// Settings Select popup: popup + group padding = 8px inset.
	expect(productCss).toContain("--ktab-select-inset: 8px;");
	expect(productCss).toContain("--ktab-select-edge: max(");
	expect(productCss).toContain('[data-slot="select-group"]');
	// The helpers opt every menu surface in; the overflow list marks its last
	// row (the rows are nested in scroll wrappers, not direct children).
	expect(glass).toContain('"ktab-menu min-w-44"');
	expect(toolbarPill).toContain("ktab-menu-edge-bottom");
	expect(contextMenu).toContain("ktab-menu-active-pill");
});

test("round 4 overflow inset search-folders input uses the concentric control radius", () => {
	expect(glass).toMatch(
		/export function glassField[\s\S]*?glassShape\("control"\)/,
	);
	expect(glass).not.toMatch(
		/export function glassField[\s\S]*?glassShape\("menuControl"\)/,
	);
	// field ⊂ menu: section - (section - control) = control, so the field's rim
	// stays concentric with the menu's outer radius at every Corner tier.
	expect(glass).toContain(
		"p-[calc(var(--shape-section,22px)-var(--shape-control,16px))]",
	);
});

test("round 4 search-open morph wrapper is unconditional (beam optional, morph always)", () => {
	expect(unifiedSearch).toContain("borderBeamEnabled ? (");
	expect(unifiedSearch).not.toContain("!borderBeamEnabled ? (");
	expect(unifiedSearch).toMatch(
		/<div\s+className=\{cn\(\s*"ktab-search-beam",\s*ktabShape\("searchCollapsed"\),?\s*\)\}\s*>\s*\{node\}\s*<\/div>/,
	);
	// The morph itself is still the pre-glass width transition + starting seed.
	const beamRule = cssBlock(productCss, "\n.ktab-search-beam {");
	expect(beamRule).toContain(
		"transition: width var(--search-motion-duration) var(--ease-out);",
	);
	expect(productCss).toMatch(
		/@starting-style\s*{\s*\.ktab-search-beam\s*{\s*width: var\(--search-seed-width, 100%\);/,
	);
	expect(productCss).toMatch(
		/\.ktab-search-overlay\[data-search-state="closing"\] \.ktab-search-beam\s*{\s*width: var\(--search-seed-width, 100%\);/,
	);
});

test("round 4 search-results radius is reduced and still tracks Corner rounding", () => {
	const root = rootVars(productCss, ":root {", "--shape-panel");
	const discreet = rootVars(productCss, ':root[data-ktab-corner="discreet"] {');
	const rounded = rootVars(productCss, ':root[data-ktab-corner="rounded"] {');
	const token = (block: string, name: string) => {
		const match = block.match(new RegExp(`${name}:\\s*(\\d+)px`));
		expect(match).toBeTruthy();
		return Number(match?.[1]);
	};
	const pairs = [
		[
			token(root, "--shape-search-collapsed"),
			token(root, "--shape-search-results"),
		],
		[
			token(discreet, "--shape-search-collapsed"),
			token(discreet, "--shape-search-results"),
		],
		[
			token(rounded, "--shape-search-collapsed"),
			token(rounded, "--shape-search-results"),
		],
	];
	// Soft 22/16, Discreet 12/8, Rounded 28/24 - results sit below the field in
	// every tier (the pre-round-4 Soft 22 / Rounded 46 read too pill-like).
	expect(pairs).toEqual([
		[22, 16],
		[12, 8],
		[28, 24],
	]);
	for (const [field, results] of pairs) expect(results).toBeLessThan(field);
	expect(root).toContain("--shape-search-results-fallback: 10px;");
	expect(discreet).toContain("--shape-search-results-fallback: 5px;");
	expect(rounded).toContain("--shape-search-results-fallback: 15px;");
	// The results panel consumes the role (no local override).
	expect(unifiedSearch).toContain('shape="searchResults"');
});

test("round 4 folders, cards and icons share the shape scale", () => {
	// Folder tiles and bookmark cards use the exact same default shape role.
	expect(cardTile).toContain('shapeRole = "card"');
	expect(folderTile).toContain('shapeRole = "card"');
	expect(cardTile).toContain('variant === "card" && ktabShape(shapeRole)');
	expect(folderTile).toContain('variant === "card" && ktabShape(shapeRole)');
	// Icons follow the tier too, as a fraction of their own size.
	expect(productCss).toContain(
		"border-radius: calc(var(--icon-radius-ratio) * 100%);",
	);
	expect(rootVars(productCss, ":root {", "--shape-panel")).toContain(
		"--shape-card: 18px;",
	);
	expect(
		rootVars(productCss, ':root[data-ktab-corner="discreet"] {'),
	).toContain("--shape-card: 10px;");
	expect(rootVars(productCss, ':root[data-ktab-corner="rounded"] {')).toContain(
		"--shape-card: 24px;",
	);
});

test("round 4 settings is one surface with matched rail/content outer radii", () => {
	// Rail (left corners) and content (right corners) read the same panel token.
	expect(settingsSidebar).toContain(
		'"overflow-hidden rounded-l-[var(--shape-panel,28px)] rounded-r-none"',
	);
	expect(settingsTokens).toContain(
		"overflow-hidden rounded-r-[var(--shape-panel,28px)] rounded-l-none",
	);
	// The window aside no longer clips or paints a hairline ring around them.
	const aside = cssBlock(
		productCss,
		'[data-settings-sidebar-slot] > [data-slot="sidebar"] {',
	);
	expect(aside).toContain("overflow: visible;");
	expect(aside).not.toContain("0.5px");
	const darkAside = cssBlock(
		productCss,
		'.dark [data-settings-sidebar-slot] > [data-slot="sidebar"] {',
	);
	expect(darkAside).not.toContain("0.5px");
	// Compact bottom sheet still clips.
	const compact = cssBlock(
		productCss,
		'[data-settings-sidebar-slot]:has([data-settings-shell="compact"])\n\t> [data-slot="sidebar"] {',
	);
	expect(compact).toContain("overflow: hidden;");
});

test("round 4 tab-switcher shadow stylesheet carries the lib canvas rules", () => {
	// Document-level lib CSS cannot cross the closed shadow boundary; without
	// these rules the highlight canvas stays inline/static and the glass body
	// paints displaced from the selected card.
	const rules = [
		"[data-lg-canvas]{position:absolute;display:block;z-index:-1;pointer-events:none;margin:0;padding:0;border:0;max-width:none;max-height:none;background:none}",
		"[data-lg-surface]{isolation:isolate}",
		"[data-lg-fallback]>[data-lg-canvas]{display:none}",
	];
	for (const rule of rules) expect(tabSwitcher).toContain(rule);
	// ...and the highlight is still the live lib surface.
	expect(tabSwitcher).toContain("__ktabGlassScene");
	expect(tabSwitcher).toContain("glassScene.addSurface(highlight");
});
