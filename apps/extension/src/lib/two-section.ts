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

import { BREAKPOINTS } from "@ktab/ui/lib/breakpoints";

/** App toolbar height (h-14) the grid section parks its top edge below. */
export const TWO_SECTION_TOOLBAR_HEIGHT_PX = 56;

/**
 * Two-section compact presentation covers phone through tablet widths
 * (including the 768–1024 tablet band), reusing the mobile stuck-search
 * layout without moving the global compact breakpoint. Desktop two-section
 * (>1024) keeps its own presentation; classic is never affected.
 */
export const TWO_SECTION_COMPACT_MAX_WIDTH_PX = BREAKPOINTS.desktop;

export function usesCompactTwoSection(input: {
	twoSectionLayout: boolean;
	viewportWidth: number;
}): boolean {
	return (
		input.twoSectionLayout &&
		input.viewportWidth <= TWO_SECTION_COMPACT_MAX_WIDTH_PX
	);
}

/**
 * Effective two-section mode: on phone/tablet viewports (≤1024, the
 * compact-viewport signal) the mode is always on — it IS the
 * mobile/tablet home — regardless of the saved preference, which stays
 * untouched for desktop widths. Resizing across the step re-derives
 * instantly; a saved "classic" never produces classic layout on a
 * compact viewport.
 */
export function effectiveTwoSectionLayout(input: {
	setting: boolean;
	compactViewport: boolean;
}): boolean {
	return input.setting || input.compactViewport;
}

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
/**
 * Desktop parked-search exit travel (px): the parked bar (top at the
 * 46px pill bottom + 44px gap = 90, height 56, bottom at 146) rides up
 * with the scroll from the grid rest until its bottom meets the toolbar
 * bottom (56) — exactly 90px of travel — and only then hands off to the
 * compact Search segment beside Settings. Mirrors the
 * `--speed-dial-desktop-stuck-top` token geometry.
 */
export const SECTION_DESKTOP_SEARCH_EXIT_PX = 90;

/**
 * Desktop two-section handoff: the parked search stays visible, riding
 * up under the toolbar, until the grid has scrolled one exit travel past
 * its rest — the geometric swap point where the parked bar's bottom
 * meets the toolbar's bottom. No tolerance band: the return crossing
 * restores at the same point.
 */
export function desktopSearchHandoffScrollTop(gridThreshold: number): number {
	return gridThreshold + SECTION_DESKTOP_SEARCH_EXIT_PX;
}

export function navbarEntranceVisible(input: {
	enabled: boolean;
	compactViewport: boolean;
	searchStuck: boolean;
	gridSectionActive: boolean;
	flightDirection: "to-grid" | "to-hero" | null;
}): boolean {
	if (!input.enabled) return true;
	if (input.compactViewport)
		return input.searchStuck || input.gridSectionActive;
	// Desktop keeps the flight-direction entrance, but the navbar must stay
	// with a stuck search bar parked right below it — including on the way
	// home, until the bar unsticks back into the hero flow.
	if (input.flightDirection)
		return input.flightDirection === "to-grid" || input.searchStuck;
	return input.searchStuck || input.gridSectionActive;
}

/**
 * Compact two-section grid clearance (px): the grid section lands this far
 * higher in the scroll range so the first row clears the stuck search bar +
 * pill lane without translating the pager stage. Mirrors the
 * `--speed-dial-mobile-stuck-drop` token (8px chrome + 56px bar + 4px air).
 * The hero peek and the rest geometry stay identical; only the scroll-to-
 * visual mapping changes: the grid now moves rigidly 1:1 with scroll from
 * the very first pixel (no scroll-linked JS transform that can lag a
 * compositor frame and snap back during a long main-thread frame).
 */
export const COMPACT_GRID_CLEARANCE_PX = 68;

/** Scroll offset that puts the grid section's top right below the toolbar. */
export function gridSectionScrollTop(input: {
	gridOffsetTop: number;
	toolbarHeightPx?: number;
	compact?: boolean;
}): number {
	const toolbar = input.toolbarHeightPx ?? TWO_SECTION_TOOLBAR_HEIGHT_PX;
	const clearance = input.compact ? COMPACT_GRID_CLEARANCE_PX : 0;
	return Math.max(0, input.gridOffsetTop - toolbar - clearance);
}

