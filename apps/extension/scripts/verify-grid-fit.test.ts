/**
 * Fit-mode grid: the offset math and the setting's round-trip. Fit releases
 * the column cap, centers the first row whatever it holds, and starts every
 * later row flush left.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { DEFAULT_SETUP } from "../src/lib/constants";
import { normalizeState } from "../src/lib/storage";
import { fitRowLeftOffset } from "../src/lib/grid-fit";

const CELL = 160;
const GAP = 22;

test("the first fit row centers whatever it holds", () => {
	// A single 160px tile in a 1216px stage: 528px of slack, 264 each side.
	expect(fitRowLeftOffset(1216, CELL, GAP, 1, 0)).toBe(528);
	// Two tiles: one gap between them, the pair centered.
	expect(fitRowLeftOffset(1216, CELL, GAP, 2, 0)).toBe(
		(1216 - (2 * CELL + GAP)) / 2,
	);
	// A full row (7 tiles) still centers within the leftover slack.
	const full = 7 * CELL + 6 * GAP;
	expect(fitRowLeftOffset(1300, CELL, GAP, 7, 0)).toBe((1300 - full) / 2);
	// A row wider than the stage clamps at the left edge.
	expect(fitRowLeftOffset(1216, CELL, GAP, 7, 0)).toBe(0);
	expect(fitRowLeftOffset(300, CELL, GAP, 2, 0)).toBe(0);
});

test("fit rows after the first start flush at the left edge", () => {
	expect(fitRowLeftOffset(1216, CELL, GAP, 7, 1)).toBe(0);
	expect(fitRowLeftOffset(1216, CELL, GAP, 3, 5)).toBe(0);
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
