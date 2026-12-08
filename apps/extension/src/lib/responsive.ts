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
 * and the inline "+" stops competing for the lane because the overflow menu
 * already offers "New Folder".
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

/** Compact: every lane hugs its own content, so the tabs get the real width. */
const COMPACT: Omit<ToolbarLayout, "compact"> = {
	columns: "auto minmax(0,1fr) auto",
	tabMaxWidth: 120,
	showContextualTitle: false,
	showAddInLane: false,
};

export function toolbarLayout(width: number): ToolbarLayout {
	const compact = isBelowBreakpoint("compact", width);
	return { ...(compact ? COMPACT : SPACIOUS), compact };
}
