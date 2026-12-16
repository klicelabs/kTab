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

// ── One-gesture section flight ──────────────────────────────────────────
//
// Native scroll always starts the gesture. When the gesture is deliberate
// enough (wheel burst, or momentum crossing the decision line), a spring
// completes the REMAINING distance to the section landing — the flight
// animates scrollTop outside React (motion value → direct write), and a
// reverse gesture retargets or cancels it from the current position, so
// possession hands back to native scroll without a jump. Weak ticks and
// slow drags never trigger: they keep native scroll, including resting
// anywhere inside the grid section.

/** Wheel burst (px within the window) that counts as one deliberate gesture. */
export const SECTION_WHEEL_INTENT_PX = 240;
/** Wheel accumulation window; events older than this stop counting. */
export const SECTION_WHEEL_WINDOW_MS = 250;
/** Scroll velocity (px/s) at the decision line that counts as a fling. */
export const SECTION_FLING_VELOCITY_PX_S = 700;
/** How far before the landing the momentum decision line sits. */
export const SECTION_DECISION_LEAD_PX = 200;
/** Past this overshoot a fling wants depth in the grid, not a park assist. */
export const SECTION_PARK_TOLERANCE_PX = 240;
/** Reverse flights only launch from near the grid section's top. */
export const SECTION_REVERSE_ZONE_PX = 200;

export type SectionFlightDirection = "to-grid" | "to-hero";

export interface WheelAccumulation {
	sum: number;
	startedAt: number;
}

/** Fold one wheel delta into the intent window (resets after a quiet gap). */
export function nextWheelAccumulation(
	prev: WheelAccumulation,
	deltaPx: number,
	nowMs: number,
): WheelAccumulation {
	if (nowMs - prev.startedAt > SECTION_WHEEL_WINDOW_MS || prev.sum === 0) {
		return { sum: deltaPx, startedAt: nowMs };
	}
	return { sum: prev.sum + deltaPx, startedAt: prev.startedAt };
}

/** Normalize a wheel event's delta to CSS px (line/page modes included). */
export function wheelDeltaPx(input: {
	deltaY: number;
	deltaMode: number;
	viewportHeightPx?: number;
}): number {
	if (input.deltaMode === 1) return input.deltaY * 33;
	if (input.deltaMode === 2)
		return input.deltaY * (input.viewportHeightPx ?? 800);
	return input.deltaY;
}

/**
 * Momentum decision at the section boundary. Fires only for pointer/wheel
 * momentum (never keyboard jumps or programmatic focus scrolls), only
 * after the finger is up (a held drag is never hijacked), and only when
 * the fling would park near the landing — a hard fling that wants depth
 * in the grid keeps its overshoot.
 */
export function decideBoundaryFlight(input: {
	prevScrollTop: number;
	scrollTop: number;
	velocityPxS: number;
	gridThreshold: number;
	pointerDown: boolean;
	modality: "touch" | "wheel" | "keyboard" | "none";
	flightActive: boolean;
}): SectionFlightDirection | null {
	if (input.flightActive || input.pointerDown) return null;
	if (input.modality !== "touch" && input.modality !== "wheel") return null;
	const lead = SECTION_DECISION_LEAD_PX;
	const forwardLine = input.gridThreshold - lead;
	// Reverse line mirrors the forward lead past the landing.
	const reverseLine = input.gridThreshold + SECTION_REVERSE_ZONE_PX;
	if (
		input.prevScrollTop < forwardLine &&
		input.scrollTop >= forwardLine &&
		input.velocityPxS >= SECTION_FLING_VELOCITY_PX_S &&
		input.scrollTop <= input.gridThreshold + SECTION_PARK_TOLERANCE_PX
	) {
		return "to-grid";
	}
	if (
		input.prevScrollTop > reverseLine &&
		input.scrollTop <= reverseLine &&
		input.velocityPxS <= -SECTION_FLING_VELOCITY_PX_S
	) {
		return "to-hero";
	}
	return null;
}

/** Landing scrollTop for a flight direction (hero parks at the very top). */
export function sectionFlightTarget(
	direction: SectionFlightDirection,
	gridThreshold: number,
): number {
	return direction === "to-grid" ? Math.max(0, gridThreshold) : 0;
}
