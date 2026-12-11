/**
 * Fit-mode grid: the offset math and the setting's round-trip. Fit releases
 * the column cap; a grid that fits in one row centers, and the moment a
 * second row exists every row sits flush left on stretched columns.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	CARD_ASPECT_RATIO,
	CARD_WIDTH_FACTOR,
	COMPACT_CARD_TILE_WIDTH_CAP,
	DEFAULT_SETUP,
	TILE_SIZE_DIMENSIONS,
} from "../src/lib/constants";
import { ICON_GRID_COMPACT, iconGridConfig } from "../src/lib/icon-layout";
import {
	fitColumnCount,
	fitExpandedColumnGap,
	fitRowLeftOffset,
	fitStretchedCellWidth,
	gridCellLayout,
} from "../src/lib/grid-fit";
import { normalizeState } from "../src/lib/storage";

const dialGridSource = readFileSync(
	new URL("../src/components/newtab/dial-grid.tsx", import.meta.url),
	"utf8",
);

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

test("card shapes keep one silhouette: square is exactly 1:1", () => {
	// Height is always width * ratio (CSS path and the virtualized fit path),
	// so the ratio map is the whole contract: square must be exactly 1 —
	// any drift turns a square card into a near-square one.
	expect(CARD_ASPECT_RATIO.square).toBe(1);
	expect(CARD_ASPECT_RATIO.horizontal).toBeLessThan(1);
	expect(CARD_ASPECT_RATIO.vertical).toBeGreaterThan(1);
	for (const size of [132, 160, 196]) {
		expect(size * CARD_ASPECT_RATIO.square).toBe(size);
	}
});

test("landscape sits wider and a touch shorter than square", () => {
	// The width factor is what makes landscape read landscape: a card exactly
	// as wide as a square one looks small at every Tile size. Its height must
	// land just UNDER a square's, so the two stay siblings, not two sizes.
	const heightAt = (size: number) =>
		size * CARD_WIDTH_FACTOR.horizontal * CARD_ASPECT_RATIO.horizontal;
	for (const size of [132, 160, 196]) {
		expect(size * CARD_WIDTH_FACTOR.horizontal).toBeGreaterThan(size);
		expect(heightAt(size)).toBeLessThan(size);
		expect(heightAt(size)).toBeGreaterThan(size * 0.75);
	}
});

test("icon fit rows end exactly on the stage edge", () => {
	// The hug narrows the cell to the visible tile and the spare width moves into
	// the gutters, so the row must still tile the stage exactly: last icon flush
	// with the right edge, first icon flush with the left, like cards.
	const width = 1216;
	const naturalCell = 104;
	const naturalGap = 28;
	const tile = 100;
	const columns = Math.floor((width + naturalGap) / (naturalCell + naturalGap));
	const gap = fitExpandedColumnGap(width, columns, tile);
	const rowWidth = columns * tile + (columns - 1) * gap;
	expect(rowWidth).toBeCloseTo(width, 5);
	expect(fitRowLeftOffset(width, tile, naturalGap, columns, false)).toBe(0);
	// The stage's own cell width must follow the hug: the cell's CSS width and
	// min-width read --icon-cell-w, so leaving it at the natural cell pushes every
	// icon right of its slot until the row runs past the stage edge.
	expect(dialGridSource).toContain("gridFit && !fitSingleRow");
	expect(dialGridSource).toContain('["--icon-cell-w" as string]');
});

test("pre-measurement widths can never blank the first paint", () => {
	// Fit mode before the first measurement has neither a finite cap nor a
	// measured box: the raw width is Infinity. Column math must resolve to
	// one column, and the grid's initial metrics must clamp to a finite
	// width — otherwise every first-paint cell lands off-stage.
	expect(fitColumnCount(Number.POSITIVE_INFINITY, CELL, GAP, 7)).toBe(1);
	expect(
		fitColumnCount(
			Number.POSITIVE_INFINITY,
			CELL,
			GAP,
			Number.POSITIVE_INFINITY,
		),
	).toBe(1);
	expect(fitColumnCount(Number.NaN, CELL, GAP, 7)).toBe(1);
	expect(dialGridSource).toContain("Number.isFinite(rawWidth)");
	// Finite widths keep the ordinary math.
	expect(fitColumnCount(1216, CELL, GAP, 7)).toBe(6);
});

test("compact geometry resolves the promised mobile column counts", () => {
	// Phone stage: 412px viewport minus the lateral gutters ≈ 372px.
	// Icon mode: small/medium reach 4 columns (desktop geometry got 3/2).
	const stage = 372;
	expect(
		fitColumnCount(stage, ICON_GRID_COMPACT.small.cellWidth, ICON_GRID_COMPACT.small.columnGap, Number.POSITIVE_INFINITY),
	).toBe(4);
	expect(
		fitColumnCount(stage, ICON_GRID_COMPACT.medium.cellWidth, ICON_GRID_COMPACT.medium.columnGap, Number.POSITIVE_INFINITY),
	).toBe(4);
	expect(
		fitColumnCount(stage, ICON_GRID_COMPACT.large.cellWidth, ICON_GRID_COMPACT.large.columnGap, Number.POSITIVE_INFINITY),
	).toBe(3);
	// Cards at the compact caps (phone gap override is 12px): small→3,
	// medium→2 (stretched wide), large→2 wide instead of 1 centered.
	const phoneGap = 12;
	const capped = (size: string) =>
		Math.min(TILE_SIZE_DIMENSIONS[size].width, COMPACT_CARD_TILE_WIDTH_CAP[size]);
	expect(fitColumnCount(stage, capped("small"), phoneGap, Number.POSITIVE_INFINITY)).toBe(3);
	expect(fitColumnCount(stage, capped("medium"), phoneGap, Number.POSITIVE_INFINITY)).toBe(2);
	expect(fitColumnCount(stage, capped("large"), phoneGap, Number.POSITIVE_INFINITY)).toBe(2);
	// Desktop geometry is untouched by the compact tier.
	expect(iconGridConfig("medium").cellWidth).toBe(104);
	expect(iconGridConfig("medium", true).cellWidth).toBe(
		ICON_GRID_COMPACT.medium.cellWidth,
	);
	expect(TILE_SIZE_DIMENSIONS.large.width).toBe(196);
});

test("a virtualizer with no rows yet still mounts the first windowful", () => {
	// Slow first mounts left the virtualizer at zero rows while items
	// existed: a blank grid until the user changed page and forced a
	// remount. The grid now falls back to the first indexes until the
	// virtualizer reports real rows.
	expect(dialGridSource).toContain("fallbackVirtualIndexes");
	expect(dialGridSource).toContain("virtualRows.length === 0");
});
