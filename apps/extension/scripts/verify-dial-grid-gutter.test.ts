/**
 * The bookmark grid's outer column edge follows the toolbar's side gutter,
 * so cards and toolbar controls share one left/right line at every viewport
 * width in both layouts. Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const dialGrid = readFileSync(
	new URL("../src/components/newtab/dial-grid.tsx", import.meta.url),
	"utf8",
);
const productCss = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
);

const backgroundLayer = readFileSync(
	new URL("../src/components/newtab/background-layer.tsx", import.meta.url),
	"utf8",
);
const navigationToolbar = readFileSync(
	new URL(
		"../src/components/newtab/toolbar/navigation-toolbar.tsx",
		import.meta.url,
	),
	"utf8",
);

test("the whole Home insets by one lateral gutter", () => {
	// One token, one line: the toolbar controls, the grid wrap and the wallpaper
	// credit all rest on it, so no surface can drift a pixel off the others.
	expect(dialGrid).toContain(
		"dial-grid-wrap mx-auto w-full px-[var(--speed-dial-lateral-gutter)]",
	);
	expect(navigationToolbar).toContain("px-[var(--speed-dial-lateral-gutter)]");
	expect(backgroundLayer).toContain("left-[var(--speed-dial-lateral-gutter)]");
	// The credit used to sit on a literal `left-4`, which is exactly the 4px the
	// toolbar line could not explain.
	expect(backgroundLayer).not.toContain("left-4");
});

test("one lateral gutter is declared and the old names alias it", () => {
	expect(productCss).toMatch(/--speed-dial-lateral-gutter:\s*20px/);
	expect(productCss).toMatch(
		/--speed-dial-content-gutter:\s*var\(--speed-dial-lateral-gutter\)/,
	);
	expect(productCss).toMatch(
		/--speed-dial-toolbar-gutter:\s*var\(--speed-dial-lateral-gutter\)/,
	);
	// Responsive widths move the ONE token; no media query may redeclare the
	// aliases or the alignment contract breaks at the breakpoints.
	for (const query of productCss.split("@media").slice(1)) {
		expect(query).not.toContain("--speed-dial-toolbar-gutter:");
		expect(query).not.toContain("--speed-dial-content-gutter:");
	}
});
