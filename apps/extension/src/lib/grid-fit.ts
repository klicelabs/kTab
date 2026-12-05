/**
 * Fit-mode grid math. The fit preference releases the column cap: the stage
 * spans the full content width and every column that fits is used, with the
 * first row centered however few items it holds and later rows flush left.
 */

/**
 * Left offset of a fit-mode row: the first row centers its own width, every
 * later row starts flush at the stage's left edge.
 */
export function fitRowLeftOffset(
	width: number,
	cellWidth: number,
	columnGap: number,
	rowItemCount: number,
	row: number,
): number {
	if (row > 0) return 0;
	const rowWidth = rowItemCount * cellWidth + (rowItemCount - 1) * columnGap;
	return Math.max(0, (width - rowWidth) / 2);
}
