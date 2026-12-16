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
}): SectionFlightDirection | null {
	if (input.flightActive || input.pointerDown) return null;
	if (input.modality !== "touch" && input.modality !== "wheel") return null;
	const mid = input.gridThreshold / 2;
	const projected = input.scrollTop + projectMomentum(input.velocityPxS);
	if (input.velocityPxS >= SECTION_FLING_VELOCITY_PX_S) {
		if (
			input.scrollTop < input.gridThreshold &&
			projected >= mid &&
			projected <= input.gridThreshold + SECTION_PARK_TOLERANCE_PX
		) {
			return "to-grid";
		}
		return null;
	}
	if (input.velocityPxS <= -SECTION_FLING_VELOCITY_PX_S) {
		if (input.gestureOrigin === "deep") {
			// Capture at the grid rest once momentum reaches its zone.
			if (input.scrollTop <= input.gridThreshold + SECTION_REVERSE_ZONE_PX)
				return "to-grid";
			return null;
		}
		if (projected < mid && input.scrollTop > 0) return "to-hero";
		return null;
	}
	return null;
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
}): SectionFlightDirection | null {
	const { scrollTop, gridThreshold, gestureOrigin } = input;
	if (scrollTop <= 4) return null;
	if (scrollTop >= gridThreshold + SECTION_REVERSE_ZONE_PX) return null;
	if (Math.abs(scrollTop - gridThreshold) <= SECTION_REST_TOLERANCE_PX)
		return null;
	if (gestureOrigin === "deep") return "to-grid";
	return scrollTop < gridThreshold / 2 ? "to-hero" : "to-grid";
}

// ── Scroll-linked parallax (presentation progress between the rests) ────

/** Hero items lag the scroll by this much across the full trip. */
export const SECTION_PARALLAX_HERO_LAG_PX = 24;
/** Grid items trail this far below their rest position at p=0. */
export const SECTION_PARALLAX_GRID_RISE_PX = 24;
/** Exiting-section item scale floor (never below 0.95). */
export const SECTION_PARALLAX_EXIT_SCALE = 0.96;
/** Entering-section item scale at p=0. */
export const SECTION_PARALLAX_ENTER_SCALE = 0.97;
/** Hero items' parallax opacity floor (the section dim composes on top). */
export const SECTION_PARALLAX_HERO_OPACITY = 0.85;

/**
 * Item pose at presentation progress p (0 = hero rest, 1 = grid rest).
 * Pure and symmetric: p retraces the same values on the way back.
 * Hero items lag + shrink + fade a step; grid items rise, grow from
 * 0.97 and fade in. Callers write these as direct element transforms.
 */
export function parallaxPose(input: {
	progress: number;
	section: "hero" | "grid";
}): { translateY: number; scale: number; opacity: number } {
	const p = Math.min(1, Math.max(0, input.progress));
	if (input.section === "hero") {
		return {
			translateY: p * SECTION_PARALLAX_HERO_LAG_PX,
			scale: 1 - (1 - SECTION_PARALLAX_EXIT_SCALE) * p,
			opacity: 1 - (1 - SECTION_PARALLAX_HERO_OPACITY) * p,
		};
	}
	return {
		translateY: (1 - p) * SECTION_PARALLAX_GRID_RISE_PX,
		scale:
			SECTION_PARALLAX_ENTER_SCALE +
			(1 - SECTION_PARALLAX_ENTER_SCALE) * p,
		// Region opacity (0.7→1 at takeoff) composes on top; items only
		// need the last step so the peek at p=0 doesn't go muddy.
		opacity: 0.85 + 0.15 * p,
	};
}

/** Landing scrollTop for a flight direction (hero parks at the very top). */
export function sectionFlightTarget(
	direction: SectionFlightDirection,
	gridThreshold: number,
): number {
	return direction === "to-grid" ? Math.max(0, gridThreshold) : 0;
}
