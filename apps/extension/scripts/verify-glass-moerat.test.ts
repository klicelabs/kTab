/**
 * Glass engine contract (round 3): `@moerat/liquid-glass` is the ONLY glass
 * material, every liquid role renders the ONE regular material (no tint
 * washes), one live surface per component, the old Glass intensity setting
 * is gone, the Border beam is an optional Appearance toggle (default off),
 * and the lib's own components drive the toolbar, top-folders navbar and
 * settings switches where behaviour contracts allow.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);

const uiPackage = JSON.parse(read("../../../packages/ui/package.json")) as {
	dependencies?: Record<string, string>;
};
const liquidGlass = read(
	"../../../packages/ui/src/components/liquid-glass.tsx",
);
const registration = read(
	"../../../packages/ui/src/product/glass-registration.ts",
);
const scene = read("../../../packages/ui/src/product/glass-scene.tsx");
const seam = read("../../../packages/ui/src/product/glass-surface.tsx");
const glassHelpers = read("../../../packages/ui/src/product/glass.ts");
const folderTile = read("../../../packages/ui/src/product/folder-tile.tsx");
const morphPopover = read(
	"../../../packages/ui/src/components/motion/popover-morph.tsx",
);
const toolbarTokens = read("../../../packages/ui/src/product/toolbar-tokens.ts");
const toolbarPill = read("../../../packages/ui/src/product/toolbar-pill.tsx");
const liquidComponents = read(
	"../../../packages/ui/src/product/liquid-components.ts",
);
const productCss = read("../../../packages/ui/src/styles/product.css");
const app = read("../entrypoints/newtab/App.tsx");
const globals = read("../../../packages/ui/src/styles/globals.css");
const appearanceProvider = read(
	"../src/components/newtab/appearance-provider.tsx",
);
const appearancePane = read(
	"../src/components/newtab/settings/panes/appearance-pane.tsx",
);
const settingsSearch = read(
	"../src/components/newtab/settings/settings-search.ts",
);
const settingsSwitch = read(
	"../src/components/newtab/settings/shared/settings-switch.tsx",
);
const settingsTokens = read(
	"../src/components/newtab/settings/shared/settings-tokens.ts",
);
const storage = read("../src/lib/storage.ts");
const constants = read("../src/lib/constants.ts");
const types = read("../src/types.ts");
const settingsSidebar = read(
	"../src/components/newtab/settings/settings-sidebar.tsx",
);
const hoverVeil = read("../src/components/newtab/dial-hover-veil.tsx");
const toolbarActions = read(
	"../src/components/newtab/toolbar/toolbar-actions.tsx",
);
const navigationToolbar = read(
	"../src/components/newtab/toolbar/navigation-toolbar.tsx",
);
const unifiedSearch = read(
	"../src/components/newtab/search/unified-search.tsx",
);

test("moerat liquid-glass is pinned in packages/ui and the glasscn engine is gone", () => {
	expect(uiPackage.dependencies?.["@moerat/liquid-glass"]).toBe("0.1.0");
	expect(liquidGlass).not.toContain("createDisplacementMap");
	expect(liquidGlass).not.toContain("feGaussianBlur");
	expect(liquidGlass).not.toContain("ResizeObserver");
	expect(liquidGlass).toContain("useKtabGlassRegistration");
	expect(registration).toContain("scene.addSurface");
});

test("one lib GlassScene provider roots the page in Glass; Flat mounts NO scene", () => {
	expect(app).toContain("<KtabGlassScene");
	expect(app).toContain("enabled={isLiquid}");
	// Round 3: the lib's own React scene provides context to both the lib
	// components (GlassToolbar/GlassSegmented/GlassSwitch) and kTab surfaces,
	// bridged into KtabGlassSceneContext and window.__ktabGlassScene.
	expect(scene).toContain("GlassScene as LibGlassScene");
	expect(scene).toContain("useGlassScene");
	expect(scene).toContain("preloadGlassEngine");
	expect(scene).toContain("captureRoot=");
	expect(scene).toContain("adaptive={false}");
	expect(scene).not.toContain("createGlassScene");
	// Flat keeps the provider mounted (no subtree remount on Material toggle)
	// but roots its scene at a detached inert element and exposes no scene to
	// kTab surfaces: zero registrations, zero canvases.
	expect(scene).toContain("inertRoot");
	expect(scene).toContain("document.createElement(\"div\")");
	expect(scene).toContain("enabled && scene && !scene.error ? scene : null");
	expect(scene).toContain("data-ktab-glass-scene={enabled ? \"true\" : \"flat\"}");
	// Appearance still configures the resolved theme through the provider prop.
	expect(scene).toContain("appearance={resolvedDark ? \"dark\" : \"light\"}");
	// No intensity plumbing: the lib default tintAmount carries regular glass.
	expect(scene).not.toContain("glassIntensity");
	expect(scene).not.toContain("tintAmountForIntensity");
});

test("single-surface contract: a live root paints no CSS glass of its own", () => {
	// The one rule that switches every legacy glass layer off while the lib
	// owns the surface (fill, sheen gradients, hairline border, bevel shadows,
	// backdrop blur). Unregistering restores the CSS fallback.
	const block = globals.slice(
		globals.indexOf('[data-ktab-glass-live="true"]'),
		globals.indexOf('[data-ktab-glass-live="true"]') + 520,
	);
	expect(block).toContain("background: transparent !important");
	expect(block).toContain("background-image: none !important");
	expect(block).toContain("border-color: transparent !important");
	expect(block).toContain("box-shadow: none !important");
	expect(block).toContain("backdrop-filter: none !important");
	// The seam no longer stacks a legacy lens veil on the lib surface.
	expect(seam).not.toContain("lensVeil");
	expect(glassHelpers).not.toContain("export function glassLensVeil");
});

test("round 3 unification: EVERY liquid role uses the ONE regular material, no tint washes", () => {
	// seam: no role tint; floating roles keep the lib's floating panel look.
	expect(seam).not.toContain("glassClearTint(");
	expect(seam).toContain("FLOATING_ROLES");
	expect(seam).not.toContain("glassLiquidProps");
	expect(seam).toContain("material");
	// Adapter: one material constant ("regular"), tint prop ignored/deprecated.
	expect(liquidGlass).toContain('const material = "regular"');
	expect(liquidGlass).toContain("tint: _tint");
	expect(liquidGlass).toContain("{ material, floating }");
	expect(liquidGlass).not.toContain("tint: refract ? tint : undefined");
	expect(liquidGlass).toContain("data-glass-material={live ? material : undefined}");
	// Lib toolbar/segmented surfaces are plain regular too (no tint prop).
	expect(toolbarActions).not.toContain("ktab-glass-clear-toolbar-tint");
	expect(navigationToolbar).not.toContain("ktab-glass-clear-toolbar-tint");
	expect(toolbarPill).not.toContain("ktab-glass-clear-toolbar-tint");
});

test("round 3 corner rounding: registered surfaces re-read --shape-* live on data-ktab-corner change", () => {
	// One document-level MutationObserver subscribes every live surface; on a
	// Corner rounding change each handle gets radius: undefined, which drops
	// the lib's cached radii and re-reads computed border-radius.
	expect(registration).toContain("subscribeRadiusRefresh");
	expect(registration).toContain("MutationObserver");
	expect(registration).toContain('attributeFilter: ["data-ktab-corner"]');
	expect(registration).toContain("radius: next.radius");
	expect(registration).toContain("subscribeRadiusRefresh(() =>");
	// Corner tokens remain the single geometry source.
	expect(glassHelpers).toContain("--shape-");
});

test("round 3 lib components adopted: GlassToolbar, GlassSegmented, GlassSwitch", () => {
	// Product re-export: apps never import the lib package directly.
	for (const name of [
		"GlassToolbar",
		"GlassToolbarButton",
		"GlassToolbarSeparator",
		"GlassSegmented",
		"GlassSegmentedItem",
		"GlassSwitch",
	]) {
		expect(liquidComponents).toContain(name);
	}
	// Toolbar clusters (history + actions) render GlassToolbar in Glass mode.
	expect(navigationToolbar).toContain("GlassToolbarButton");
	expect(navigationToolbar).toContain("GlassToolbarSeparator");
	expect(navigationToolbar).toContain("<GlassToolbar");
	expect(toolbarActions).toContain("<GlassToolbar");
	// Top-folders navbar renders GlassSegmented (spacious; compact single-pill
	// segments keep the per-pill carousel surface) with our drag/menu contracts.
	expect(toolbarPill).toContain("GlassSegmentedItem");
	expect(toolbarPill).toContain("<GlassSegmented");
	expect(toolbarPill).toContain("data-tab-id");
	// The Folders tablist owns ONLY GlassSegmentedItem role=tab children
	// (axe aria-required-children / nested-interactive): add/overflow actions
	// and the inline-rename pill are sibling surfaces outside GlassSegmented.
	expect(toolbarPill).toContain('aria-label="Folders"');
	expect(toolbarPill).toContain("renderEditingPill");
	expect(toolbarPill).toContain("tabFolders.map(renderPill)");
	const foldersStart = toolbarPill.indexOf('aria-label="Folders"');
	const foldersEnd = toolbarPill.indexOf("</GlassSegmented>", foldersStart);
	expect(foldersStart).toBeGreaterThan(-1);
	const foldersTablist = toolbarPill.slice(foldersStart, foldersEnd);
	expect(foldersTablist).toContain("tabFolders.map(renderPill)");
	expect(foldersTablist).not.toContain("addButton");
	expect(foldersTablist).not.toContain("overflowButton");
	expect(foldersTablist).not.toContain("renderEditingPill");
	// Settings toggles render the lib GlassSwitch in Glass; Base UI in Flat.
	expect(settingsSwitch).toContain("GlassSwitch");
	expect(settingsSwitch).toContain("BaseSwitch");
	expect(settingsSwitch).toContain("if (isLiquid)");
	// Search keeps our KtabSearchField: the lib field hardcodes capsule radius
	// and its own input (no combobox ARIA/badges/keyboard-nav hooks).
	expect(unifiedSearch).not.toContain("GlassSearchField");
	expect(unifiedSearch).not.toContain("GlassComposer");
});

test("round 3 hover highlight is a quiet wash, NOT a lib glass surface", () => {
	expect(hoverVeil).not.toContain("useKtabGlassRegistration");
	expect(hoverVeil).not.toContain("setRevealed");
	const veil = productCss.slice(
		productCss.indexOf(".dial-hover-veil {"),
		productCss.indexOf(".dial-hover-veil {") + 520,
	);
	expect(veil).not.toContain("backdrop-filter");
	expect(veil).not.toContain("box-shadow");
	expect(veil).not.toContain("border:");
});

test("round 3 settings: glass ONLY on the sidebar rail; content column is calm and opaque", () => {
	// The rail is the one lib regular surface; the window aside is not glass.
	expect(settingsSidebar).toContain("railElement");
	expect(settingsSidebar).toContain("useKtabGlassRegistration(");
	expect(settingsSidebar).toContain("{ material: \"regular\" }");
	expect(settingsSidebar).not.toContain("floating: true");
	expect(settingsSidebar).toContain("rounded-l-[var(--shape-panel,28px)]");
	expect(settingsSidebar).not.toContain("bg-black/[0.035]");
	// Content column: opaque paper in both Glass and Flat.
	expect(settingsTokens).toContain("bg-white");
	expect(settingsTokens).toContain("dark:bg-[#1e1e1e]");
	expect(settingsSidebar).toContain("SETTINGS_CONTENT_COLUMN");
});

test("every remaining glass surface is a lib surface: folders, popovers, settings rail", () => {
	expect(folderTile).toContain("useKtabGlassRegistration(");
	expect(folderTile).toContain("folder-tile-card");
	expect(folderTile).toContain("folder-tile-icon");
	expect(morphPopover).toContain("useKtabGlassRegistration(");
	expect(settingsSidebar).toContain("useKtabGlassRegistration(");
});

test("round 3 optional Border beam: default off, Appearance toggle, wrapper guarded", () => {
	expect(types).toContain("borderBeam: boolean");
	expect(constants).toContain("borderBeam: false");
	expect(storage).toContain("borderBeam");
	expect(appearancePane).toContain('label="Border beam"');
	expect(appearancePane).toContain("searchBorderBeam");
	expect(settingsSearch).toContain("Border beam");
	expect(unifiedSearch).toContain("search.borderBeam");
	expect(unifiedSearch).toContain("borderBeamEnabled");
	// Round 4: the beamless branch still renders the `.ktab-search-beam`
	// morph wrapper (width transition + @starting-style seed), so the search
	// open animation never depends on the optional beam being on.
	expect(unifiedSearch).toContain("borderBeamEnabled ? (");
	expect(unifiedSearch).toMatch(
		/<div\s+className=\{cn\(\s*"ktab-search-beam",\s*ktabShape\("searchCollapsed"\),?\s*\)\}\s*>\s*\{node\}\s*<\/div>/,
	);
});

test("Glass intensity setting is removed; stale persisted values are ignored", () => {
	for (const source of [
		types,
		constants,
		appearanceProvider,
		appearancePane,
		settingsSearch,
		glassHelpers,
	]) {
		expect(source).not.toContain("glassIntensity");
	}
	expect(appearancePane).not.toContain("Glass intensity");
	expect(settingsSearch).not.toContain("Glass intensity");
	// Storage keeps no normalizer/read of the removed key - only the comment
	// documenting that a legacy persisted value is ignored harmlessly.
	expect(storage).not.toContain("normalizeGlassIntensity");
	expect(storage).not.toContain("raw.glassIntensity");
	expect(storage).not.toContain("defaults.glassIntensity");
	// Fallback recipe optics are fixed constants now.
	expect(globals).not.toContain("glassCssVariables");
});

test("active tab pill has a single owner: the lib segmented lens, not the trigger too", () => {
	const active = toolbarTokens.slice(
		toolbarTokens.indexOf("export function toolbarControlLiquid"),
		toolbarTokens.indexOf("export function toolbarControlClassic"),
	);
	const activeBranch = (
		active.match(/if \(active\) \{([\s\S]*?)\n\t\}/)?.[1] ?? ""
	).replace(/\/\/.*$/gm, "");
	expect(activeBranch).toContain("text-[var(--ktab-glass-foreground-primary)]");
	expect(activeBranch).not.toContain("bg-foreground/10");
});
