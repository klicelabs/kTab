/**
 * Editable fields keep the text cursor while everything else stays on the
 * arrow. The global rule and its documented exception live together in
 * packages/ui/src/styles/product.css; pointer must never appear.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const productCss = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const globalsCss = readFileSync(
	new URL("../../../packages/ui/src/styles/globals.css", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");
const glass = readFileSync(
	new URL("../../../packages/ui/src/product/glass.ts", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

function ruleBlock(source: string, selector: string): string {
	const start = source.indexOf(selector);
	expect(start).toBeGreaterThan(-1);
	const open = source.indexOf("{", start);
	const close = source.indexOf("}", open);
	return source.slice(start, close + 1);
}

test("the arrow rule stays global and pointer never appears", () => {
	expect(ruleBlock(productCss, "* {")).toContain("cursor: default;");
	for (const source of [productCss, globalsCss]) {
		expect(source).not.toContain("cursor: pointer");
	}
});

test("editable fields keep the text cursor, declared once", () => {
	const block = ruleBlock(productCss, "input,");
	expect(block).toContain("cursor: text;");
	for (const selector of ["textarea,", "[contenteditable],"]) {
		expect(productCss.slice(productCss.indexOf("input,"))).toContain(selector);
	}
	// The exception sits next to the global rule it amends, not scattered.
	const globalAt = productCss.indexOf("cursor: default;");
	const exceptionAt = productCss.indexOf("cursor: text;");
	expect(exceptionAt).toBeGreaterThan(globalAt);
	expect(exceptionAt - globalAt).toBeLessThan(600);
});

test("glass field variants add no cursor class that would override it", () => {
	for (const fn of ["glassField(", "glassFieldPill("]) {
		const start = glass.indexOf(`export function ${fn}`);
		expect(start).toBeGreaterThan(-1);
		const end = glass.indexOf("export function", start + 1);
		const body = glass.slice(start, end === -1 ? undefined : end);
		expect(body).not.toMatch(/cursor-/);
	}
});
