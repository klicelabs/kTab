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

test("the grid wrap insets by the toolbar gutter", () => {
	expect(dialGrid).toContain(
		'dial-grid-wrap mx-auto w-full px-[var(--speed-dial-toolbar-gutter)]',
	);
	// The content gutter belongs to the hero/heading rhythm, not the grid.
	expect(dialGrid.match(/dial-grid-wrap[^\n]*content-gutter/)).toBeNull();
});

test("both gutters stay declared tokens with responsive grid support", () => {
	expect(productCss).toMatch(/--speed-dial-toolbar-gutter:\s*20px/);
	expect(productCss).toMatch(/--speed-dial-content-gutter:\s*24px/);
	// The toolbar gutter is fixed at every width; no media query may move it,
	// or the alignment this contract guarantees would break.
	const queries = productCss.split("@media").slice(1);
	for (const query of queries) {
		expect(query).not.toContain("--speed-dial-toolbar-gutter:");
	}
});
