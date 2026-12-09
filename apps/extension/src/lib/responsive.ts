import { isBelowBreakpoint } from "@ktab/ui/lib/breakpoints";

/**
 * How the Home toolbar arranges itself at a given width.
 *
 * The toolbar used to have one layout and a single pressure valve: when the
 * folder tabs no longer fit, the excess was pushed into the "⋯" menu. On a
 * phone that meant most folders living in the menu while the *empty* side
 * lanes kept their reserved 5rem each — the lane was squeezed by a reservation
 * it did not need, not by real content.
 *
 * Below `compact` the toolbar therefore stops reserving: the history lane hugs
 * its group, the actions lane hugs its cluster, the tab lane takes everything
 * left, the contextual folder name (already on the active pill) disappears,
 * and the inline "+" keeps its place, because the measured overflow already
 * budgets for it and hiding it left the toolbar without any way to create a
 * root folder once everything fits (the overflow menu is only there when it
 * does not).
 *
 * Widths are the toolbar's own measured width, never `window.innerWidth`.
 */
export interface ToolbarLayout {
	/** Below the compact breakpoint: hug-and-share instead of reserved lanes. */
	compact: boolean;
	/** `grid-template-columns` for the toolbar's three lanes. */
	columns: string;
	/** Widest one folder pill grows before its label truncates. */
	tabMaxWidth: number;
	/** Show the active/subfolder name in the left lane. */
	showContextualTitle: boolean;
	/** Let the inline "+" spend lane budget next to the tabs. */
	showAddInLane: boolean;
}

/** Desktop: equal, non-owning side lanes with the tab lane at double weight. */
const SPACIOUS: Omit<ToolbarLayout, "compact"> = {
	columns: "minmax(5rem,1fr) minmax(0,2fr) minmax(5rem,1fr)",
	tabMaxWidth: 160,
	showContextualTitle: true,
	showAddInLane: true,
};

/**
 * Compact: the history lane hugs its group and the folder lane takes every
 * pixel the actions cluster is not using. The right lane KEEPS its reserve —
 * the Search/Settings cluster is a sibling of this toolbar, painted over that
 * lane, so giving the lane away lets the folder pills slide underneath it.
 * The folder lane itself becomes a free horizontal pill carousel (no measured
 * overflow split, Forward hidden) — see KtabToolbarPill's compact branch.
 */
const COMPACT: Omit<ToolbarLayout, "compact"> = {
	columns: "auto minmax(0,1fr) minmax(5rem,auto)",
	tabMaxWidth: 120,
	showContextualTitle: false,
	showAddInLane: true,
};

export function toolbarLayout(width: number): ToolbarLayout {
	const compact = isBelowBreakpoint("compact", width);
	return { ...(compact ? COMPACT : SPACIOUS), compact };
}
