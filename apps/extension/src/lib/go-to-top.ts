/**
 * Grid the Go to Top control tracks: the current folder's grid.
 *
 * The pager keeps up to two neighbour slides mounted (offscreen and inert)
 * after the current one, and a neighbour can virtualize differently from the
 * current folder. Taking the last `.dial-grid` in the scroller therefore
 * lands on a neighbour whose cells/sentinel do not describe the visible
 * page — with a virtualized current grid the neighbour measured 0px and the
 * control never appeared. Stay inside the current slide; among its grids an
 * exiting and an entering one can overlap briefly, and the last is the
 * entering grid.
 */
export function findGoToTopGrid(scroller: ParentNode): HTMLElement | null {
	const grids = Array.from(
		scroller.querySelectorAll<HTMLElement>(".dial-grid"),
	).filter((grid) => !grid.closest("[data-folder-pager-neighbor]"));
	return grids[grids.length - 1] ?? null;
}
