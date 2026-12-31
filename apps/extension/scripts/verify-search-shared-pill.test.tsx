/**
 * Search results selection: ONE shared-layout pill slides between rows
 * (the same primitive the context menus use) instead of each row painting
 * its own aria-selected background.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { SharedLayoutBg } = await import(
	"@ktab/ui/components/motion/shared-layout-bg"
);

const productCss = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const searchSource = readFileSync(
	new URL("../src/components/newtab/search/unified-search.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

function render(activeKey: string | null) {
	return parseHTML(
		renderToStaticMarkup(
			h(
				SharedLayoutBg,
				{
					activeKey,
					inset: 8,
					pillClassName: "ktab-search-option-pill",
				},
				h("div", { key: "row-1" }, h("button", null, "One")),
				h("div", { key: "row-2" }, h("button", null, "Two")),
				h("div", { key: "row-3" }, h("button", null, "Three")),
			),
		),
	).document;
}

test("the active row hosts exactly one shared pill", () => {
	const document = render("row-2");
	const pills = document.querySelectorAll(".ktab-search-option-pill");
	expect(pills).toHaveLength(1);
	const pill = pills[0];
	const host = pill?.closest("div.relative");
	expect(host?.textContent).toContain("Two");
});

test("no active row means no pill at all", () => {
	const document = render(null);
	expect(document.querySelectorAll(".ktab-search-option-pill")).toHaveLength(0);
});

test("the painted per-row selection background is gone from the CSS", () => {
	// Round 4: the selected row only switches ink to the contrast-safe
	// selection foreground (paired with --ktab-nav-selection so white text
	// keeps 4.5:1 for every accent); the background stays exclusively on the
	// one shared pill, now the solid selection blue instead of a faint wash.
	const rowStart = productCss.indexOf('.ktab-search-option[aria-selected="true"] {');
	expect(rowStart).toBeGreaterThan(-1);
	const rowRule = productCss.slice(rowStart, productCss.indexOf("}", rowStart));
	expect(rowRule).toContain("color: var(--ktab-nav-selection-foreground)");
	expect(rowRule).not.toContain("background");
	const pillStart = productCss.indexOf(".ktab-search-option-pill {");
	expect(pillStart).toBeGreaterThan(-1);
	const pillRule = productCss.slice(pillStart, productCss.indexOf("}", pillStart));
	expect(pillRule).toContain("background: var(--ktab-nav-selection)");
	expect(productCss).not.toContain(
		"background: color-mix(in srgb, currentColor 11%, transparent);",
	);
});

test("the search list drives the pill from the single selection state", () => {
	expect(searchSource).toContain("SharedLayoutBg");
	expect(searchSource).toContain("activeKey={activeItem?.id ?? null}");
	expect(searchSource).toContain('pillClassName={cn(');
	// Keyboard selection, scroll-into-view and combobox semantics survive:
	// rows stay options with stable ids and data-search-index anchors.
	expect(searchSource).toContain('role="option"');
	expect(searchSource).toContain("aria-selected={selected}");
	expect(searchSource).toContain("data-search-index={index}");
	expect(searchSource).toContain("[data-search-index=\"${activeIndex}\"]");
	// The flat listbox renders straight from the merged result items.
	expect(searchSource).toContain("items.map((item, index) => {");
});
