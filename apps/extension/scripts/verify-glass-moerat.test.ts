/**
 * Glass engine migration wiring: the vendored glasscn SVG lens is gone,
 * `@moerat/liquid-glass` 0.1.0 (pinned) is the only engine, the newtab page
 * mounts ONE scene, every seam/portal surface registers through the shared
 * hook, and Flat mode never touches the engine.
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
const app = read("../entrypoints/newtab/App.tsx");
const globals = read("../../../packages/ui/src/styles/globals.css");

test("moerat liquid-glass is pinned in packages/ui and the glasscn engine is gone", () => {
	expect(uiPackage.dependencies?.["@moerat/liquid-glass"]).toBe("0.1.0");
	expect(liquidGlass).not.toContain("createDisplacementMap");
	expect(liquidGlass).not.toContain("feGaussianBlur");
	expect(liquidGlass).not.toContain("ResizeObserver");
	// The adapter is the only place the ui primitives touch the engine.
	expect(liquidGlass).toContain("useKtabGlassRegistration");
	expect(registration).toContain("scene.addSurface");
});

test("one scene roots the newtab page and follows theme + intensity live", () => {
	expect(app).toContain("<KtabGlassScene");
	expect(app).toContain("enabled={isLiquid}");
	expect(scene).toContain("createGlassScene");
	expect(scene).toContain("root: document.body");
	// Adaptive flipping would fight the product ink contracts.
	expect(scene).toContain("adaptive: false");
	expect(scene).toContain("scene?.configure");
	// The stable wrapper identity keeps Glass ↔ Flat from remounting.
	expect(scene).toContain("enabled = true");
});

test("clear surfaces carry live intensity via per-surface tint", () => {
	// tintAmount is regular-only in the lib contract: clear (hero/toolbar)
	// surfaces would ignore the slider after load. glassClearTint + the
	// adapter tint prop + handle.update keep them live.
	expect(glassHelpers).toContain("glassClearTint");
	expect(seam).toContain("glassClearTint(glassParams, resolvedDark)");
	expect(registration).toContain("handleRef.current?.update");
	expect(registration).not.toContain("handle.remove();\n\t\t\tdelete element.dataset.ktabGlassLive;\n\t\t};\n\t}, [enabled, scene, element, depsKey]);");
});

test("seam roles map to moerat materials; tiles and cards stay calm CSS", () => {
	// hero/toolbar pay clear refraction via the adapter's refract flag;
	// floating panels (search/menu/tooltip) take the floating look.
	expect(seam).toContain("floating");
	// Repeated tiles keep the viewport-gated CSS recipe, never a surface.
	expect(seam).toContain("ViewportGlassTile");
	expect(glassHelpers).toContain("Deliberately NO moerat registration");
	// Portal surfaces opt in through the marker the liquid helpers stamp.
	expect(glassHelpers).toContain("KTAB_GLASS_SURFACE_CLASS");
	expect(registration).toContain("useKtabMarkedGlassSurface");
});

test("live surfaces drop the CSS backdrop-filter; Flat never registers", () => {
	expect(globals).toContain('[data-ktab-glass-live="true"]');
	// Registration only happens against a live scene handle, which Flat
	// mode never provides (the gate passes enabled={isLiquid}).
	expect(registration).toContain("if (!enabled || !scene || !element");
	// No gesture suspension machinery: bench-mobile-perf showed toggling
	// surfaces mid-gesture (unregister or body:false) triggers more
	// captures, not fewer — the live scene stays registered throughout.
	expect(scene).not.toContain("suspended");
	expect(registration).not.toContain("body: false");
});
