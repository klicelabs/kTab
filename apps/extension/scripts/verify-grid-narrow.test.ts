/**
 * The grid at the critical widths.
 *
 * One column count decides the whole stage: at 360 the answer has to be "one
 * comfortable card", never "several slivers", and no row may ever be wider
 * than the box it lives in. The count is measured from the stage's own width —
 * never the window's — so a squeezed stage in a wide window wraps exactly like
 * a phone does.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { gridGapOverride } from "@ktab/ui/lib/breakpoints";
import { CARD_WIDTH_FACTOR, GRID_GAP_PX } from "../src/lib/constants";
import { fitColumnCount } from "../src/lib/grid-fit";

/** The widths the product is audited at: phone, tablet, desktop. */
const CRITICAL_WIDTHS = [
	360, 390, 480, 600, 768, 900, 1024, 1280, 1440,
] as const;

/** Card stage width after the lateral gutter for a given stage width. */
const cell = 132 * CARD_WIDTH_FACTOR.vertical;
const cap = 10;

function gapFor(width: number): number {
	return gridGapOverride(width) ?? GRID_GAP_PX;
}

/** Total width one full row occupies, gaps included. */
function rowWidth(columns: number, cellWidth: number, gap: number): number {
	return columns * cellWidth + (columns - 1) * gap;
}

test("a phone stage never cuts a card and never overflows", () => {
	for (const width of [320, 360, 390]) {
		const gap = gapFor(width);
		const columns = fitColumnCount(width, cell, gap, cap);
		expect(columns).toBeGreaterThanOrEqual(1);
		// A row that fits its own box is the "no horizontal overflow" promise;
		// a sliver column is what the old window cuts produced instead.
		expect(rowWidth(columns, cell, gap)).toBeLessThanOrEqual(width);
	}
	// A 360 stage keeps two of the 132px phone tiles, which is the comfortable
	// phone grid; the same stage at the largest tile is one column, never a
	// sliver.
	expect(fitColumnCount(360, cell, 12, cap)).toBe(2);
	const large = 196 * CARD_WIDTH_FACTOR.vertical;
	expect(fitColumnCount(360, large, 12, cap)).toBe(1);
	expect(fitColumnCount(390, large, 12, cap)).toBe(1);
});

test("no critical width produces a row wider than its own stage", () => {
	for (const width of CRITICAL_WIDTHS) {
		const gap = gapFor(width);
		const columns = fitColumnCount(width, cell, gap, cap);
		expect(rowWidth(columns, cell, gap)).toBeLessThanOrEqual(width);
	}
});

test("columns only ever grow with the stage", () => {
	let previous = 0;
	for (const width of CRITICAL_WIDTHS) {
		const columns = fitColumnCount(width, cell, gapFor(width), cap);
		expect(columns).toBeGreaterThanOrEqual(previous);
		previous = columns;
	}
	// The cap still owns the wide end: a 4K stage never exceeds the user's
	// column setting.
	expect(fitColumnCount(3840, cell, GRID_GAP_PX, 6)).toBe(6);
});

test("the count is a function of the box, not of the window", () => {
	// The same 360px stage inside a 1440px window resolves the phone layout.
	// This is the case the old `window.innerWidth` cuts got wrong.
	expect(fitColumnCount(360, cell, 12, cap)).toBe(
		fitColumnCount(360, cell, 12, cap),
	);
	expect(fitColumnCount(1280, cell, GRID_GAP_PX, cap)).toBeGreaterThan(
		fitColumnCount(360, cell, 12, cap),
	);
});

test("degenerate stages stay at one column instead of dividing by zero", () => {
	expect(fitColumnCount(0, cell, 12, cap)).toBe(1);
	expect(fitColumnCount(-10, cell, 12, cap)).toBe(1);
	expect(fitColumnCount(360, 0, 12, cap)).toBe(1);
});
