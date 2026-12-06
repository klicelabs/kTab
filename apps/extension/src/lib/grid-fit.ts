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