/**
 * Boundary tolerance (px) for grid-section compares: scrollTop is
 * quantized to device pixels, so the physical rest can sit up to half a
 * device pixel (≤0.5 CSS px) below the integer layout threshold
 * (measured on device: target 655 lands as scrollTop 654.857). Without
 * this the landed state reads as still-hero until the next nudge.
 */
export const SECTION_GRID_BOUNDARY_TOLERANCE_PX = 0.5;

/** True once the scroller has carried the grid top up to the toolbar. */
export function hasReachedGridSection(input: {
	scrollTop: number;
	gridOffsetTop: number;
	toolbarHeightPx?: number;
	compact?: boolean;
}): boolean {
	return (
		input.scrollTop + SECTION_GRID_BOUNDARY_TOLERANCE_PX >=
		gridSectionScrollTop({
			gridOffsetTop: input.gridOffsetTop,
			toolbarHeightPx: input.toolbarHeightPx,
			compact: input.compact,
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
export type SectionFlightTarget = "hero" | "grid" | "capture-grid" | "native";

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
	return (
		velocityPxS !== undefined &&
		Math.abs(velocityPxS) >= SECTION_FLICK_VELOCITY_PX_S
	);
}

/**
 * Native-momentum velocity (px/s): at/above it the compositor's own fling
 * owns the traversal and JS must not intercept mid-flight (device-measured
 * on Galaxy: per-frame spring/scrollTop writes during a strong flick fight
 * the native momentum and paint as stutter steps and velocity collapses;
 * slow drags never reach it and keep the assisted landing). The momentum
 * projection at this speed (~750px) already overshoots a typical
 * hero→grid distance, so the native fling reaches the landing on its own;
 * the compact clamp edge (data-grid-clamped) stops it exactly at the rest,
 * and hero landings stop at scrollTop 0. Below it the landing springs
 * take over as before.
 */
export const SECTION_NATIVE_VELOCITY_PX_S = 1500;

export function isNativeMomentumVelocity(
	velocityPxS: number | undefined,
): boolean {
	return (
		velocityPxS !== undefined &&
		Math.abs(velocityPxS) >= SECTION_NATIVE_VELOCITY_PX_S
	);
}

/**
 * Momentum overshoot (px) past the grid rest beyond which a deep-born
 * flick cannot be left to decay into a settle capture: momentum that
 * weak crosses the rest still moving and paints past it (quick links
 * visible) before any settle decision can fire (measured on device:
 * 185px of painted overshoot on a strong deep flick, ~46px on a
 * moderate one, then a spring return). Past this overshoot a predictive
 * capture flight engages BEFORE the crossing instead. The corridor is
 * small because the lead must also cover moderate velocities whose
 * post-release boundary capture fires after the compositor has already
 * painted past the rest.
 */
export const SECTION_CAPTURE_OVERSHOOT_PX = 24;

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
 * Gesture origin once a crossing has landed: the gesture is spent, so it no
 * longer owes a crossing. Keeping the stale "hero" origin after landing on
 * the grid let a layout observer (the compact landing clamp releasing the
 * grid box) re-enter the capture fold at rest and launch a zero-distance
 * flight on every gate decay.
 */
export function landedGestureOrigin(
	direction: SectionFlightDirection,
): GestureOrigin {
	return direction === "to-grid" ? "grid-rest" : "hero";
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
	/**
	 * The gesture gate is shut (compact two-section): the gesture that
	 * crossed already spent itself landing on the rest. Its leftover
	 * momentum — including the scrollTop correction dy the landing write
	 * itself produces — must never launch a fresh flight (a device trace
	 * showed exactly that misread as a reverse fling and retargeting the
	 * landed flight back toward the hero for a frame). New gestures
	 * reopen the gate (contact / wheel quiet) and decide normally.
	 */
	gateShut?: boolean;
	/**
	 * Compact native carry (velocity handedness): at native-momentum
	 * speeds the compositor fling owns the traversal and no decision here
	 * may launch a spring takeover mid-flight — the landing is guarded by
	 * the clamp edge / range ends, and decay-time settle decisions assist
	 * only once the velocity has died below the threshold.
	 */
	nativeCarry?: boolean;
}): SectionFlightTarget {
	if (input.flightActive || input.pointerDown || input.gateShut)
		return "native";
	// Momentum projection is a TOUCH-momentum decision. Wheel/trackpad
	// intent is the accumulator's job (notch bursts, corridor-gated);
	// feeding wheel velocity here would fake flings out of discrete
	// notch jumps and capture from deep where the wheel should just roll.
	if (input.modality !== "touch") return "native";
	const mid = input.gridThreshold / 2;
	const projected = input.scrollTop + projectMomentum(input.velocityPxS);
	const nativeSpeed =
		input.nativeCarry === true &&
		isNativeMomentumVelocity(input.velocityPxS);
	if (input.velocityPxS >= SECTION_FLING_VELOCITY_PX_S) {
		// Native carry: the fling itself reaches the clamp-guarded landing;
		// a spring takeover mid-traversal is the fast-scroll stutter.
		if (nativeSpeed) return "native";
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
			// Compact (nativeCarry): deep-return capture is owned by the
			// predictive capture lead at EVERY momentum speed — it
			// presents via scrollTop without the overflow lock, so the
			// lock's commit lag (measured: 7px painted past the rest on a
			// released moderate drag) can never paint before the pin.
			// This boundary path is the crossing-style flight used at
			// native carry speeds and painted the overshoot-and-return.
			if (input.nativeCarry === true) return "native";
			if (nativeSpeed) return "native";
			// Capture only when momentum actually reaches the rest zone;
			// a projection dying deep in the list stays native mid-list.
			if (projected <= input.gridThreshold) return "capture-grid";
			return "native";
		}
		// Native carry home only when the momentum truly reaches the top
		// (range end = hero rest); a projection dying mid-hero stays for
		// the decay settle to spring the rest of the way.
		if (nativeSpeed && projected <= 0) return "native";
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

/**
 * Composited stage translate (px) for a presented offset. The scroller stays
 * at `stageScrollTop`, so the stage's translate composes against the live
 * offset and the visual position is always exactly `presented`; landing
 * clears the translate while writing `presented` to scrollTop, leaving the
 * row at the identical pixel (continuity by construction).
 */
export function flightStageOffset(input: {
	stageScrollTop: number;
	presented: number;
}): number {
	return input.stageScrollTop - input.presented;
}

/** Landing edge clamp: a presented offset never passes its rest. */
export function clampPresented(value: number, target: number): number {
	return target > 0 ? Math.min(value, target) : Math.max(value, target);
}

/**
 * Monotone presentation clamp: clamp to the landing edge and never paint
 * backwards relative to the previous presented frame. The approach side
 * comes from the previous presented offset, not the target's sign: from
 * below (hero→grid flights) the presented offset never passes the target
 * downward; from above (hero landings and deep capture flights seeding
 * above the rest) it never passes the target upward — the from-above
 * branch is what lets a capture spring ease down onto the rest instead
 * of painting the rest instantly.
 */
export function clampMonotonePresented(
	value: number,
	target: number,
	prev: number | null,
): number {
	if (prev === null) return clampPresented(value, target);
	if (prev > target) {
		return Math.min(Math.max(value, target), prev);
	}
	const clamped = clampPresented(value, target);
	return Math.max(clamped, Math.min(prev, target));
}

export interface SectionSpringParams {
	stiffness: number;
	damping: number;
	mass: number;
}

export interface SectionSpringState {
	position: number;
	velocity: number;
}

/**
 * Largest integration step (ms) consumed in one presented frame. A long
 * main-thread frame (e.g. the stuck-flip raster) must never teleport the
 * spring forward by the whole wall-clock gap: the travel advances at most
 * one panel frame per presented frame, so the painted curve stays
 * continuous even while a frame is late.
 */
export const SECTION_SPRING_MAX_STEP_MS = 20;

/** One spring integration step (sub-stepped semi-implicit Euler). */
export function stepSectionSpring(
	state: SectionSpringState,
	target: number,
	dtMs: number,
	params: SectionSpringParams,
): SectionSpringState {
	const dt = Math.min(Math.max(dtMs, 0), SECTION_SPRING_MAX_STEP_MS);
	if (dt <= 0) return state;
	const subSteps = Math.max(1, Math.ceil(dt / 4));
	const h = dt / 1000 / subSteps;
	let { position, velocity } = state;
	for (let i = 0; i < subSteps; i += 1) {
		const acceleration =
			(-params.stiffness * (position - target) - params.damping * velocity) /
			params.mass;
		velocity += acceleration * h;
		position += velocity * h;
	}
	return { position, velocity };
}

/** The spring has settled into its rest (parks without painted overshoot). */
export function isSectionSpringSettled(
	state: SectionSpringState,
	target: number,
): boolean {
	return (
		Math.abs(target - state.position) <= 0.5 && Math.abs(state.velocity) <= 20
	);
}

/** Landing scrollTop for a flight direction (hero parks at the very top). */
export function sectionFlightTarget(
	direction: SectionFlightDirection,
	gridThreshold: number,
): number {
	return direction === "to-grid" ? Math.max(0, gridThreshold) : 0;
}

// ── Gesture gate ────────────────────────────────────────────────────────
//
// A section crossing CONSUMES its gesture. The spring only owns the travel
// up to the landing; a phone's momentum keeps streaming scroll deltas of
// its own after the finger lifts, and those deltas are the same gesture —
// left alone they carry the grid's own offset past the landing, so one
// flick both changes section and scrolls the items. João's contract is
// "the first scroll only changes section, never the items; a second
// scroll is what moves them".
//
// So the gate shuts when a crossing flight launches and stays shut while
// the spring travels and after it lands: every delta in between is pinned
// back to the landing. The pin is only OWED by a gesture born in the hero
// (decideGateCrossing) — a gesture born at the grid rest is the SECOND
// gesture and scrolls the items natively. The gate reopens on the next
// contact (pointerdown / touchstart), which is by definition a NEW gesture
// — or, with no contact at all (wheel) / once the spent gesture's momentum
// has gone quiet, through shouldOpenGateAfterDecay / shouldOpenGateForWheel.
// Contact release alone does not reopen it: momentum outlives the finger
// and belongs to the gesture that already spent itself.

/** Drift below this is sub-pixel noise, not a swallowed delta. */
export const SECTION_GATE_TOLERANCE_PX = 0.5;
/**
 * Quiet after contact release + landing before the gate opens on its own.
 * The spent gesture's inertia is swallowed for at least this long; a new
 * contact opens the gate sooner, because it is a different gesture.
 */
export const SECTION_GATE_DECAY_MS = 240;

export interface SectionGestureGate {
	/** The current gesture already spent itself on a section crossing. */
	shut: boolean;
	/** Where the pin holds the scroller while the gate is shut. */
	landing: number;
	/** Which way the crossing travels (overshoot is past `landing` that way). */
	direction: SectionFlightDirection;
	/** The crossing spring is still writing scrollTop toward the landing. */
	flying: boolean;
	/** The gesture that closed the gate still has a finger down. */
	contactActive: boolean;
}

export const SECTION_GATE_OPEN: SectionGestureGate = {
	shut: false,
	landing: 0,
	direction: "to-grid",
	flying: false,
	contactActive: false,
};

/** A crossing to `landing` closes the gate for the rest of this gesture. */
export function closeSectionGate(input: {
	landing: number;
	direction: SectionFlightDirection;
	flying?: boolean;
	contactActive?: boolean;
}): SectionGestureGate {
	return {
		shut: true,
		landing: input.landing,
		direction: input.direction,
		flying: input.flying ?? true,
		contactActive: input.contactActive ?? false,
	};
}

/** The spring finished: the pin takes over from the flight. Still shut. */
export function landSectionGate(gate: SectionGestureGate): SectionGestureGate {
	if (!gate.shut || !gate.flying) return gate;
	return { ...gate, flying: false };
}

/** The finger lifted/cancelled: the gesture ended, its momentum may not. */
export function releaseSectionGateContact(
	gate: SectionGestureGate,
): SectionGestureGate {
	if (!gate.contactActive) return gate;
	return { ...gate, contactActive: false };
}

/** A new contact owns scroll again (also cancels a crossing mid-air). */
export function openSectionGate(): SectionGestureGate {
	return SECTION_GATE_OPEN;
}

/**
 * What the pin must write this frame, or null when nothing is being
 * swallowed.
 *
 * While the spring flies the pin only stops an overshoot PAST the landing
 * along the crossing direction — the spring itself owns the travel toward
 * it. Once landed, the gesture is spent: any offset away from the landing
 * (both directions) is that gesture's leftover delta or momentum and is
 * written back, so the grid's own offset stays at exactly 0 until a new
 * gesture opens the gate. Once the gate is open this returns null and the
 * next gesture's deltas pass untouched.
 */
export function gateScrollPin(
	gate: SectionGestureGate,
	scrollTop: number,
): number | null {
	if (!gate.shut) return null;
	if (gate.flying) {
		const past =
			gate.direction === "to-grid"
				? scrollTop - gate.landing
				: gate.landing - scrollTop;
		return past > SECTION_GATE_TOLERANCE_PX ? gate.landing : null;
	}
	return Math.abs(scrollTop - gate.landing) > SECTION_GATE_TOLERANCE_PX
		? gate.landing
		: null;
}

/**
 * Quiet decay for touch/drag crossings: the gate opens on its own only
 * after the consuming gesture ended (contact released), the spring landed
 * and the stream has been quiet for the decay window. Momentum from the
 * boundary gesture is swallowed for that whole span.
 */
export function shouldOpenGateAfterDecay(input: {
	gate: SectionGestureGate;
	quietMs: number;
}): boolean {
	const { gate } = input;
	if (!gate.shut || gate.flying || gate.contactActive) return false;
	return input.quietMs >= SECTION_GATE_DECAY_MS;
}

/**
 * A wheel stream that arrives after the crossing is over is a NEW gesture
 * (there is no contact to announce it): the gate reopens once the previous
 * stream has gone quiet for a full intent window.
 */
export function shouldOpenGateForWheel(input: {
	gate: SectionGestureGate;
	quietMs: number;
}): boolean {
	if (!input.gate.shut || input.gate.flying || input.gate.contactActive)
		return false;
	return input.quietMs > SECTION_WHEEL_WINDOW_MS;
}

/**
 * The crossing the gate owes this frame, if any.
 *
 * decideBoundaryFlight/decideSnapRest decide between rests, and by design
 * let a hard flick keep its depth. A spent gesture may not: once a gesture
 * born in the hero crosses INTO the grid section, no delta of that gesture
 * scrolls the items — the landing is the only place it can stop.
 *
 * So one frame decides the whole crossing, at the first moment the page is
 * inside the grid: a hard flick is caught while it is still short of the
 * landing (the flight launches from the hero side), and a drag that was
 * already carrying too much speed to stop is folded back onto the rest.
 * Nothing is left for a later frame to "continue", which is what let the
 * momentum outrun the spring before.
 *
 * Only a gesture born in the hero owes a crossing. A gesture born at the
 * rest or inside the grid (grid-rest / top-zone / deep) is the SECOND
 * gesture — it scrolls the items natively and must never be swallowed into
 * another landing flight.
 */
export function decideGateCrossing(input: {
	gate: SectionGestureGate;
	scrollTop: number;
	gridThreshold: number;
	gestureOrigin: GestureOrigin;
}): SectionFlightTarget {
	if (input.gate.shut) return "native";
	if (input.gestureOrigin !== "hero") return "native";
	const { scrollTop, gridThreshold } = input;
	// Unblocked speed covers more than the client height: the flight could
	// only chase it and land behind the items. Fold it back to the rest.
	if (scrollTop > gridThreshold + SECTION_CORRIDOR_DEPTH_PX)
		return "capture-grid";
	if (scrollTop + SECTION_GRID_BOUNDARY_TOLERANCE_PX >= gridThreshold)
		return "grid";
	return "native";
}

/**
 * Predictive crossing lead: how long before the native offset reaches the
 * landing a hero-born gesture moving to-grid must hand over to the flight.
 *
 * The fold at the landing (decideGateCrossing / the synchronous scroll-event
 * fold) runs on the main thread, but a phone paints touch and momentum
 * offsets on the compositor AHEAD of the scroll events that feed it — so
 * the frames between crossing the landing and the fold paint the grid past
 * its rest, into the items, and the fold then snaps it back: the visible
 * overshoot-and-return at the landing. Launching the flight this lead
 * window early keeps every painted frame short of the landing: the
 * overflow lock engages and the clamped stage owns the presentation while
 * the compositor offset is still below the rest, so the grid only ever
 * appears at its exact position. 100ms covers the decision lag plus the
 * lock's commit lag (on device the fling dies ~25-50ms after the lock
 * request, travelling tens of px meanwhile — the spring must still be
 * short of the landing when it dies); the 300px cap keeps the takeover
 * handoff close to the landing at extreme flick velocities (the spring
 * is seeded with the gesture velocity, so the remaining travel is a
 * few frames).
 */
export const SECTION_CROSSING_LEAD_MS = 100;
/** Lead distance cap (px) at extreme velocities. */
export const SECTION_CROSSING_LEAD_MAX_PX = 300;

export function crossingLeadPx(
	velocityPxS: number,
	leadMs: number = SECTION_CROSSING_LEAD_MS,
	maxPx: number = SECTION_CROSSING_LEAD_MAX_PX,
): number {
	return Math.min(
		maxPx,
		Math.max(0, (velocityPxS * leadMs) / 1000),
	);
}

/**
 * Capture-lead window: longer and deeper than the crossing lead because
 * the capture takeoff commits an overflow lock + stage promotion on a
 * deep tree (device-measured ~80ms style/layout stall), and momentum at
 * native speeds would otherwise paint far past the rest before the lock
 * commits. 180ms of travel (≤700px) at the measured velocity puts the
 * takeover point beyond the stall distance.
 *
 * Rework 9 measured the deeper failure on a long folder: a ~108ms
 * main-thread stall during the approach let the compositor drift
 * ~490px while no decision could run — engagement must therefore sit
 * beyond velocity × worst observed stall, not merely beyond the
 * takeoff commit. 320ms (≤1100px) at the measured velocity covers the
 * measured stall drift with margin at every fling speed.
 */
export const SECTION_CAPTURE_LEAD_MS = 320;
/** Capture lead distance cap (px) at extreme velocities. */
export const SECTION_CAPTURE_LEAD_MAX_PX = 1100;

/**
 * The predictive twin of decideGateCrossing: same debt (hero-born gestures
 * only, open gate), owed EARLY — when the gesture's current velocity
 * carries the offset across the landing inside the lead window. At or past
 * the landing the fold owns the decision; slow approaches never lead
 * (their per-frame travel past the landing is sub-pixel and the fold
 * catches them invisibly).
 */
export function decideLeadCrossing(input: {
	gate: SectionGestureGate;
	scrollTop: number;
	gridThreshold: number;
	velocityPxS: number;
	gestureOrigin: GestureOrigin;
	/**
	 * Compact native carry: at native-momentum speeds the lead must NOT
	 * take over — the compositor fling reaches the clamp edge on its own
	 * and the landing gate closes there with zero JS in between.
	 */
	nativeCarry?: boolean;
}): SectionFlightTarget {
	if (input.gate.shut) return "native";
	if (input.gestureOrigin !== "hero") return "native";
	const { scrollTop, gridThreshold, velocityPxS } = input;
	if (velocityPxS <= 0) return "native";
	if (
		input.nativeCarry === true &&
		isNativeMomentumVelocity(velocityPxS)
	)
		return "native";
	if (scrollTop >= gridThreshold) return "native";
	return scrollTop + crossingLeadPx(velocityPxS) >= gridThreshold
		? "grid"
		: "native";
}

/**
 * Predictive capture lead for a deep-born flick returning to the grid
 * rest: the mirror of decideLeadCrossing for gestures that must stop AT
 * the rest from deep in the list. Momentum alone cannot stop there (no
 * range edge guards the rest from above), and a settle/boundary capture
 * engages only after the compositor has painted past the rest (measured:
 * 185px overshoot on a strong deep flick, ~46px on a moderate one —
 * quick links flash, then the spring returns). So when a deep-born
 * gesture moves at fling velocity AND its projection overshoots the
 * rest by more than the capture corridor, the capture spring takes over
 * BEFORE the crossing — seeded with the measured velocity, it eases
 * down onto the rest from above (see clampMonotonePresented) and never
 * paints past it. This applies at every momentum speed, not only native
 * speed: moderate velocities are exactly where post-release boundary
 * capture fires late. Rest/top-zone gestures never capture (they may
 * go home); sub-fling drags are held by the synchronous scroll fold.
 */
export function decideCaptureLead(input: {
	gate: SectionGestureGate;
	scrollTop: number;
	gridThreshold: number;
	velocityPxS: number;
	gestureOrigin: GestureOrigin;
	/**
	 * Finger still down (rework 11): a held drag/creep is NEVER
	 * intercepted by a predictive spring. While contact is active the
	 * finger owns the presentation 1:1; the synchronous deep fold stops
	 * the stream at the rest when it reaches the edge, and a fresh
	 * gesture from the rest may cross home. The capture lead exists for
	 * post-release momentum (the compositor fling / decay the finger no
	 * longer drives) — engaging it mid-drag pulled the row to the rest
	 * ahead of the finger ("puxão") and fought native touchmove writes
	 * on moderate drags (device frames: y 841→587 in one frame while
	 * the finger was still dragging).
	 */
	pointerDown: boolean;
}): SectionFlightTarget {
	if (input.gate.shut) return "native";
	if (input.pointerDown) return "native";
	if (input.gestureOrigin !== "deep") return "native";
	const { scrollTop, gridThreshold, velocityPxS } = input;
	if (velocityPxS > -SECTION_FLING_VELOCITY_PX_S) return "native";
	if (scrollTop <= gridThreshold) return "native";
	const projected = scrollTop + projectMomentum(velocityPxS);
	if (projected >= gridThreshold - SECTION_CAPTURE_OVERSHOOT_PX)
		return "native";
	// Within the lead window of the crossing (travel toward smaller
	// scrollTop): engage before the offset reaches the rest. The capture
	// window is deeper than the crossing lead (see SECTION_CAPTURE_LEAD_MS).
	return scrollTop -
		crossingLeadPx(
			-velocityPxS,
			SECTION_CAPTURE_LEAD_MS,
			SECTION_CAPTURE_LEAD_MAX_PX,
		) <=
		gridThreshold
		? "capture-grid"
		: "native";
}

// ── Section entrance poses ──────────────────────────────────────────────

/**
 * Grid-section entrance pose. Compact two-section is the exception: the
 * grid lands with the section travel and must appear in its final pose on
 * the very frame the section swaps — no translate, scale, stagger or
 * spring. Desktop two-section and every classic layout keep the existing
 * rise-in / exit retrace.
 */
export function sectionGridEntrance(input: {
	twoSectionLayout: boolean;
	compactViewport: boolean;
	gridEngaged: boolean;
}): {
	transform: string;
	opacity: number;
	transition: "none" | "enter" | "exit";
} {
	if (input.twoSectionLayout && input.compactViewport) {
		return { transform: "translateY(0%)", opacity: 1, transition: "none" };
	}
	return input.gridEngaged
		? { transform: "none", opacity: 1, transition: "enter" }
		: { transform: "translateY(12px)", opacity: 0.7, transition: "exit" };
}

/**
 * The visual section state applied directly to the frame's data-* attributes.
 *
 * During a flight the React state lags (it syncs after the visual landing),
 * so the compositor answers to these attributes instead: the toolbar enters
 * or exits with the travel, the hero dims, and the grid entrance pose keys
 * off the same derived navbar visibility. At rest (no flight direction) the
 * result is exactly the logical state React renders after the sync, which
 * is what makes the landing handoff attribute-for-attribute invisible.
 */
export function sectionVisualState(input: {
	enabled: boolean;
	compactViewport: boolean;
	searchStuck: boolean;
	gridSectionActive: boolean;
	flightDirection: SectionFlightDirection | null;
}): {
	flying: boolean;
	navbarVisible: boolean;
	gridEngaged: boolean;
	heroDim: boolean;
	gridSection: "grid" | "hero" | null;
} {
	const flying = input.enabled && input.flightDirection !== null;
	const navbarVisible = navbarEntranceVisible(input);
	return {
		flying,
		navbarVisible,
		gridEngaged: navbarVisible,
		heroDim: input.enabled && navbarVisible,
		gridSection: input.enabled
			? input.gridSectionActive
				? "grid"
				: "hero"
			: null,
	};
}
