/**
 * Horizontal folder paging on touch tiers (compact ≤760 and tablet ≤1024).
 *
 * A touch that starts anywhere on Home (outside the exclusions below) and
 * locks horizontal drags the folder pages CONTINUOUSLY with the finger —
 * the current grid and its pre-mounted neighbour slide together on
 * transform (see hooks/use-folder-pager) — and release snaps by distance
 * or velocity, Vivaldi Speed Dial style: swipe left → next folder, swipe
 * right → previous, no wrap-around at the ends.
 *
 * Exclusions, evaluated where the touch STARTS:
 * - containers with their own horizontal scroll (the pill lane itself,
 *   the Quick Links rail, and generically any ancestor that actually
 *   scrolls sideways) — the finger belongs to that scroll, never to
 *   folder paging;
 * - widget slots, which own their horizontal pointer drag (reorder);
 * - editable fields and the floating chrome (settings trigger, dialogs,
 *   context menus, the app toolbar), where a sideways drag means something
 *   else entirely.
 *
 * Vertical scrolling is never touched: the host surface carries
 * `touch-action: pan-y`, so a mostly-vertical gesture is claimed by the
 * browser (pointercancel) before horizontal lock, and a context menu
 * opened by long-press aborts the gesture outright.
 */

/** Sideways travel (px) before a touch counts as a folder swipe (legacy judge). */
export const FOLDER_SWIPE_THRESHOLD_PX = 56;
/** Vertical travel may reach at most this fraction of the horizontal one. */
export const FOLDER_SWIPE_MAX_VERTICAL_RATIO = 0.5;

/** Travel (px) at which a touch locks horizontal and the pages start following the finger. */
export const FOLDER_SWIPE_INTENT_PX = 12;
/** Vertical tolerance for the lock: |dy| may reach this fraction of |dx|. */
export const FOLDER_SWIPE_INTENT_VERTICAL_RATIO = 0.66;
/** Release progress (fraction of stage width) that commits without velocity. */
export const FOLDER_SWIPE_COMMIT_FRACTION = 0.35;
/** Release velocity (px/ms toward the neighbour) that commits a shorter drag. */
export const FOLDER_SWIPE_COMMIT_VELOCITY_PX_PER_MS = 0.45;
/** Minimum progress (px) for a velocity commit, so a flick starting at rest never pages. */
export const FOLDER_SWIPE_COMMIT_MIN_PX = 48;
/** Resistance factor when dragging past the first/last folder (no neighbour). */
export const FOLDER_SWIPE_EDGE_RESISTANCE = 0.35;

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

/**
 * Horizontal lock for a live touch: past the intent travel and clearly
 * sideways-dominant. Before this the gesture is still ambiguous (tap,
 * long-press, or the start of a vertical scroll) and nothing moves.
 */
export function folderSwipeIntent(
	deltaX: number,
	deltaY: number,
): FolderSwipeDirection | null {
	const travelX = Math.abs(deltaX);
	if (travelX < FOLDER_SWIPE_INTENT_PX) return null;
	if (Math.abs(deltaY) > travelX * FOLDER_SWIPE_INTENT_VERTICAL_RATIO)
		return null;
	return deltaX < 0 ? "next" : "previous";
}

/**
 * The on-screen drag offset for a locked gesture: 1:1 with the finger
 * toward a real neighbour, resisted past the ends (native rubber-band).
 */
export function folderSwipeDragOffset(
	deltaX: number,
	hasNeighbor: boolean,
): number {
	return hasNeighbor ? deltaX : deltaX * FOLDER_SWIPE_EDGE_RESISTANCE;
}

export interface SwipeSample {
	x: number;
	t: number;
}

/**
 * Finger velocity (px/ms, signed) over the trailing window of samples.
 * Samples older than the window are ignored so a hold after travel reads
 * as ~0 velocity instead of committing on stale momentum.
 */
export function swipeVelocityX(
	samples: readonly SwipeSample[],
	now: number,
	windowMs = 120,
): number {
	const recent = samples.filter((s) => now - s.t <= windowMs);
	if (recent.length < 2) return 0;
	const first = recent[0] as SwipeSample;
	const last = recent[recent.length - 1] as SwipeSample;
	const dt = last.t - first.t;
	if (dt <= 0) return 0;
	return (last.x - first.x) / dt;
}

/**
 * Release decision: commit to the locked neighbour when the pages were
 * dragged far enough, or flicked toward it fast enough; anything else
 * snaps back. Progress and velocity are measured toward the neighbour,
 * so the same rule serves both directions.
 */
export function shouldCommitSwipe(args: {
	deltaX: number;
	velocityX: number;
	width: number;
	direction: FolderSwipeDirection;
	hasNeighbor: boolean;
}): boolean {
	if (!args.hasNeighbor || args.width <= 0) return false;
	const sign = args.direction === "next" ? -1 : 1;
	const progress = args.deltaX * sign;
	const velocityToward = args.velocityX * sign;
	if (progress > args.width * FOLDER_SWIPE_COMMIT_FRACTION) return true;
	return (
		progress > FOLDER_SWIPE_COMMIT_MIN_PX &&
		velocityToward > FOLDER_SWIPE_COMMIT_VELOCITY_PX_PER_MS
	);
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
