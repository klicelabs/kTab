/**
 * Fit-mode grid: the offset math and the setting's round-trip. Fit releases
 * the column cap; a grid that fits in one row centers, and the moment a
 * second row exists every row sits flush left on stretched columns.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { DEFAULT_SETUP } from "../src/lib/constants";
import {
	fitExpandedColumnGap,
	fitRowLeftOffset,
	fitStretchedCellWidth,
	gridCellLayout,
} from "../src/lib/grid-fit";
import { normalizeState } from "../src/lib/storage";

const CELL = 160;
const GAP = 22;

test("a fit grid that fits in one row centers whatever it holds", () => {
	// A single 160px tile in a 1216px stage: 528px of slack, 264 each side.
	expect(fitRowLeftOffset(1216, CELL, GAP, 1, true)).toBe(528);
	// Two tiles: one gap between them, the pair centered.
	expect(fitRowLeftOffset(1216, CELL, GAP, 2, true)).toBe(
		(1216 - (2 * CELL + GAP)) / 2,
	);
	// A full row centers only while it is the whole grid.
	const full = 7 * CELL + 6 * GAP;
	expect(fitRowLeftOffset(1300, CELL, GAP, 7, true)).toBe((1300 - full) / 2);
	// A row wider than the stage clamps at the left edge.
	expect(fitRowLeftOffset(1216, CELL, GAP, 7, true)).toBe(0);
	expect(fitRowLeftOffset(300, CELL, GAP, 2, true)).toBe(0);
});

test("the moment a second row exists, every fit row starts flush left", () => {
	// The flag is a grid-level fact: one item left over into a second row
	// unpins the FIRST row from the center too — no mixed alignment.
	expect(fitRowLeftOffset(1216, CELL, GAP, 1, false)).toBe(0);
	expect(fitRowLeftOffset(1216, CELL, GAP, 7, false)).toBe(0);
});

test("stretched fit columns divide the stage with no remainder", () => {
	expect(fitStretchedCellWidth(1216, 6, GAP)).toBe((1216 - 5 * GAP) / 6);
	// A single column takes the whole stage.
	expect(fitStretchedCellWidth(1216, 1, GAP)).toBe(1216);
	expect(fitStretchedCellWidth(0, 6, GAP)).toBe(0);
	const cell = fitStretchedCellWidth(1216, 6, GAP);
	expect(6 * cell + 5 * GAP).toBeCloseTo(1216);
});

test("expanded icon gutters distribute the spare width, never shrink", () => {
	// The launcher rule: the icon never grows, the gutter does. 9 columns of
	// 104px in a 1200px stage spread 264px of slack over 8 gaps.
	expect(fitExpandedColumnGap(1200, 9, 104)).toBe((1200 - 936) / 8);
	// The gutter only ever grows: `columns` comes from the natural fit, so
	// the natural gap always fits and the expanded gap is >= it.
	const natural = 22;
	const columns = Math.floor((1216 + natural) / (104 + natural));
	expect(fitExpandedColumnGap(1216, columns, 104)).toBeGreaterThanOrEqual(
		natural,
	);
	// One column has no gap to expand.
	expect(fitExpandedColumnGap(1216, 1, 104)).toBe(0);
});

test("gridFit ships off and survives a normalization round-trip", () => {
	expect(DEFAULT_SETUP.settings.gridFit).toBe(false);
	const on = structuredClone(DEFAULT_SETUP);
	on.settings.gridFit = true;
	expect(normalizeState(on).settings.gridFit).toBe(true);
	expect(normalizeState(null).settings.gridFit).toBe(false);
	const corrupt = structuredClone(DEFAULT_SETUP);
	(corrupt.settings as unknown as Record<string, unknown>).gridFit = "yes";
	expect(normalizeState(corrupt).settings.gridFit).toBe(false);
});

test("fit mode positions cells per cell but never windows below 250", () => {
	const THRESHOLD = 250;
	// A small fit grid keeps its absolute alignment and stays fully mounted:
	// this is the combination that used to drop cards (fit implied windowing).
	expect(gridCellLayout(12, THRESHOLD, true)).toEqual({
		absoluteCells: true,
		windowed: false,
	});
	expect(gridCellLayout(1, THRESHOLD, true).windowed).toBe(false);
	// Ordinary mode below the threshold renders plain CSS grid tracks.
	expect(gridCellLayout(12, THRESHOLD, false)).toEqual({
		absoluteCells: false,
		windowed: false,
	});
	// The threshold is the only thing that unlocks windowing, in both modes.
	expect(gridCellLayout(THRESHOLD, THRESHOLD, true)).toEqual({
		absoluteCells: true,
		windowed: true,
	});
	expect(gridCellLayout(THRESHOLD - 1, THRESHOLD, true).windowed).toBe(false);
	expect(gridCellLayout(300, THRESHOLD, false)).toEqual({
		absoluteCells: true,
		windowed: true,
	});
});
