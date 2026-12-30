/**
 * Glass engine contract (round 2): `@moerat/liquid-glass` is the ONLY glass
 * material, one live surface per component, the old Glass intensity setting
 * is gone, and the lib variant mapping is role + theme based.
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
const storage = read("../src/lib/storage.ts");
const constants = read("../src/lib/constants.ts");
const types = read("../src/types.ts");
const settingsSidebar = read(
	"../src/components/newtab/settings/settings-sidebar.tsx",
);
const hoverVeil = read("../src/components/newtab/dial-hover-veil.tsx");

test("moerat liquid-glass is pinned in packages/ui and the glasscn engine is gone", () => {
	expect(uiPackage.dependencies?.["@moerat/liquid-glass"]).toBe("0.1.0");
	expect(liquidGlass).not.toContain("createDisplacementMap");
	expect(liquidGlass).not.toContain("feGaussianBlur");
	expect(liquidGlass).not.toContain("ResizeObserver");
	expect(liquidGlass).toContain("useKtabGlassRegistration");
	expect(registration).toContain("scene.addSurface");
});

test("one scene roots the newtab page and follows the resolved theme live", () => {
	expect(app).toContain("<KtabGlassScene");
	expect(app).toContain("enabled={isLiquid}");
	expect(scene).toContain("createGlassScene");
	expect(scene).toContain("root: document.body");
	// Adaptive flipping would fight the product ink contracts.
	expect(scene).toContain("adaptive: false");
	expect(scene).toContain("scene?.configure");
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

test("role + theme variant mapping: clear pills get the fixed role tint, panels stay regular", () => {
	// seam: hero/toolbar = clear + role tint; floating = search/menu/tooltip.
	expect(seam).toContain("glassClearTint(");
	expect(seam).toContain("FLOATING_ROLES");
	expect(seam).not.toContain("glassLiquidProps");
	// The adapter forwards tint only to clear material (regular is tinted by
	// the scene's tintAmount).
	expect(liquidGlass).toContain("tint: refract ? tint : undefined");
	expect(glassHelpers).toContain("glassClearTint");
	expect(globals).toContain("--ktab-glass-clear-toolbar-tint");
	expect(globals).toContain("--ktab-glass-clear-hero-tint");
	// Corner rounding: depsKey updates update the live surface in place and
	// re-read the element's --shape-* radius (radius: undefined forces it).
	expect(registration).toContain("radius: next.radius");
});

test("every glass surface is a lib surface: folders, hover frame, popovers, settings panel", () => {
	expect(folderTile).toContain("useKtabGlassRegistration(");
	expect(folderTile).toContain("folder-tile-card");
	expect(folderTile).toContain("folder-tile-icon");
	expect(hoverVeil).toContain("useKtabGlassRegistration(");
	expect(morphPopover).toContain("useKtabGlassRegistration(");
	expect(settingsSidebar).toContain("useKtabGlassRegistration(");
	expect(settingsSidebar).toContain('material: "regular", floating: true');
	// The rail is no longer its own glass surface.
	expect(settingsSidebar).not.toContain('<GlassSurface\n\t\t\t\t\t\t\t\tvariant="sidebar"');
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
	// Storage keeps no normalizer/read of the removed key — only the comment
	// documenting that a legacy persisted value is ignored harmlessly.
	expect(storage).not.toContain("normalizeGlassIntensity");
	expect(storage).not.toContain("raw.glassIntensity");
	expect(storage).not.toContain("defaults.glassIntensity");
	// Fallback recipe optics are fixed constants now.
	expect(globals).not.toContain("glassCssVariables");
});

test("active tab pill has a single owner: the sliding indicator, not the trigger too", () => {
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
