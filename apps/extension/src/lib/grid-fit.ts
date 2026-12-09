/**
 * Fit-mode grid math. The fit preference releases the column cap: the stage
 * spans the full content width (the toolbar's own lane) and every column
 * that fits is used.
 *
 * Alignment follows the row count, not the row index: a grid that fits in a
 * single row is centered, whatever it holds; the moment a second row exists,
 * EVERY row starts flush left so the stage's outer edges stay pinned to the
 * toolbar controls' visual edges (Back on the left, Settings on the right).
 */

/**
 * Left offset of a fit-mode row. `singleRow` is the grid-level fact
 * (total items fit in one row), not a per-row one: centering a full stage's
 * first row while later rows sit flush left is exactly the mixed alignment
 * fit mode must never produce.
 */
export function fitRowLeftOffset(
	width: number,
	cellWidth: number,
	columnGap: number,
	rowItemCount: number,
	singleRow: boolean,
): number {
	if (!singleRow) return 0;
	const rowWidth = rowItemCount * cellWidth + (rowItemCount - 1) * columnGap;
	return Math.max(0, (width - rowWidth) / 2);
}

/**
 * Stretched fit-mode cell: the stage's width divided evenly across the
 * columns, gaps included, so a multi-row stage has no dead lane on the right
 * and every row ends on the same vertical line as the toolbar's far edge.
 * The input `columns` comes from the natural (unstretched) tile width, so
 * stretched cells only ever grow past it, never wrap differently.
 */
export function fitStretchedCellWidth(
	width: number,
	columns: number,
	columnGap: number,
): number {
	if (columns <= 1) return Math.max(0, width);
	return Math.max(0, (width - (columns - 1) * columnGap) / columns);
}

/**
 * Expanded fit-mode gutter for the icon layout. The launcher research is
 * explicit: the icon never grows, the gutter does — so instead of stretching
 * icon tiles, the spare stage width is distributed into the column gaps and
 * the row still ends exactly on the stage's right edge. Always ≥ the natural
 * gap, because `columns` is derived from the natural cell+gap fit.
 */
export function fitExpandedColumnGap(
	width: number,
	columns: number,
	cellWidth: number,
): number {
	if (columns <= 1) return 0;
	return Math.max(0, (width - columns * cellWidth) / (columns - 1));
}

/**
 * How one grid render lays its cells out.
 *
 * `absoluteCells` means the grid positions every cell itself instead of
 * leaving the tracks to CSS grid: fit mode needs that, because its alignment
 * math is per-cell and CSS tracks cannot align rows differently.
 *
 * `windowed` means only the rows around the viewport are mounted. Windowing is
 * the one mode that can leave a card out of the DOM, so it never unlocks below
 * the threshold — not even in fit mode. A fit grid under the threshold is
 * therefore fully mounted and only positioned per cell, which is what keeps
 * "fit" from re-introducing the missing cards.
 */
export function gridCellLayout(
	itemCount: number,
	threshold: number,
	gridFit: boolean,
): { absoluteCells: boolean; windowed: boolean } {
	const windowed = itemCount >= threshold;
	return { absoluteCells: gridFit || windowed, windowed };
}

/**
 * How many cells fit in one row of `width`.
 *
 * The column count is the one piece of grid math every other piece reads — the
 * pre-measurement estimate, each ResizeObserver pass and the virtual row
 * layout — so it lives here once, takes the width it is GIVEN (never the
 * window's) and clamps to at least one column. A phone-width stage therefore
 * resolves exactly one comfortable column instead of a sliver per card.
 */
export function fitColumnCount(
	width: number,
	cellWidth: number,
	columnGap: number,
	maxColumns: number,
): number {
	// Non-finite width (fit mode before first measurement: the stage has no
	// finite cap and no measured box yet) resolves to one column until the
	// real measurement lands — an infinite column count would position
	// every first-paint cell off-stage and blank the grid.
	if (!Number.isFinite(width) || width <= 0 || cellWidth <= 0) return 1;
	return Math.max(
		1,
		Math.min(
			maxColumns,
			Math.floor((width + columnGap) / (cellWidth + columnGap)),
		),
	);
}
