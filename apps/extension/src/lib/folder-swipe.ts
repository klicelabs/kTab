/**
 * Horizontal folder swipe on the compact tier.
 *
 * A touch that starts anywhere on Home (outside the exclusions below) and
 * travels mostly sideways past the threshold steps to the neighbouring root
 * folder: swipe left → next folder, swipe right → previous. The pill lane
 * then centers the new active pill (see KtabToolbarPill's compact reveal).
 *
 * Exclusions, evaluated where the touch STARTS:
 * - containers with their own horizontal scroll (the pill carousel itself,
 *   the Quick Links rail in either of its two mechanisms, and generically
 *   any ancestor that actually scrolls sideways) — the finger belongs to
 *   that scroll, never to folder paging;
 * - widget slots, which own their horizontal pointer drag (reorder);
 * - editable fields and the floating chrome (settings trigger, dialogs,
 *   context menus, the app toolbar), where a sideways drag means something
 *   else entirely.
 *
 * Vertical scrolling is never touched: the gesture is decided on pointerup
 * from the total travel, the host surface carries `touch-action: pan-y`, and
 * a pointercancel (the browser claiming a vertical pan) drops the gesture.
 */

/** Sideways travel (px) before a touch counts as a folder swipe. */
export const FOLDER_SWIPE_THRESHOLD_PX = 56;
/** Vertical travel may reach at most this fraction of the horizontal one. */
export const FOLDER_SWIPE_MAX_VERTICAL_RATIO = 0.5;

export type FolderSwipeDirection = "next" | "previous";

/** Selector for surfaces whose horizontal scroll owns the starting touch. */
export const FOLDER_SWIPE_OWN_SCROLL_SELECTOR =
	'[data-toolbar-pill-carousel="true"], [data-quick-links="true"]';

/** Selector for start targets that never begin a folder swipe. */
export const FOLDER_SWIPE_BLOCKED_SELECTOR = [
	FOLDER_SWIPE_OWN_SCROLL_SELECTOR,
	"[data-widget-slot-id]",
	'[data-speed-dial-app-toolbar="true"]',
	"[data-settings-ui]",
	'[role="dialog"]',
	"[data-context-menu-portal]",
	'input, textarea, select, [contenteditable="true"]',
].join(", ");

/**
 * The swipe direction for a completed gesture, or null when the travel is
 * too short or too diagonal to mean "change folder" (an accidental drag or
 * the start of a vertical scroll must never page).
 */
export function folderSwipeDirection(
	deltaX: number,
	deltaY: number,
): FolderSwipeDirection | null {
	const travelX = Math.abs(deltaX);
	if (travelX < FOLDER_SWIPE_THRESHOLD_PX) return null;
	if (Math.abs(deltaY) > travelX * FOLDER_SWIPE_MAX_VERTICAL_RATIO) return null;
	// Swipe left advances (content follows the finger), swipe right retreats.
	return deltaX < 0 ? "next" : "previous";
}

/** The root folder one step away, or null at either end (no wrap-around). */
export function neighborRootId(
	orderedRootIds: readonly string[],
	activeId: string,
	direction: FolderSwipeDirection,
): string | null {
	const index = orderedRootIds.indexOf(activeId);
	if (index === -1) return null;
	const neighbor =
		direction === "next"
			? orderedRootIds[index + 1]
			: orderedRootIds[index - 1];
	return neighbor ?? null;
}

/**
 * Whether an ancestor between the touch start and the Home scroll surface
 * genuinely scrolls sideways right now (computed overflow + real overflow
 * width). This is the generic half of the exclusion: rails mounted without
 * either marker still win their own finger.
 */
function startsInOwnHorizontalScroll(
	target: Element,
	boundary: Element | null,
): boolean {
	let node: Element | null = target;
	while (node && node !== boundary) {
		const style =
			typeof globalThis.getComputedStyle === "function"
				? globalThis.getComputedStyle(node)
				: null;
		const overflowX = style?.overflowX ?? "";
		if (overflowX === "auto" || overflowX === "scroll") {
			if (node.scrollWidth > node.clientWidth + 1) return true;
		}
		if (node.matches?.(FOLDER_SWIPE_OWN_SCROLL_SELECTOR)) return true;
		node = node.parentElement;
	}
	return false;
}

/**
 * Whether a touch starting at `target` must never page between folders.
 * `boundary` is the Home scroll surface: the walk stops there, so the
 * page's own vertical scroller is never mistaken for a sideways rail.
 */
export function isFolderSwipeBlockedStart(
	target: EventTarget | null,
	boundary: Element | null = null,
): boolean {
	if (!(target instanceof Element)) return true;
	if (target.closest(FOLDER_SWIPE_BLOCKED_SELECTOR)) return true;
	return startsInOwnHorizontalScroll(target, boundary);
}
