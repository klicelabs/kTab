/**
 * Two-section home (opt-in): the hero section (clock/greeting, search,
 * quick links, shelf widgets) fills the viewport height, and the folder
 * navbar plus the bookmark grid live in the section below it.
 *
 * Pure section math, kept DOM-free so the rules are testable:
 *   - the page always opens on the hero section (Q4: no section memory
 *     between new-tab opens — nothing here is persisted);
 *   - the grid section counts as reached once its top crosses the app
 *     toolbar's bottom edge, so the navbar appears exactly when the grid
 *     it drives is what the user is looking at;
 *   - choosing a folder from the navbar repositions the scroller onto
 *     the grid section instead of leaving the page at the hero (Q3 obs).
 */

/** App toolbar height (h-14) the grid section parks its top edge below. */
export const TWO_SECTION_TOOLBAR_HEIGHT_PX = 56;

/** Whether the folder navbar renders interactive in the current section. */
export function isTwoSectionNavbarVisible(input: {
	enabled: boolean;
	gridSectionActive: boolean;
}): boolean {
	return !input.enabled || input.gridSectionActive;
}

/** Scroll offset that puts the grid section's top right below the toolbar. */
export function gridSectionScrollTop(input: {
	gridOffsetTop: number;
	toolbarHeightPx?: number;
}): number {
	const toolbar = input.toolbarHeightPx ?? TWO_SECTION_TOOLBAR_HEIGHT_PX;
	return Math.max(0, input.gridOffsetTop - toolbar);
}

/** True once the scroller has carried the grid top up to the toolbar. */
export function hasReachedGridSection(input: {
	scrollTop: number;
	gridOffsetTop: number;
	toolbarHeightPx?: number;
}): boolean {
	return (
		input.scrollTop >=
		gridSectionScrollTop({
			gridOffsetTop: input.gridOffsetTop,
			toolbarHeightPx: input.toolbarHeightPx,
		})
	);
}

/**
 * Programmatic section jumps (folder chosen from the navbar) scroll
 * smoothly so the travel reads as one gesture; reduced motion jumps
 * instantly — the position change carries the meaning, not the travel.
 * Both are interruptible: a user scroll takes over from the browser.
 */
export function sectionScrollBehavior(
	reduceMotion: boolean,
): ScrollBehavior {
	return reduceMotion ? "auto" : "smooth";
}
