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

/**
 * Navbar visibility for the toolbar's entrance.
 *
 * On a compact viewport the pills have to arrive WITH the search, not
 * before or after it: the search anchors to the top (searchStuck) partway
 * through the section flight, so keying the entrance on takeoff mounted
 * the badges ahead of the bar they sit under, and keying it on the landing
 * mounted them long after. The sticky flip is the one signal that means
 * "the bar is at the top now". gridSectionActive still covers the short
 * folder where the page cannot scroll far enough to stick the search.
 *
 * Every other width keeps the flight-direction entrance, so the navbar
 * arrives with the spring travel instead of after it.
 */
export function navbarEntranceVisible(input: {
	enabled: boolean;
	compactViewport: boolean;
	searchStuck: boolean;
	gridSectionActive: boolean;
	flightDirection: "to-grid" | "to-hero" | null;
}): boolean {
	if (!input.enabled) return true;
	if (input.compactViewport) return input.searchStuck || input.gridSectionActive;
	if (input.flightDirection) return input.flightDirection === "to-grid";
	return input.gridSectionActive;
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

/**
 * Wheel intent (px within the window) that counts as one deliberate
 * gesture: one typical mouse notch (~100–120px). The hero is a full
 * viewport of already-visible content — a partial native scroll into it
 * has nothing to read, so sustained intent changes page instead of
 * creeping (micro-jitter under this bar still scrolls natively).
 */
export const SECTION_WHEEL_INTENT_PX = 100;
/** Wheel accumulation window; events older than this stop counting. */
export const SECTION_WHEEL_WINDOW_MS = 250;
/**
 * Momentum velocity (px/s) that counts as directed intent. Deliberately
 * modest: a weak fling still changes page; only a near-zero-velocity
 * release settles back to the nearest rest instead of stranding mid-hero.
 */
export const SECTION_FLING_VELOCITY_PX_S = 300;
/**
 * Boundary corridor depth past the grid landing: snap/capture decisions
 * only exist inside landing ± corridor. Deeper than this the scroll is
 * 100% native — a moderate fling up a big folder stops mid-list where
 * its physics dies, never hauled to the top. Past this overshoot a
 * projection also keeps its depth (no yank-back park assist).
 */
export const SECTION_CORRIDOR_DEPTH_PX = 240;
/** Reverse flights only launch from near the grid section's top. */
export const SECTION_REVERSE_ZONE_PX = 200;

export type SectionFlightDirection = "to-grid" | "to-hero";
/** Decision outcome: fly to a rest, capture at the grid rest, or stay native. */
export type SectionFlightTarget =
	| "hero"
	| "grid"
	| "capture-grid"
	| "native";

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
 * Exponential-decay momentum projection (Apple's, from Designing Fluid
 * Interfaces): where a free scroll would come to rest from this velocity.
 * v=1000px/s projects ~499px at the normal-scroll rate.
 */
export const SECTION_MOMENTUM_DECELERATION = 0.998;

export function projectMomentum(velocityPxS: number): number {
	const d = SECTION_MOMENTUM_DECELERATION;
	return (velocityPxS / 1000) * (d / (1 - d));
}

/** Seeded velocity at/above which the flight earns the flick spring (ζ≈0.8). */
export const SECTION_FLICK_VELOCITY_PX_S = 900;

export function isFlickVelocity(velocityPxS: number | undefined): boolean {
	return velocityPxS !== undefined && Math.abs(velocityPxS) >= SECTION_FLICK_VELOCITY_PX_S;
}

/**
 * Where a gesture/stream STARTED, classified once at its first event
 * (pointerdown, or the first wheel event after the accumulation window
 * expired). The grid→hero boundary reads this, not the live position:
 * a long scroll up a big folder must park AT the grid rest when it
 * arrives — crossing to the hero in the same gesture makes the rest
 * impossible to keep. A fresh gesture that starts at the settled rest
 * (or simply inside the top zone, grabbed deliberately) may go home.
 */
export type GestureOrigin = "hero" | "deep" | "top-zone" | "grid-rest";

/** Landing ± this many px still counts as standing on the rest. */
export const SECTION_REST_TOLERANCE_PX = 4;
/** Quiet before a gesture can be classified as starting from settled rest. */
export const SECTION_QUIET_MS = 300;
/** Drags starting within landing+this count as at-the-top intent. */
export const SECTION_TOP_ZONE_PX = 80;

export function classifyGestureOrigin(input: {
	scrollTop: number;
	gridThreshold: number;
	quietMs: number;
}): GestureOrigin {
	const { scrollTop, gridThreshold, quietMs } = input;
	if (
		Math.abs(scrollTop - gridThreshold) <= SECTION_REST_TOLERANCE_PX &&
		quietMs >= SECTION_QUIET_MS
	)
		return "grid-rest";
	if (scrollTop > gridThreshold + SECTION_TOP_ZONE_PX) return "deep";
	if (
		scrollTop >= gridThreshold - SECTION_REST_TOLERANCE_PX &&
		scrollTop <= gridThreshold + SECTION_TOP_ZONE_PX
	)
		return "top-zone";
	return "hero";
}

/**
 * Momentum decision: project where the gesture is GOING, then fly to the
 * rest nearest the projected endpoint. Fires only for pointer/wheel
 * momentum (never keyboard jumps or programmatic focus scrolls), only
 * after the finger is up (a held drag is never hijacked), and a fling
 * whose projection lands deep past the landing keeps its depth (no
 * yank-back park). Weak projections fall through to decideSnapRest.
 *
 * Reverse guard: a gesture that STARTED deep (origin "deep") never
 * crosses to the hero in the same stream — its upward momentum is
 * captured AT the grid rest instead (velocity absorbed, toolbar stays).
 * Only gestures born at the rest/top zone may fly home.
 */
export function decideBoundaryFlight(input: {
	prevScrollTop: number;
	scrollTop: number;
	velocityPxS: number;
	gridThreshold: number;
	pointerDown: boolean;
	modality: "touch" | "wheel" | "keyboard" | "none";
	flightActive: boolean;
	gestureOrigin: GestureOrigin;
}): SectionFlightTarget {
	if (input.flightActive || input.pointerDown) return "native";
	// Momentum projection is a TOUCH-momentum decision. Wheel/trackpad
	// intent is the accumulator's job (notch bursts, corridor-gated);
	// feeding wheel velocity here would fake flings out of discrete
	// notch jumps and capture from deep where the wheel should just roll.
	if (input.modality !== "touch") return "native";
	const mid = input.gridThreshold / 2;
	const projected = input.scrollTop + projectMomentum(input.velocityPxS);
	if (input.velocityPxS >= SECTION_FLING_VELOCITY_PX_S) {
		// Forward eligibility needs the projection inside the corridor:
		// a hero-side fling that projects deep past the landing keeps it.
		if (
			input.scrollTop < input.gridThreshold &&
			projected >= mid &&
			projected <= input.gridThreshold + SECTION_CORRIDOR_DEPTH_PX
		) {
			return "grid";
		}
		return "native";
	}
	if (input.velocityPxS <= -SECTION_FLING_VELOCITY_PX_S) {
		if (input.gestureOrigin === "deep") {
			// Capture only when momentum actually reaches the rest zone;
			// a projection dying deep in the list stays native mid-list.
			if (projected <= input.gridThreshold) return "capture-grid";
			return "native";
		}
		if (projected < mid && input.scrollTop > 0) return "hero";
		return "native";
	}
	return "native";
}

/**
 * Nearest-rest snap for a gesture that died between the sections (weak
 * fling, slow drag release): never park mid-hero — the half-void between
 * rests has no content to read. Deep in the grid (past the reverse zone)
 * and already-standing rests are left alone (null = stay native). A
 * deep-born gesture that died past the grid rest still captures to it —
 * the same stream never crosses to the hero.
 */
export function decideSnapRest(input: {
	scrollTop: number;
	gridThreshold: number;
	gestureOrigin?: GestureOrigin;
}): SectionFlightTarget {
	const { scrollTop, gridThreshold, gestureOrigin } = input;
	if (scrollTop <= SECTION_REST_TOLERANCE_PX) return "native";
	// Content zone: parked past the landing rest is the user's position —
	// release, quietude, and momentum decay NEVER pull it back. (With a
	// one-row folder the max scroll sits ~100–200px past the landing:
	// everything is content, and it must stay parked there indefinitely.)
	// Capture-on-arrival is the momentum decision's job, not settle's.
	if (scrollTop > gridThreshold + SECTION_REST_TOLERANCE_PX) return "native";
	if (Math.abs(scrollTop - gridThreshold) <= SECTION_REST_TOLERANCE_PX)
		return "native";
	// Transit zone only (between the rests): snap to the nearest rest,
	// with deep-born gestures capturing at the grid rest.
	if (gestureOrigin === "deep") return "capture-grid";
	return scrollTop < gridThreshold / 2 ? "hero" : "grid";
}

/** Landing scrollTop for a flight direction (hero parks at the very top). */
export function sectionFlightTarget(
	direction: SectionFlightDirection,
	gridThreshold: number,
): number {
	return direction === "to-grid" ? Math.max(0, gridThreshold) : 0;
}
