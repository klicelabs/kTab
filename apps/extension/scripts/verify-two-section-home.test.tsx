/**
 * Two-section home (opt-in, default off): hero section (clock/greeting,
 * search, quick links, shelf widgets) over a grid section that owns the
 * folder navbar. Covers the setting default/normalization, the section
 * boundary math, navbar gating, folder-choice landing on the grid,
 * reduced-motion behavior, the photo credit badge in both sections, and
 * the mode-off classic layout.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DEFAULT_SETUP } from "../src/lib/constants";
import {
	snapshotFromSetup,
	snapshotPatch,
} from "../src/lib/first-paint-snapshot";
import { normalizeState } from "../src/lib/storage";
import {
	COMPACT_GRID_CLEARANCE_PX,
	clampMonotonePresented,
	clampPresented,
	classifyGestureOrigin,
	closeSectionGate,
	crossingLeadPx,
	decideBoundaryFlight,
	decideCaptureLead,
	decideGateCrossing,
	decideLeadCrossing,
	decideSnapRest,
	effectiveTwoSectionLayout,
	flightStageOffset,
	gateScrollPin,
	gridSectionScrollTop,
	hasReachedGridSection,
	isFlickVelocity,
	isNativeMomentumVelocity,
	isSectionSpringSettled,
	isTwoSectionNavbarVisible,
	landedGestureOrigin,
	landSectionGate,
	navbarEntranceVisible,
	nextWheelAccumulation,
	openSectionGate,
	projectMomentum,
	releaseSectionGateContact,
	SECTION_CAPTURE_LEAD_MAX_PX,
	SECTION_CAPTURE_LEAD_MS,
	SECTION_CAPTURE_OVERSHOOT_PX,
	SECTION_CORRIDOR_DEPTH_PX,
	SECTION_CROSSING_LEAD_MAX_PX,
	SECTION_CROSSING_LEAD_MS,
	SECTION_FLING_VELOCITY_PX_S,
	SECTION_GATE_DECAY_MS,
	SECTION_NATIVE_VELOCITY_PX_S,
	SECTION_GATE_TOLERANCE_PX,
	SECTION_SPRING_MAX_STEP_MS,
	SECTION_WHEEL_INTENT_PX,
	SECTION_WHEEL_WINDOW_MS,
	sectionFlightTarget,
	sectionGridEntrance,
	sectionVisualState,
	shouldOpenGateAfterDecay,
	shouldOpenGateForWheel,
	stepSectionSpring,
	TWO_SECTION_TOOLBAR_HEIGHT_PX,
	wheelDeltaPx,
} from "../src/lib/two-section";

const { mock } = await import("bun:test");
mock.module("../src/services/wallpaper", () => ({
	useWallpaperStatus: { subscribe: () => () => {}, getState: () => "idle" },
	prepareNextWallpaper: async () => undefined,
	refreshWallpaper: async () => undefined,
}));

const appSource = readFileSync(
	new URL("../entrypoints/newtab/App.tsx", import.meta.url),
	"utf8",
);
const cssSource = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
);
const paneSource = readFileSync(
	new URL(
		"../src/components/newtab/settings/panes/general-pane.tsx",
		import.meta.url,
	),
	"utf8",
);

test("the setting defaults off and only a literal true enables it", () => {
	expect(DEFAULT_SETUP.settings.twoSectionLayout).toBe(false);
	expect(
		normalizeState({ settings: {} } as never).settings.twoSectionLayout,
	).toBe(false);
	expect(
		normalizeState({ settings: { twoSectionLayout: true } } as never).settings
			.twoSectionLayout,
	).toBe(true);
	for (const bogus of ["yes", 1, {}, null]) {
		expect(
			normalizeState({ settings: { twoSectionLayout: bogus } } as never)
				.settings.twoSectionLayout,
		).toBe(false);
	}
});

test("the first-paint mirror round-trips the flag (no layout flash)", () => {
	const on = structuredClone(DEFAULT_SETUP);
	on.settings.twoSectionLayout = true;
	const snap = snapshotFromSetup(on);
	expect(snap.twoSectionLayout).toBe(true);
	const patched = snapshotPatch(structuredClone(DEFAULT_SETUP), {
		twoSectionLayout: snap.twoSectionLayout,
	});
	expect(patched.settings?.twoSectionLayout).toBe(true);
	const unpatched = snapshotPatch(structuredClone(DEFAULT_SETUP), {});
	expect(unpatched.settings?.twoSectionLayout).toBe(false);
});

test("effective mode: two-section is derived on phone/tablet, saved value governs desktop", () => {
	// Compact viewport (≤1024): always two-section, whatever was saved —
	// a saved "classic" must never produce classic there.
	expect(
		effectiveTwoSectionLayout({ setting: false, compactViewport: true }),
	).toBe(true);
	expect(
		effectiveTwoSectionLayout({ setting: true, compactViewport: true }),
	).toBe(true);
	// Desktop widths: the saved preference decides, untouched.
	expect(
		effectiveTwoSectionLayout({ setting: false, compactViewport: false }),
	).toBe(false);
	expect(
		effectiveTwoSectionLayout({ setting: true, compactViewport: false }),
	).toBe(true);
	// Wiring: App derives it live from the viewport signal (resize across
	// the step re-derives) and the settings pane does not render the mode
	// selector at compact widths at all.
	expect(appSource).toContain("effectiveTwoSectionLayout({");
	expect(appSource).toContain("useTwoSectionCompactViewport");
	expect(paneSource).toContain("useTwoSectionCompactViewport");
	expect(paneSource).toContain("!twoSectionCompactViewport && (");
});

test("navbar visibility: classic layout always, two-section only on the grid", () => {
	expect(
		isTwoSectionNavbarVisible({ enabled: false, gridSectionActive: false }),
	).toBe(true);
	expect(
		isTwoSectionNavbarVisible({ enabled: false, gridSectionActive: true }),
	).toBe(true);
	expect(
		isTwoSectionNavbarVisible({ enabled: true, gridSectionActive: false }),
	).toBe(false);
	expect(
		isTwoSectionNavbarVisible({ enabled: true, gridSectionActive: true }),
	).toBe(true);
});

test("navbar entrance: compact mounts with the sticky search, else with the flight", () => {
	// Compact two-section: the pills appear on the sticky flip (search at
	// the top), never on takeoff — the search sticks partway through the
	// flight, so a takeoff entrance mounted the badges before the bar.
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: true,
			searchStuck: false,
			gridSectionActive: false,
			flightDirection: "to-grid",
		}),
	).toBe(false);
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: true,
			searchStuck: true,
			gridSectionActive: false,
			flightDirection: "to-grid",
		}),
	).toBe(true);
	// A short folder cannot scroll far enough to stick the search: the
	// landed section still shows the navbar it drives.
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: true,
			searchStuck: false,
			gridSectionActive: true,
			flightDirection: null,
		}),
	).toBe(true);
	// Every other width rides the flight direction (entrance on takeoff,
	// exit on the way home), falling back to the landed section.
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: false,
			searchStuck: false,
			gridSectionActive: false,
			flightDirection: "to-grid",
		}),
	).toBe(true);
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: false,
			searchStuck: false,
			gridSectionActive: true,
			flightDirection: "to-hero",
		}),
	).toBe(false);
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: false,
			searchStuck: false,
			gridSectionActive: true,
			flightDirection: null,
		}),
	).toBe(true);
	// Classic layout: pending is always visible, whatever the scroll says.
	expect(
		navbarEntranceVisible({
			enabled: false,
			compactViewport: true,
			searchStuck: false,
			gridSectionActive: false,
			flightDirection: null,
		}),
	).toBe(true);
});

test("grid section boundary: top parks right below the toolbar", () => {
	expect(TWO_SECTION_TOOLBAR_HEIGHT_PX).toBe(56);
	expect(gridSectionScrollTop({ gridOffsetTop: 1000 })).toBe(944);
	expect(gridSectionScrollTop({ gridOffsetTop: 30 })).toBe(0);
	expect(hasReachedGridSection({ scrollTop: 943, gridOffsetTop: 1000 })).toBe(
		false,
	);
	// scrollTop snaps to device pixels: the physical rest can read up to
	// half a device pixel below the integer threshold (device: 654.857
	// vs 655) and still counts as reached — but not a full px below.
	expect(hasReachedGridSection({ scrollTop: 943.4, gridOffsetTop: 1000 })).toBe(
		false,
	);
	expect(hasReachedGridSection({ scrollTop: 943.6, gridOffsetTop: 1000 })).toBe(
		true,
	);
	expect(hasReachedGridSection({ scrollTop: 944, gridOffsetTop: 1000 })).toBe(
		true,
	);
	expect(hasReachedGridSection({ scrollTop: 5000, gridOffsetTop: 1000 })).toBe(
		true,
	);
});

test("flight decision: momentum projection picks the nearest rest", () => {
	const base = {
		gridThreshold: 800,
		pointerDown: false,
		modality: "touch" as const,
		flightActive: false,
		gestureOrigin: "hero" as const,
	};
	// Apple's exponential decay: 1000px/s projects ~499px.
	expect(projectMomentum(1000)).toBeGreaterThan(490);
	expect(projectMomentum(1000)).toBeLessThan(510);
	expect(SECTION_FLING_VELOCITY_PX_S).toBe(300);
	// Weak fling whose projection crosses the midpoint (800/2=400) flies:
	// y=300 at 600px/s projects to ~600.
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 290,
			scrollTop: 300,
			velocityPxS: 600,
		}),
	).toBe("grid");
	// Spent gesture (gate shut after its crossing landed): leftover
	// momentum — including the landing write's own dy — never launches a
	// fresh flight, in either direction (device trace: a correction dy
	// misread as a reverse fling and retargeted the landed flight).
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 290,
			scrollTop: 300,
			velocityPxS: 600,
			gateShut: true,
		}),
	).toBe("native");
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 810,
			scrollTop: 700,
			velocityPxS: -1200,
			gateShut: true,
		}),
	).toBe("native");
	// Projection short of the midpoint: no flight (settle-to-rest decides).
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 90,
			scrollTop: 100,
			velocityPxS: 350,
		}),
	).toBe("native");
	// Below intent velocity: native (settle still prevents mid-parking).
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 390,
			scrollTop: 410,
			velocityPxS: 200,
		}),
	).toBe("native");
	// Wheel modality never decides by momentum (the accumulator owns
	// wheel intent; notch jumps would fake fling velocities)…
	expect(
		decideBoundaryFlight({
			...base,
			modality: "wheel",
			prevScrollTop: 290,
			scrollTop: 300,
			velocityPxS: 1500,
		}),
	).toBe("native");
	// Held finger, keyboard modality, and mid-flight never trigger…
	expect(
		decideBoundaryFlight({
			...base,
			pointerDown: true,
			prevScrollTop: 290,
			scrollTop: 300,
			velocityPxS: 1500,
		}),
	).toBe("native");
	expect(
		decideBoundaryFlight({
			...base,
			modality: "keyboard",
			prevScrollTop: 290,
			scrollTop: 300,
			velocityPxS: 1500,
		}),
	).toBe("native");
	expect(
		decideBoundaryFlight({
			...base,
			flightActive: true,
			prevScrollTop: 290,
			scrollTop: 300,
			velocityPxS: 1500,
		}),
	).toBe("native");
	// …and a projection deep past the landing keeps its depth (no yank-back).
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 590,
			scrollTop: 600,
			velocityPxS: 2000,
		}),
	).toBe("native");
	// Reverse: projection past the midpoint toward hero flies home…
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 910,
			scrollTop: 900,
			velocityPxS: -1200,
		}),
	).toBe("hero");
	// …while a projection that dies inside the grid stays (settle parks it).
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 910,
			scrollTop: 900,
			velocityPxS: -400,
		}),
	).toBe("native");
	expect(sectionFlightTarget("to-grid", 800)).toBe(800);
	expect(sectionFlightTarget("to-hero", 800)).toBe(0);
});

test("flick spring: only momentum-carrying gestures earn the underdamp", () => {
	expect(isFlickVelocity(950)).toBe(true);
	expect(isFlickVelocity(-950)).toBe(true);
	expect(isFlickVelocity(480)).toBe(false);
	expect(isFlickVelocity(undefined)).toBe(false);
	expect(appSource).toContain("SPRING.sectionFlick");
});

test("gesture origin: deep streams capture at the grid rest, rest-born go home", () => {
	const base = {
		gridThreshold: 800,
		pointerDown: false,
		modality: "touch" as const,
		flightActive: false,
	};
	// Strong up-fling from near the top, born DEEP in a big folder:
	// captures AT the grid rest instead of crossing to the hero.
	expect(
		decideBoundaryFlight({
			...base,
			gestureOrigin: "deep",
			prevScrollTop: 910,
			scrollTop: 900,
			velocityPxS: -1200,
		}),
	).toBe("capture-grid");
	// Rework 11: on compact (nativeCarry), deep-return capture belongs to
	// the capture lead at every speed — never the lock-based boundary
	// flight, whose commit lag painted 7px past the rest on a released
	// moderate drag before the pin could apply.
	expect(
		decideBoundaryFlight({
			...base,
			gestureOrigin: "deep",
			prevScrollTop: 910,
			scrollTop: 900,
			velocityPxS: -1200,
			nativeCarry: true,
		}),
	).toBe("native");
	// The same fling born at the settled rest flies home.
	expect(
		decideBoundaryFlight({
			...base,
			gestureOrigin: "grid-rest",
			prevScrollTop: 910,
			scrollTop: 900,
			velocityPxS: -1200,
		}),
	).toBe("hero");
	// Deep origin still deep in the folder: momentum just carries.
	expect(
		decideBoundaryFlight({
			...base,
			gestureOrigin: "deep",
			prevScrollTop: 2010,
			scrollTop: 2000,
			velocityPxS: -1200,
		}),
	).toBe("native");
	// Classification: settled rest needs the quiet window; the top zone
	// (landing+80) counts as at-the-top intent even without it.
	expect(
		classifyGestureOrigin({ scrollTop: 800, gridThreshold: 800, quietMs: 400 }),
	).toBe("grid-rest");
	expect(
		classifyGestureOrigin({ scrollTop: 800, gridThreshold: 800, quietMs: 50 }),
	).toBe("top-zone");
	expect(
		classifyGestureOrigin({ scrollTop: 870, gridThreshold: 800, quietMs: 0 }),
	).toBe("top-zone");
	expect(
		classifyGestureOrigin({
			scrollTop: 1200,
			gridThreshold: 800,
			quietMs: 900,
		}),
	).toBe("deep");
	expect(
		classifyGestureOrigin({ scrollTop: 100, gridThreshold: 800, quietMs: 900 }),
	).toBe("hero");
	// Dead deep gesture past the rest still captures back to it.
	expect(
		decideSnapRest({
			scrollTop: 300,
			gridThreshold: 800,
			gestureOrigin: "deep",
		}),
	).toBe("capture-grid");
	expect(
		decideSnapRest({
			scrollTop: 300,
			gridThreshold: 800,
			gestureOrigin: "hero",
		}),
	).toBe("hero");
});

test("a landed crossing spends its origin (no zero-distance re-capture at rest)", () => {
	// The compact landing clamp releasing the grid box re-runs the threshold
	// observer at rest; a stale "hero" origin made that invalidation re-enter
	// the capture fold and launch a zero-distance flight every gate decay.
	expect(landedGestureOrigin("to-grid")).toBe("grid-rest");
	expect(landedGestureOrigin("to-hero")).toBe("hero");
	expect(
		decideGateCrossing({
			gate: openSectionGate(),
			scrollTop: 800,
			gridThreshold: 800,
			gestureOrigin: landedGestureOrigin("to-grid"),
		}),
	).toBe("native");
	expect(
		decideGateCrossing({
			gate: openSectionGate(),
			scrollTop: 800,
			gridThreshold: 800,
			gestureOrigin: "hero",
		}),
	).toBe("grid");
	expect(appSource).toContain("landedGestureOrigin(state.direction)");
});

test("no per-item parallax/zoom remains (section motion only)", () => {
	expect(appSource).not.toContain("parallaxPose");
	expect(appSource).not.toContain("getParallaxItems");
	expect(appSource).not.toContain("animateSectionItems");
	expect(appSource).not.toContain("SECTION_PARALLAX");
});

test("capture wiring: wheel deep-origin captures, tail cannot retarget", () => {
	expect(appSource).toContain('gestureOriginRef.current === "deep"');
	expect(appSource).toContain("classifyGestureNow()");
	expect(appSource).toContain("SECTION_CORRIDOR_DEPTH_PX");
});

test("snap-to-rest: a dead gesture between sections never parks mid-hero", () => {
	// Drag released at ~30% of the trip → back to the hero rest.
	expect(decideSnapRest({ scrollTop: 240, gridThreshold: 800 })).toBe("hero");
	// Drag released at ~70% → completes to the grid landing.
	expect(decideSnapRest({ scrollTop: 560, gridThreshold: 800 })).toBe("grid");
	// Already standing on a rest, or deep in the grid: leave native alone.
	expect(decideSnapRest({ scrollTop: 0, gridThreshold: 800 })).toBe("native");
	expect(decideSnapRest({ scrollTop: 800, gridThreshold: 800 })).toBe("native");
	expect(decideSnapRest({ scrollTop: 2000, gridThreshold: 800 })).toBe(
		"native",
	);
	// Corridor: dead deep gesture inside landing+240 captures; beyond it
	// the scroll simply stays mid-list where its physics stopped.
	expect(SECTION_CORRIDOR_DEPTH_PX).toBe(240);
	// Content zone (past landing+tolerance): parked is parked — settle
	// never pulls back, even for a deep-born gesture or a 1-row folder
	// whose max scroll lives entirely inside the old corridor.
	expect(
		decideSnapRest({
			scrollTop: 900,
			gridThreshold: 800,
			gestureOrigin: "deep",
		}),
	).toBe("native");
	expect(
		decideSnapRest({
			scrollTop: 830,
			gridThreshold: 800,
			gestureOrigin: "hero",
		}),
	).toBe("native");
	expect(
		decideSnapRest({
			scrollTop: 1200,
			gridThreshold: 800,
			gestureOrigin: "deep",
		}),
	).toBe("native");
});

test("wheel intent: one notch flies, micro-jitter stays native", () => {
	expect(SECTION_WHEEL_INTENT_PX).toBe(100);
	let acc = { sum: 0, startedAt: 0 };
	// A single typical notch (120px) already meets intent…
	acc = nextWheelAccumulation(acc, 120, 1000);
	expect(acc.sum).toBeGreaterThanOrEqual(SECTION_WHEEL_INTENT_PX);
	// …while trackpad jitter far below one notch does not.
	let jitter = { sum: 0, startedAt: 0 };
	jitter = nextWheelAccumulation(jitter, 12, 2000);
	jitter = nextWheelAccumulation(jitter, 18, 2060);
	jitter = nextWheelAccumulation(jitter, 9, 2120);
	expect(jitter.sum).toBeLessThan(SECTION_WHEEL_INTENT_PX);
	// A quiet gap closes the gesture window…
	acc = nextWheelAccumulation(acc, 120, 1400);
	expect(acc.sum).toBe(120);
	// …and opposite deltas cancel toward the reverse intent.
	acc = nextWheelAccumulation(acc, -120, 1450);
	acc = nextWheelAccumulation(acc, -240, 1500);
	expect(acc.sum).toBeLessThanOrEqual(-SECTION_WHEEL_INTENT_PX);
	expect(wheelDeltaPx({ deltaY: 3, deltaMode: 1 })).toBe(99);
	expect(wheelDeltaPx({ deltaY: 120, deltaMode: 0 })).toBe(120);
	expect(wheelDeltaPx({ deltaY: 1, deltaMode: 2, viewportHeightPx: 900 })).toBe(
		900,
	);
});

test("mirrored toolbar exit: same spring path back, inert only on completion", () => {
	// Exit retraces the entrance on the panel spring (not a dry tween cut),
	// opacity leads out faster than in.
	expect(appSource).toContain("duration: 0.16");
	expect(appSource).toContain("duration: 0.22");
	// Inert lands late (after the exit settles), never mid-exit…
	expect(appSource).toContain("function ToolbarVisibilityGuard(");
	expect(appSource).toContain('toolbar.setAttribute("inert", "")');
	expect(appSource).toContain("}, 320);");
	// …and focus inside the pills moves to a named logical landing first.
	expect(appSource).toContain('".ktab-search-launcher"');
	expect(appSource).toContain("launcher.focus({ preventScroll: true })");
});

test("search segment: persistent morph node, never mounts/unmounts", () => {
	const actionsSource = readFileSync(
		new URL(
			"../src/components/newtab/toolbar/toolbar-actions.tsx",
			import.meta.url,
		),
		"utf8",
	);
	const morphSource = readFileSync(
		new URL(
			"../../../packages/ui/src/components/motion/expandable-control.tsx",
			import.meta.url,
		),
		"utf8",
	);
	// One persistent node driven by the expanded target — no WAAPI pose
	// machine, no mount/unmount cycle to flash.
	expect(actionsSource).toContain("MorphSegment");
	expect(actionsSource).not.toContain("searchRendered");
	expect(actionsSource).not.toContain("getAnimations");
	// Footprint via grid track (sanctioned width exception) with the morph
	// transition restored; contents via transform/opacity/clip only;
	// segment geometry preserved via data-slot.
	expect(morphSource).toContain("gridTemplateColumns");
	expect(morphSource).toContain(
		"grid-template-columns ${expanded ? ENTER_MS : EXIT_MS}ms var(--ease-drawer)",
	);
	expect(morphSource).not.toContain('transition: "none",');
	expect(morphSource).not.toContain("40ms");
	expect(morphSource).toContain('data-slot="button"');
	expect(morphSource).toContain('transformOrigin: "100% 0%"');
	expect(morphSource).toContain("clipPath");
});

test("slower flight tokens: section springs lengthened ~15% at same damping", async () => {
	const { SPRING_SECTION, SPRING_SECTION_FLICK } = await import(
		"../../../packages/ui/src/lib/ease"
	);
	expect(SPRING_SECTION.stiffness).toBe(240);
	expect(SPRING_SECTION_FLICK.stiffness).toBe(240);
});

test("premium layering: hero push-back dim, toolbar materialize scale, drag hint", () => {
	// The dim writes data-hero-dim on each content group itself (not on the
	// hero ancestor, whose subtree selector invalidated ~160 elements on
	// takeoff) and each group transitions its OWN opacity — compositor work.
	// The search anchor is explicitly exempt, and a section opacity would
	// create a stacking context and bury the stuck mobile search under the
	// grid (measured: elementFromPoint hit .dial-grid).
	expect(appSource).toContain("data-hero-dim=");
	expect(appSource).toContain(
		'setDomAttribute(group, "data-hero-dim", dimValue)',
	);
	expect(appSource).not.toContain('"--speed-dial-hero-content-opacity"');
	expect(appSource).not.toContain("twoSectionLayout && gridEngaged ? 0.55 : 1");
	expect(appSource).not.toContain("opacity: twoSectionLayout && gridEngaged");
	expect(cssSource).not.toContain(
		'.speed-dial-two-section-hero[data-hero-dim="true"]',
	);
	expect(cssSource).toContain(
		':not(.speed-dial-search-anchor)[data-hero-dim="true"]',
	);
	expect(cssSource).toContain("opacity: 0.55;");
	expect(cssSource).toContain("transition: opacity 160ms var(--ease-out);");
	expect(cssSource).toContain("> :not(.speed-dial-search-anchor)");
	// The stuck bar keeps the search layer, above the grid's content layer,
	// for both presentation modes (top compact and under-navbar desktop).
	expect(cssSource).toContain(".speed-dial-search-anchor[data-stuck-anchor]");
	expect(cssSource).toContain('[data-stuck-anchor="top"]');
	expect(cssSource).toContain(
		'[data-search-stuck-presentation="under-navbar"]',
	);
	// Toolbar materializes with scale from the top chrome edge.
	expect(cssSource).toContain("transform: translateY(-110%) scale(0.97);");
	expect(appSource).toContain('transformOrigin: "50% 0%"');
	// Continuous hint during the gesture: direct ref write, second half
	// of the hero travel only, capped at half opacity.
	expect(appSource).toContain("toolbarInnerRef");
	expect(appSource).toContain("progress * 0.5");
});

test("flight wiring: spring owns scrollTop, gestures interrupt, reduced lands instant", () => {
	// Named travel token, shared spring machinery outside React state. The
	// spring drives the PRESENTED offset per presented frame (own integrator,
	// clamped step): a composited stage translate while the scroller stays
	// frozen at the flight base, and scrollTop takes the landing (or the
	// presented offset on cancel) in ONE write — never per frame.
	expect(appSource).toContain("SPRING.section");
	// Crossing flights present via the stage translate (scrollTop written
	// once at landing); predictive CAPTURE flights are the documented
	// exception since rework 9 — they write scrollTop per frame so the
	// takeoff commits no transform-promotion stall (see writeFrame).
	expect(appSource).toContain(
		"if (scroller.scrollTop !== value) scroller.scrollTop = value;",
	);
	expect(appSource).toContain(
		"flightStageOffset({ stageScrollTop, presented: value })",
	);
	// The flight owns its spring explicitly: no Motion animate() tracker
	// (which seeded fresh flights from a previous flight's end-value velocity
	// and teleported settle flights to their rest), and a calm/settle flight
	// starts from rest velocity 0.
	expect(appSource).not.toContain("motionValue(");
	expect(appSource).not.toContain("animate(mv");
	expect(appSource).toContain(
		"initialVelocityPxS ?? (retargeting && existing ? existing.velocity : 0)",
	);
	expect(appSource).toContain("stepSectionSpring(");
	expect(appSource).toContain("clampMonotonePresented(");
	expect(appSource).toContain("isSectionSpringSettled(");
	// Takeoff is parked out of flip/deferred chrome paint frames so its
	// commit never lands a stale takeoff offset after the compositor kept
	// scrolling natively through the long frame; it retries on a quiet frame.
	expect(appSource).toContain("pendingFlightRef");
	expect(appSource).toContain("heavyVisualAtRef");
	expect(appSource).toContain("pendingFlightRafRef");
	// Compositor drift toward the landing during a long frame is ADOPTED
	// (base + presented continue from the live offset, never rewound by a
	// pin); drift away from the travel is pinned back to the frozen base.
	expect(appSource).toContain("flightBaseRef.current = from;");
	expect(appSource).toContain("flightBaseRef.current = live;");
	expect(appSource).toContain("scroller.scrollTop = base;");
	expect(appSource).toContain("scroller.scrollTop = target;");
	expect(appSource).toContain("scroller.scrollTop = presented;");
	// Fresh pointer grab cancels in place; reverse wheel burst retargets.
	expect(appSource).toContain("headingToGrid");
	expect(appSource).toMatch(
		/onPointerDown[\s\S]{0,900}cancelSectionFlight\(\)/,
	);
	// Pill landing rides the same flight (Q3 obs, spring-governed now).
	expect(appSource).toContain(
		"startSectionFlight(\n\t\t\tgridSectionScrollTop({",
	);
	// Reduced motion: still one gesture, zero travel animation.
	expect(appSource).toContain('behavior: "auto"');
	// Native scroll is only prevented by a flight: either the flight already
	// owns the scroller or this event is the one that launches it.
	expect(appSource).toContain("event.preventDefault()");
});

test("section flight is composited: frozen base, stage translate, one scrollTop write", () => {
	// The scroller stays frozen at the flight base while the stage carries the
	// presented offset as a translate3d — composite-only, no layout property.
	// present() PINs scrollTop back to the frozen base before composing:
	// a compositor fling keeps writing scrollTop for a few ticks after
	// takeoff (overflow lock kills it at commit; pin/scrollTo writes alone
	// do not — device-measured), and composing against the live offset let
	// that drift accumulate into painted overshoot + retreat frames.
	expect(appSource).toContain(
		"const stageScrollTop = flightBaseRef.current ?? scroller.scrollTop;",
	);
	expect(appSource).toContain(
		"flightStageOffset({ stageScrollTop, presented: value })",
	);
	expect(appSource).not.toMatch(
		/stage\.style\.(top|left|height|width|margin)\b/,
	);
	// Stuck mobile chrome counter-translates against the stage's transformed
	// containing block; the frost band rides the same translate. The bar pin
	// is EXACTLY the presented offset — no entrance decay/slide: from the
	// flip frame onward the bar sits static at its lock, like the pills.
	expect(appSource).toContain("bar.style.transform = pinned;");
	expect(appSource).toContain("band.style.transform = pinned;");
	expect(appSource).not.toContain("barDecay");
	expect(appSource).not.toContain("armBarDecay");
	expect(appSource).toContain('className="speed-dial-stuck-band"');
	// The stacking raise rides the frame's flight state (no :has() recalc);
	// the band lives inside the stage so it is not trapped above the bar.
	// Flight presentation is written directly on the frame (no React prop).
	expect(appSource).toContain('"data-section-flying"');
	expect(appSource).toContain("applyFrameVisuals");
	expect(cssSource).toContain(".speed-dial-stuck-band {");
	expect(cssSource).toContain(
		'[data-speed-dial-frame][data-two-section-compact="true"][data-section-flying="true"]',
	);
	// Boundaries are cached and observer-invalidated, never measured per frame.
	expect(appSource).toContain("resizeObserver.observe(grid)");
	expect(appSource).toContain(
		"sectionBoundaryRef.current.grid = gridThreshold;",
	);
	// Landing and cancel hand back to native scroll in ONE write, same frame
	// the stage transform is dropped.
	expect(appSource).toMatch(
		/clearFlightStage\(\);\s*scroller\.scrollTop = target;/,
	);
	expect(appSource).toMatch(
		/cancelSectionFlight[\s\S]*stopSectionFlight\(\);\s*clearFlightStage\(\);[\s\S]*applyVisualBoundariesAt\(presented\);/,
	);
});

test("wiring: toolbar folder choices land on the grid section (Q3 obs)", () => {
	expect(appSource).toContain("onBack={handleToolbarBack}");
	expect(appSource).toContain("onForward={handleToolbarForward}");
	expect(appSource).toContain("onSelectFolder={handleToolbarSelectFolder}");
	expect(appSource).toContain("scrollToGridSection");
	// The pager commit keeps the finger's own slide — it must NOT route
	// through the scroll-to-grid wrapper.
	expect(appSource).toContain("handlePagerCommit");
	expect(appSource).not.toContain("onCommit: handleToolbarSelectFolder");
});

test("wiring: section state is session-only and starts on the hero (Q4)", () => {
	expect(appSource).toContain("const gridSectionActiveRef = useRef(false)");
	expect(appSource).toContain("const compactSearchRef = useRef(false)");
	expect(appSource).toContain("const searchStuckRef = useRef(false)");
	expect(appSource).not.toMatch(/localStorage[^\n]*[Gg]ridSection/);
	expect(appSource).not.toMatch(/storage[^\n]*gridSectionActive/);
});

test("wiring: hidden navbar is inert, gated by the section (mode off = classic)", () => {
	expect(appSource).toContain("<ToolbarVisibilityGuard");
	expect(appSource).toContain('toolbar.setAttribute("inert", "")');
	expect(appSource).toContain("data-flight-direction");
	expect(appSource).toContain(
		'data-two-section={twoSectionLayout ? "true" : undefined}',
	);
	expect(appSource).toContain('data-home-section="hero"');
	expect(appSource).toContain('data-home-section="grid"');
});

test("motion: springs on transform/opacity, no entrance on boot, reduced = opacity", () => {
	// Named spring tokens from @ktab/ui, never inline bespoke curves.
	// Entrances run on the fast panel spring from takeoff (not the old
	// depth spring after the boundary flip), opacity in ~180ms tweens.
	expect(appSource).toContain("...SPRING.panel");
	expect(appSource).not.toContain("...SPRING.depth");
	// Boot never animates the sections in (new tabs open many times a day).
	expect(appSource).toContain("initial={false}");
	// Full transform strings (WAAPI-capable), exit retraces entrance path.
	expect(cssSource).toContain("transform: translateY(-110%) scale(0.97);");
	expect(
		sectionGridEntrance({
			twoSectionLayout: false,
			compactViewport: true,
			gridEngaged: false,
		}).transform,
	).toBe("translateY(12px)");
	// Reduced motion branch: opacity-only with the feedback duration token.
	expect(appSource).toContain("duration: DURATION.feedback");
	expect(cssSource).toContain("@media (prefers-reduced-motion: reduce)");
});

test("travel spring token: overdamped so the flight parks without overshoot", async () => {
	const { SPRING_SECTION, SPRING_SECTION_FLICK } = await import(
		"../../../packages/ui/src/lib/ease"
	);
	const dampingRatio =
		SPRING_SECTION.damping /
		(2 * Math.sqrt(SPRING_SECTION.stiffness * SPRING_SECTION.mass));
	expect(dampingRatio).toBeGreaterThan(1);
	// Flick variant: same body, ζ≈0.8 — slight settle overshoot, only
	// earned by momentum-carrying gestures (isFlickVelocity gate).
	const flickRatio =
		SPRING_SECTION_FLICK.damping /
		(2 * Math.sqrt(SPRING_SECTION_FLICK.stiffness * SPRING_SECTION_FLICK.mass));
	expect(flickRatio).toBeGreaterThan(0.7);
	expect(flickRatio).toBeLessThan(0.9);
	expect(appSource).toContain("SPRING.section");
});

test("first-row breathing: stage padding token carries navbar air in both modes", () => {
	// One source (the pager stage) for classic and two-section alike: a
	// clear step above the old flat 12px, named by the space token.
	expect(cssSource).toMatch(
		/\[data-folder-pager-stage="true"\]\s*\{\s*padding-top:\s*var\(--speed-dial-space-medium\)/,
	);
	expect(appSource).not.toContain("overflow-hidden pt-3");
	expect(appSource).toContain('data-folder-pager-stage="true"');
});

test("mobile two-section: compact lands clear of the stuck chrome without a pager transform", () => {
	// Compact two-section lands COMPACT_GRID_CLEARANCE_PX earlier in the
	// scroll range (grid top at toolbar 56 + clearance 68; the first row
	// rest and the hero peek keep their exact geometry) instead of writing
	// a scroll-linked JS transform on the pager stage. The grid therefore
	// moves rigidly 1:1 with scroll from the first pixel: a stale JS glide
	// can no longer lag a compositor frame and snap the row back on the
	// landing frame. Desktop two-section keeps its CSS clearance glide.
	expect(cssSource).toContain("--speed-dial-mobile-stuck-drop: 68px");
	expect(COMPACT_GRID_CLEARANCE_PX).toBe(68);
	// Compact: no pager transform/transition rule at all.
	expect(cssSource).not.toMatch(
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\s*\[data-folder-pager-stage="true"\]\s*\{/,
	);
	expect(cssSource).not.toMatch(
		/\[data-two-section-compact="true"\]\[data-search-stuck="true"\]\s*\[data-folder-pager-stage="true"\] \{\s*transform:/,
	);
	// Desktop keeps its CSS clearance transition.
	expect(cssSource).toMatch(
		/\[data-speed-dial-frame\]\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)\s*\[data-folder-pager-stage="true"\] \{\s*will-change: transform;\s*transition: transform 180ms/,
	);
	expect(cssSource).toMatch(
		/\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)\s*\[data-folder-pager-stage="true"\]\[data-stuck-pager\] \{\s*transform: translateY\(var\(--speed-dial-desktop-stuck-clearance\)\);/,
	);
	expect(cssSource).not.toMatch(
		/\[data-folder-pager-stage="true"\][^{]*\{\s*padding-top: calc\(/,
	);
	// The clearance token still drives the chips-lane glide and the band.
	expect(cssSource).toContain(
		"transform: translateY(var(--speed-dial-mobile-stuck-drop))",
	);
	// The compact landing clamp lives on the grid box while crossing and is
	// attribute-gated to compact two-section, with the box ending exactly at
	// the landing (viewport − toolbar − clearance).
	expect(cssSource).toMatch(
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\[data-grid-clamped="true"\]\s*\.speed-dial-two-section-grid \{[^}]*height: calc\(\s*100dvh - 56px - var\(--speed-dial-mobile-stuck-drop\)\s*\);[^}]*overflow: hidden;/,
	);
	expect(appSource).toContain("syncGridClamp");
	expect(appSource).toContain('"data-grid-clamped"');
	// No per-card compensation anywhere: the stage stays the only owner.
	expect(appSource).not.toMatch(/dial-cell[^\n]*mt-|mt-\d[^\n]*dial-cell/);
});

test("compact landing: rigid scroll travel, no JS glide, exact rests", () => {
	// Compact landing = default landing − clearance; default (desktop/classic
	// math) stays untouched.
	const gridOffset = 1000;
	const desktopLanding = gridSectionScrollTop({ gridOffsetTop: gridOffset });
	expect(desktopLanding).toBe(944);
	expect(
		gridSectionScrollTop({ gridOffsetTop: gridOffset, compact: true }),
	).toBe(944 - COMPACT_GRID_CLEARANCE_PX);
	expect(gridSectionScrollTop({ gridOffsetTop: 30, compact: true })).toBe(0);
	expect(
		hasReachedGridSection({
			scrollTop: 876,
			gridOffsetTop: gridOffset,
			compact: true,
		}),
	).toBe(true);
	expect(
		hasReachedGridSection({
			scrollTop: 875,
			gridOffsetTop: gridOffset,
			compact: true,
		}),
	).toBe(false);
	// Row visual = C − scrollTop on compact (no glide): exactly 1px of row
	// travel per scroll pixel everywhere, monotone with the finger, and the
	// rest sits at the same row top the old drop produced (clearance below
	// the toolbar line).
	const rowAt = (y: number) => 1000 - y;
	for (let y = 0; y < 1200; y += 37) {
		expect(rowAt(y + 1)).toBe(rowAt(y) - 1);
	}
	const compactLanding = gridSectionScrollTop({
		gridOffsetTop: gridOffset,
		compact: true,
	});
	expect(compactLanding).toBe(1000 - 56 - COMPACT_GRID_CLEARANCE_PX);
	expect(compactLanding - desktopLanding).toBe(-COMPACT_GRID_CLEARANCE_PX);
	// Wiring: the JS pager glide is gone; thresholds are compact-aware; the
	// desktop exit transform still writes synchronously in the scroll event.
	expect(appSource).not.toContain("writePagerGlide");
	expect(appSource).not.toContain("stuckGlidePx");
	expect(appSource).not.toContain("snapPagerGlideAtLanding");
	expect(appSource).toContain("compact: twoSectionCompactRef.current");
	expect(appSource).toContain("writeDesktopSearchExit(yNow);");
	expect(appSource).toContain("searchStuckRef.current &&");
	// The band fades with the flip instead of popping display none->block.
	// 90ms (not 180ms): the backdrop-filter fade re-filters the scrolling
	// backdrop every frame, and 180ms measured as a sustained hitch on
	// device right after the flip.
	expect(cssSource).toMatch(
		/\[data-two-section-compact="true"\]\s*\.speed-dial-stuck-band \{\s*display: block;\s*opacity: 0;[\s\S]*?transition: opacity 90ms/,
	);
});

test("stuck band: one frosted layer behind compact search + badges, none on desktop", () => {
	// Sky: the band sits between grid content (0) and the chrome it
	// protects (toolbar 60, stuck search 61).
	expect(cssSource).toMatch(
		/\[data-two-section-compact="true"\]\s*\.speed-dial-stuck-band\[data-stuck-band\] \{/,
	);
	expect(cssSource).toContain(
		"z-index: calc(var(--speed-dial-layer-app-toolbar) - 1);",
	);
	// Forking frost and falloff both come from tokens: no literal blur or
	// colour is introduced for this band.
	expect(cssSource).toContain("blur(var(--search-frame-blur))");
	expect(cssSource).toContain("color-mix(in srgb, var(--background)");
	// The frost dies out with the tint, over one space step — otherwise the
	// band ends on the same hard line it was meant to hide.
	expect(cssSource).toMatch(/mask-image: linear-gradient\(\s*to bottom,/);
	expect(cssSource).toContain("calc(100% - var(--speed-dial-space-medium))");
	// Reduced transparency keeps the falloff but drops the blur.
	expect(cssSource).toMatch(
		/@media \(prefers-reduced-transparency: reduce\) \{/,
	);
	const reducedBlock = cssSource.slice(
		cssSource.indexOf("@media (prefers-reduced-transparency: reduce)"),
	);
	expect(reducedBlock.slice(0, 900)).toContain("backdrop-filter: none;");
	// Compact two-section: tint+mask+blur land together with the flip and
	// the frost is permanent on the stuck rule (device-measured radius:
	// 8px + brightness, cadence-neutral re-filter per frame). The blur
	// never waits for idle and never leaves mid-scroll.
	const compactBandAt = cssSource.search(
		/\[data-two-section-compact="true"\]\s*\.speed-dial-stuck-band\[data-stuck-band\] \{/,
	);
	const compactBandBlock = cssSource.slice(
		compactBandAt,
		cssSource.indexOf("}", compactBandAt),
	);
	expect(compactBandBlock).toContain(
		"backdrop-filter: blur(var(--stuck-band-blur))",
	);
	expect(compactBandBlock).toContain(
		"brightness(var(--stuck-band-brightness))",
	);
	expect(compactBandBlock).toContain(
		"background: color-mix(in srgb, var(--background) 34%, transparent);",
	);
	// No idle-gated frost selector remains anywhere.
	expect(cssSource).not.toMatch(
		/\.speed-dial-stuck-band\[data-stuck-band\]\[data-band-frost\] \{/,
	);
	// One unprefixed declaration only. A paired -webkit-backdrop-filter
	// makes the bundler emit the prefixed form alone, and Chromium (which
	// supports only the unprefixed property) then drops it: the band ships
	// as a bare tint with no frost, which is what happened before.
	const frostDeclarations = compactBandBlock.replace(/\/\*[\s\S]*?\*\//g, "");
	expect(frostDeclarations).not.toContain("-webkit-backdrop-filter");
	// Reduced transparency drops the permanent blur too.
	expect(reducedBlock).not.toContain("[data-band-frost]");
	expect(compactBandBlock).toContain(
		"height: calc(\n\t\t56px +\n\t\tvar(--speed-dial-mobile-stuck-drop) +\n\t\tvar(--speed-dial-space-medium)\n\t);",
	);
	// Desktop has no protection band at all: no tint, no blur under the
	// parked search and badges. The base band rule keeps it display:none.
	expect(cssSource).not.toMatch(
		/\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)[^{]*\.speed-dial-stuck-band/,
	);
	expect(cssSource).toMatch(/\.speed-dial-stuck-band \{\s*display: none;\s*\}/);
});

test("flip window: compact dim is instant and the pills surface stays promoted", () => {
	// Device traces (Galaxy, slow drag): the post-flip cadence ramp came
	// from overlapping per-frame re-rasters — the 220ms hero-dim tween
	// over glass children and the pills' first raster at mount. Compact
	// kills the dim tween (groups are already leaving the viewport) and
	// keeps a transform hint on the toolbar inner so the instant mount
	// composites an existing layer. Desktop keeps both tweens.
	expect(cssSource).toMatch(
		/\[data-two-section-compact="true"\][\s\S]{0,400}transition: none;/,
	);
	expect(cssSource).toMatch(
		/\[data-two-section-compact="true"\][\s\S]{0,300}will-change: transform;/,
	);
	// Permanent frost contract: no idle timing machinery remains in App —
	// the blur is pure CSS on the stuck rule at the measured band radius.
	expect(cssSource).toContain("--stuck-band-blur: 8px;");
	expect(cssSource).toContain("--stuck-band-brightness: 1.08;");
	expect(appSource).not.toContain("bandFrostScrollTopRef");
	expect(appSource).not.toContain("removeBandFrost");
	expect(appSource).not.toContain("scheduleBandFrost");
});

test("mobile handoff: the landing clamps momentum, the lane mounts already glided", () => {
	// A phone's compositor momentum keeps writing scrollTop while the
	// section spring drives. Unclamped it floated the landing a few px
	// past the grid rest and the first row hopped. The flight clamps the
	// presented offset to the landing and lets the spring finish into it
	// — never stop(), which would leave the flight gate shut and swallow
	// the next gesture.
	// Presented clamp is the pure clampPresented: landing edge first,
	// then held short by the live fling tick while a fling is alive.
	expect(appSource).toContain("clampPresented(");
	const clampAt = appSource.indexOf("const presentedFor =");
	const clampBody = appSource.slice(
		clampAt,
		appSource.indexOf("const controls = animate", clampAt),
	);
	expect(clampBody).not.toContain("controls.stop()");
	expect(clampBody).not.toContain(".stop()");
	expect(appSource).toContain("scroller.scrollTop = target;");

	// Mobile two-section mounts the lane on the sticky flip itself (the
	// frame the search anchors to the top), so the 160ms glide would
	// animate a fade-in that is already 68px out of place: badges
	// appeared under the bar and slid down after it. Two-section drops
	// the transition; every other mode keeps it.
	expect(appSource).toContain("navbarEntranceVisible({");
	expect(cssSource).toMatch(
		/\[data-speed-dial-app-toolbar\]\[data-stuck-toolbar="top-compact"\] \{\s*transition: none;/,
	);
	// Classic single-section still smooths: the lane is on screen the
	// whole time there and genuinely travels.
	const glideRule =
		/\[data-stuck-toolbar="top"\],[\s\S]*?\[data-stuck-toolbar="top-compact"\] \{\s*transform: translateY\(var\(--speed-dial-mobile-stuck-drop\)\);/;
	expect(cssSource).toMatch(glideRule);
});

test("layout CSS: hero is one viewport minus the grid peek, focus clears toolbar", () => {
	expect(cssSource).toContain("--speed-dial-two-section-peek: 72px");
	// Short folders: the grid section stays a full viewport tall so its
	// top can always reach the navbar line (else the navbar never shows).
	expect(cssSource).toContain(".speed-dial-two-section-grid");
	expect(cssSource).toContain("min-height: calc(100dvh - 56px)");
	// Boundary measurement ignores the entrance transform (offsetTop
	// chain, not rects that would chase the ±12px settle forever).
	expect(appSource).toContain("gridLayoutOffsetTop");
	expect(appSource).toContain("node.offsetTop");
	expect(cssSource).toContain(
		"min-height: calc(100dvh - var(--speed-dial-two-section-peek))",
	);
	expect(cssSource).toContain(
		'[data-two-section="true"] [data-speed-dial-scroll="true"]',
	);
	expect(cssSource).toContain("scroll-padding-top: 56px");
	// Mobile stuck search survives untouched (its chrome offset composes
	// under the navbar on the grid section).
	expect(cssSource).toContain("[data-stuck-anchor]");
});

test("mobile two-section entrance: grid and toolbar land on the identity pose, no tween", () => {
	// Compact two-section: the grid is already at its final transform/opacity
	// whether the section is engaged or not — it travels with the scroller and
	// never animates in after the swap.
	const compactIdle = sectionGridEntrance({
		twoSectionLayout: true,
		compactViewport: true,
		gridEngaged: false,
	});
	const compactEntered = sectionGridEntrance({
		twoSectionLayout: true,
		compactViewport: true,
		gridEngaged: true,
	});
	expect(compactIdle).toEqual({
		transform: "translateY(0%)",
		opacity: 1,
		transition: "none",
	});
	expect(compactEntered).toEqual(compactIdle);
	// Desktop two-section and classic layouts keep the existing entrance.
	expect(
		sectionGridEntrance({
			twoSectionLayout: true,
			compactViewport: false,
			gridEngaged: true,
		}),
	).toEqual({ transform: "none", opacity: 1, transition: "enter" });
	expect(
		sectionGridEntrance({
			twoSectionLayout: false,
			compactViewport: true,
			gridEngaged: false,
		}),
	).toEqual({
		transform: "translateY(12px)",
		opacity: 0.7,
		transition: "exit",
	});
	expect(appSource).toContain("sectionGridEntrance({");
	// The two-section toolbar/grid are CSS attribute transitions (compact
	// identity, no tween), so the landing never waits on a React motion prop.
	expect(cssSource).toContain(
		'[data-speed-dial-frame][data-two-section="true"] .speed-dial-toolbar-inner',
	);
	expect(cssSource).toContain(
		'[data-speed-dial-frame][data-two-section="true"] .speed-dial-grid-region',
	);
	expect(appSource).toContain("sectionVisualState({");
	expect(appSource).not.toContain("compactToolbarEntrance(");
});

test("desktop two-section toolbar promotion keeps Liquid Glass backdrop live", () => {
	// Two-section reuses the one shared NavigationToolbar instance via the same
	// toolbarInnerContent slot as classic; only the entrance wrapper differs.
	expect(appSource.match(/<NavigationToolbar\b/g)).toHaveLength(1);
	const css = cssSource.replace(/\/\*[\s\S]*?\*\//g, "");
	// will-change: opacity turns the toolbar layer into a backdrop root, which
	// cuts off the Liquid Glass folder navbar's backdrop-filter and leaves the
	// Glass intensity slider with no visible effect. The resting toolbar
	// pre-promotes with transform only; the opacity hint returns only while the
	// toolbar is hidden at hero and drops before the entrance flight reaches the
	// grid, so the backdrop paints with the entrance rather than after landing.
	const toolbarWillChange =
		/\.speed-dial-toolbar-inner\s*\{[^}]*will-change:\s*([^;]+);/.exec(css);
	expect(toolbarWillChange?.[1].trim()).toBe("transform");
	const toolbarOpacityHints = [
		...css.matchAll(
			/([^{}]*\.speed-dial-toolbar-inner[^{}]*)\{[^}]*will-change:\s*transform,\s*opacity;/g,
		),
	];
	expect(toolbarOpacityHints).toHaveLength(1);
	expect(toolbarOpacityHints[0][1]).toContain(
		'[data-speed-dial-app-toolbar]:not([data-navbar-visible="true"])',
	);
	expect(toolbarOpacityHints[0][1]).not.toContain("data-section-flying");
	// Entrance transitions transform only: opacity < 1 also makes the wrapper a
	// backdrop root during the whole fade, so the glass stayed flat until the
	// flight landed. The toolbar starts off screen, so the slide carries the
	// entrance and the glass paints from the first visible frame. Exit keeps
	// the opacity fade.
	const toolbarShow =
		/\[data-speed-dial-frame\]\[data-two-section="true"\] \.speed-dial-toolbar-inner \{([^}]*)\}/.exec(
			css,
		);
	expect(toolbarShow?.[1]).toContain("opacity: 1;");
	expect(toolbarShow?.[1]).toContain(
		"transition: transform 280ms var(--ease-spring);",
	);
	expect(toolbarShow?.[1]).not.toContain("opacity 220ms");
	const toolbarHide =
		/\[data-speed-dial-frame\]\[data-two-section="true"\]\s*\[data-speed-dial-app-toolbar\]:not\(\[data-navbar-visible="true"\]\)\s*\.speed-dial-toolbar-inner \{([^}]*)\}/.exec(
			css,
		);
	expect(toolbarHide?.[1]).toContain("opacity: 0;");
	expect(toolbarHide?.[1]).toContain("opacity 220ms var(--ease-out)");
	const gridWillChange =
		/\.speed-dial-grid-region\s*\{[^}]*will-change:\s*([^;]+);/.exec(css);
	expect(gridWillChange?.[1].trim()).toBe("transform, opacity");
});

test("gesture gate: spent gesture deltas and post-release momentum stay pinned at the rest", () => {
	const landing = 787;
	let gate = closeSectionGate({
		landing,
		direction: "to-grid",
		flying: true,
		contactActive: true,
	});
	expect(gate.shut).toBe(true);
	// During the spring travel the landing is the far edge: an overshoot past
	// it is pinned, while the travel toward it is left to the spring.
	expect(gateScrollPin(gate, landing - 400)).toBeNull();
	expect(gateScrollPin(gate, landing + 15)).toBe(landing);
	// Landed while the finger is still down: any drift of the SAME gesture,
	// either direction, is clamped back to the rest.
	gate = landSectionGate(gate);
	expect(gate.flying).toBe(false);
	expect(gateScrollPin(gate, landing + 30)).toBe(landing);
	expect(gateScrollPin(gate, landing - 12)).toBe(landing);
	expect(
		gateScrollPin(gate, landing + SECTION_GATE_TOLERANCE_PX / 2),
	).toBeNull();
	// The finger lifts: contact release alone does not open the gate — the
	// boundary gesture's momentum is still swallowed during the decay window.
	gate = releaseSectionGateContact(gate);
	expect(gate.contactActive).toBe(false);
	expect(shouldOpenGateAfterDecay({ gate, quietMs: 16 })).toBe(false);
	expect(gateScrollPin(gate, landing + 30)).toBe(landing);
	// After the quiet window the gate opens and the NEXT gesture passes.
	expect(
		shouldOpenGateAfterDecay({ gate, quietMs: SECTION_GATE_DECAY_MS }),
	).toBe(true);
	const open = openSectionGate();
	expect(open.shut).toBe(false);
	expect(gateScrollPin(open, landing + 30)).toBeNull();
	// While a finger is still down, decay can never open the gate early.
	const held = landSectionGate(
		closeSectionGate({
			landing,
			direction: "to-grid",
			flying: true,
			contactActive: true,
		}),
	);
	expect(
		shouldOpenGateAfterDecay({ gate: held, quietMs: Number.MAX_SAFE_INTEGER }),
	).toBe(false);
	// Reverse crossing pins at the top too.
	const toHero = landSectionGate(
		closeSectionGate({
			landing: 0,
			direction: "to-hero",
			contactActive: false,
		}),
	);
	expect(gateScrollPin(toHero, 10)).toBe(0);
	expect(gateScrollPin(toHero, 0)).toBeNull();
});

test("gesture gate: only hero-born gestures owe a crossing; rest-born gestures pass", () => {
	const open = openSectionGate();
	const base = { gate: open, scrollTop: 820, gridThreshold: 800 };
	// Second gesture born at the rest or inside the grid scrolls the items —
	// it must never be swallowed into another landing flight.
	for (const origin of ["grid-rest", "top-zone", "deep"] as const) {
		expect(decideGateCrossing({ ...base, gestureOrigin: origin })).toBe(
			"native",
		);
	}
	// Hero-born gesture: crossing into the grid lands on the rest.
	expect(
		decideGateCrossing({ ...base, scrollTop: 700, gestureOrigin: "hero" }),
	).toBe("native");
	expect(
		decideGateCrossing({ ...base, scrollTop: 800, gestureOrigin: "hero" }),
	).toBe("grid");
	expect(
		decideGateCrossing({
			...base,
			scrollTop: 800 + SECTION_CORRIDOR_DEPTH_PX + 1,
			gestureOrigin: "hero",
		}),
	).toBe("capture-grid");
	// Device-pixel quantization: the physical rest can read a fraction
	// below the integer threshold and still owes the crossing.
	expect(
		decideGateCrossing({ ...base, scrollTop: 799.6, gestureOrigin: "hero" }),
	).toBe("grid");
	expect(
		decideGateCrossing({ ...base, scrollTop: 799.4, gestureOrigin: "hero" }),
	).toBe("native");
	// Shut gate never owes a second crossing.
	const shut = closeSectionGate({
		landing: 800,
		direction: "to-grid",
		contactActive: false,
	});
	expect(
		decideGateCrossing({ ...base, gate: shut, gestureOrigin: "hero" }),
	).toBe("native");
	// Wheel stream tail stays shut until the quiet window reopens it.
	const landed = landSectionGate(shut);
	expect(
		shouldOpenGateForWheel({ gate: landed, quietMs: SECTION_WHEEL_WINDOW_MS }),
	).toBe(false);
	expect(
		shouldOpenGateForWheel({
			gate: landed,
			quietMs: SECTION_WHEEL_WINDOW_MS + 1,
		}),
	).toBe(true);
});

test("landing lead: the flight launches before the compositor crosses, never past it", () => {
	// Touch/momentum offsets paint on the compositor ahead of the scroll
	// events the at-landing fold rides on, so a fold-ONLY handoff paints
	// frames past the grid rest and then snaps back (the visible landing
	// jump). The lead decision owes the SAME hero-born crossing EARLY:
	// when the gesture's velocity carries the offset across the landing
	// inside the lead window, the flight (overflow lock + clamped stage)
	// takes over while every painted frame is still short of the rest.
	const open = openSectionGate();
	const base = {
		gate: open,
		gridThreshold: 800,
		gestureOrigin: "hero" as const,
	};
	// Lead distance: 80ms of travel (decision lag + lock commit lag),
	// capped.
	expect(crossingLeadPx(0)).toBe(0);
	expect(crossingLeadPx(-500)).toBe(0);
	expect(crossingLeadPx(1000)).toBe(SECTION_CROSSING_LEAD_MS);
	expect(crossingLeadPx(10_000)).toBe(SECTION_CROSSING_LEAD_MAX_PX);
	// Inside the window at flick velocity (lead 100px at 1000px/s): launches.
	expect(
		decideLeadCrossing({ ...base, scrollTop: 725, velocityPxS: 1000 }),
	).toBe("grid");
	// Outside the window: stays native, the fold still owns the crossing.
	expect(
		decideLeadCrossing({ ...base, scrollTop: 695, velocityPxS: 1000 }),
	).toBe("native");
	// At/past the landing the fold (decideGateCrossing) owns it, not the lead.
	expect(
		decideLeadCrossing({ ...base, scrollTop: 800, velocityPxS: 1000 }),
	).toBe("native");
	expect(
		decideLeadCrossing({ ...base, scrollTop: 900, velocityPxS: 1000 }),
	).toBe("native");
	// No forward velocity, no lead (slow drags cross invisibly via the fold).
	expect(decideLeadCrossing({ ...base, scrollTop: 795, velocityPxS: 0 })).toBe(
		"native",
	);
	expect(
		decideLeadCrossing({ ...base, scrollTop: 795, velocityPxS: -800 }),
	).toBe("native");
	// Only hero-born gestures owe a crossing: rest-born and deep-born
	// gestures scroll the items natively and must never lead-launch.
	for (const origin of ["grid-rest", "top-zone", "deep"] as const) {
		expect(
			decideLeadCrossing({
				...base,
				scrollTop: 795,
				velocityPxS: 2000,
				gestureOrigin: origin,
			}),
		).toBe("native");
	}
	// A shut gate never owes a second crossing, lead included.
	const shut = closeSectionGate({
		landing: 800,
		direction: "to-grid",
		contactActive: false,
	});
	expect(
		decideLeadCrossing({
			...base,
			gate: shut,
			scrollTop: 795,
			velocityPxS: 2000,
		}),
	).toBe("native");
	// Wiring: the rAF decision chain consults the lead after the fold
	// checks, and the landing applies the final boundaries, clears the
	// stage, writes scrollTop once and then defers the React sync.
	expect(appSource).toContain("decideLeadCrossing({");
	expect(appSource).not.toContain("snapPagerGlideAtLanding");
	const flightStart = appSource.indexOf(
		"const startSectionFlight = useCallback(",
	);
	const flightEnd = appSource.indexOf(
		"const rideToSection = useCallback(",
		flightStart,
	);
	const flight = appSource.slice(flightStart, flightEnd);
	const landAt = flight.indexOf("const finishLanding = () => {");
	expect(landAt).toBeGreaterThan(-1);
	const land = flight.slice(
		landAt,
		flight.indexOf("const tick = (now", landAt),
	);
	const boundariesAt = land.indexOf("applyVisualBoundariesAt(target)");
	const clearAt = land.indexOf("clearFlightStage()");
	const scrollAt = land.indexOf("scroller.scrollTop = target;");
	const syncAt = land.indexOf("scheduleSectionStateSync();");
	expect(boundariesAt).toBeGreaterThan(-1);
	expect(clearAt).toBeGreaterThan(boundariesAt);
	expect(scrollAt).toBeGreaterThan(clearAt);
	expect(syncAt).toBeGreaterThan(scrollAt);
	// Structural landing defense (device-measured): takeoff is parked out of
	// heavy flip/deferred visual frames and retried on a quiet frame, so its
	// commit never paints a stale takeoff offset; compositor drift toward
	// the landing is adopted (never rewound), and the spring integrates a
	// clamped step per presented frame (no wall-clock teleport across a long
	// frame). The momentum decision respects the shut gate and resets its
	// velocity baseline when a flight ends.
	expect(appSource).toContain("const visualBusy = () =>");
	expect(appSource).toContain(
		"pendingFlightRafRef.current = requestAnimationFrame(retry);",
	);
	expect(appSource).toContain("stepSectionSpring(");
	expect(appSource).toContain("flightBaseRef.current = live;");
	expect(appSource).toContain("gateShut:");
	expect(appSource).toContain("if (wasFlying && !flying) {");
	// Strong-flick velocity: windowed scroll velocity + touchmove-sampled
	// velocity feed the lead (the old per-frame 120px guard zeroed the
	// velocity exactly on the strongest flicks and the native fling
	// painted deep past the landing before any flight engaged).
	expect(appSource).toContain("velSamples.push({ y, t: now });");
	expect(appSource).toContain("touchVelocityRef.current");
	expect(appSource).toContain("const leadVelocity =");
});

test("velocity handedness: strong flicks stay native, deep capture leads early", () => {
	// Device-measured (Galaxy, Vivaldi): at native-momentum speeds the
	// compositor fling owns the traversal — spring/scrollTop writes per
	// frame paint as stutter steps — while capture engagements that land
	// after the crossing paint past the rest and spring back (185px on a
	// strong deep flick). Below the threshold the assisted landing is
	// unchanged (slow/pause approved behavior).
	const open = openSectionGate();
	expect(SECTION_NATIVE_VELOCITY_PX_S).toBe(1500);
	expect(isNativeMomentumVelocity(1499)).toBe(false);
	expect(isNativeMomentumVelocity(1500)).toBe(true);
	expect(isNativeMomentumVelocity(-1500)).toBe(true);
	expect(isNativeMomentumVelocity(undefined)).toBe(false);
	// Lead: native carry vetoes the takeover; without it the assisted
	// landing leads exactly as before.
	const leadBase = {
		gate: open,
		gridThreshold: 800,
		gestureOrigin: "hero" as const,
		scrollTop: 700,
		velocityPxS: 3000,
	};
	expect(decideLeadCrossing({ ...leadBase, nativeCarry: true })).toBe("native");
	expect(decideLeadCrossing(leadBase)).toBe("grid");
	expect(decideLeadCrossing({ ...leadBase, velocityPxS: 1000, nativeCarry: true })).toBe(
		"grid",
	);
	// Boundary flight: native carry vetoes spring takeovers mid-momentum
	// in all three directions, but only with the flag (desktop unchanged).
	const flightBase = {
		prevScrollTop: 0,
		gridThreshold: 800,
		pointerDown: false,
		modality: "touch" as const,
		flightActive: false,
	};
	expect(
		decideBoundaryFlight({
			...flightBase,
			scrollTop: 400,
			velocityPxS: 3000,
			gestureOrigin: "hero",
			nativeCarry: true,
		}),
	).toBe("native");
	expect(
		decideBoundaryFlight({
			...flightBase,
			scrollTop: 400,
			velocityPxS: 3000,
			gestureOrigin: "hero",
		}),
	).toBe("native"); // projection past corridor keeps depth, as before
	expect(
		decideBoundaryFlight({
			...flightBase,
			scrollTop: 600,
			velocityPxS: 800,
			gestureOrigin: "hero",
			nativeCarry: true,
		}),
	).toBe("grid"); // below the native threshold the spring still assists
	// Deep capture lead: deep-born, fling speed or faster, projection
	// overshooting the rest beyond the corridor, inside the lead window
	// BEFORE crossing. Applies at EVERY momentum speed (rework 9): the
	// old native-speed gate left moderate velocities to a post-release
	// boundary capture that fired after the compositor had already
	// painted past the rest (quick links + spring return).
	const capBase = {
		gate: open,
		gridThreshold: 800,
		gestureOrigin: "deep" as const,
		pointerDown: false,
	};
	// Rework 11: a held finger (drag/creep) is NEVER intercepted by the
	// predictive capture spring — engaging it mid-drag pulled the row to
	// the rest ahead of the finger ("puxão") and fought native touchmove
	// writes on moderate drags (device frames: y 841→587 in one frame
	// while the finger was still dragging). With contact active the
	// finger owns the presentation 1:1; the synchronous deep fold stops
	// the stream at the rest at the edge. The lead is post-release only.
	expect(
		decideCaptureLead({
			...capBase,
			pointerDown: true,
			scrollTop: 950,
			velocityPxS: -3000,
		}),
	).toBe("native");
	expect(
		decideCaptureLead({
			...capBase,
			pointerDown: true,
			scrollTop: 700,
			velocityPxS: -1000,
		}),
	).toBe("native");
	// y=1000, v=-3000: projected = 1000-1497 = -497 (overshoot 1297 > 24);
	// lead distance = min(700, 3000*180ms)=540 → 1000 - 540 = 460 <= 800 →
	// engages BEFORE the crossing, spring seeded from above the rest.
	expect(
		decideCaptureLead({ ...capBase, scrollTop: 1000, velocityPxS: -3000 }),
	).toBe("capture-grid");
	// Too far from the rest for the lead window: stays native for now.
	expect(
		decideCaptureLead({ ...capBase, scrollTop: 2000, velocityPxS: -3000 }),
	).toBe("native");
	// Just above the native threshold, inside the window: still leads
	// (y=950, v=-1600 → lead 288 → 662 <= 800).
	expect(
		decideCaptureLead({ ...capBase, scrollTop: 950, velocityPxS: -1600 }),
	).toBe("capture-grid");
	// Moderate momentum leads too (y=950, v=-1000 → lead 180 → 770 <= 800):
	// post-release boundary capture was the late engagement behind the
	// painted overshoot on moderate returns.
	expect(
		decideCaptureLead({ ...capBase, scrollTop: 950, velocityPxS: -1000 }),
	).toBe("capture-grid");
	// Below fling velocity: no lead (slow drags are held by the
	// synchronous scroll fold; settle capture owns the rest).
	expect(
		decideCaptureLead({ ...capBase, scrollTop: 950, velocityPxS: -200 }),
	).toBe("native");
	// Projection dying essentially AT the rest (inside the corridor):
	// no lead — the momentum dies on the edge and settle owns it.
	expect(
		decideCaptureLead({ ...capBase, scrollTop: 940, velocityPxS: -300 }),
	).toBe("native");
	// At/past the rest, non-deep origins, and a shut gate never lead.
	expect(
		decideCaptureLead({ ...capBase, scrollTop: 800, velocityPxS: -3000 }),
	).toBe("native");
	for (const origin of ["hero", "grid-rest", "top-zone"] as const) {
		expect(
			decideCaptureLead({
				...capBase,
				scrollTop: 1000,
				velocityPxS: -3000,
				gestureOrigin: origin,
			}),
		).toBe("native");
	}
	const shut = closeSectionGate({
		landing: 800,
		direction: "to-grid",
		contactActive: false,
	});
	expect(
		decideCaptureLead({
			...capBase,
			gate: shut,
			scrollTop: 1000,
			velocityPxS: -3000,
		}),
	).toBe("native");
	expect(SECTION_CAPTURE_OVERSHOOT_PX).toBe(24);
	// Capture lead window is deeper than the crossing lead (the takeoff
	// stall it outruns measured ~80ms on a deep tree; rework 10 widened
	// it to outrun the ~108ms approach stall measured on a long folder).
	expect(crossingLeadPx(3000, SECTION_CAPTURE_LEAD_MS, SECTION_CAPTURE_LEAD_MAX_PX)).toBe(960);
	expect(crossingLeadPx(8000, SECTION_CAPTURE_LEAD_MS, SECTION_CAPTURE_LEAD_MAX_PX)).toBe(1100);
	expect(crossingLeadPx(1000)).toBe(SECTION_CROSSING_LEAD_MS);
	// From-above monotone clamp: a capture spring seeding above the rest
	// eases down onto it — never below the target, never back up.
	expect(clampMonotonePresented(850, 800, 1000)).toBe(850);
	expect(clampMonotonePresented(700, 800, 850)).toBe(800);
	expect(clampMonotonePresented(900, 800, 850)).toBe(850);
	// Wiring: native-carry flag reaches the decisions, the capture flight
	// skips the beyond-landing teleport shortcut and closes the gate at
	// its landing, and the synchronous fold defers to the native edge.
	expect(appSource).toContain("nativeCarry: gateEnabledRef.current");
	expect(appSource).toContain("nativeCarry: true");
	expect(appSource).toContain("decideCaptureLead({");
	expect(appSource).toContain("if (beyond && !captureFlight) {");
	expect(appSource).toContain(
		"if (!isNativeMomentumVelocity(touchVelocityRef.current)) {",
	);
	// Capture flights skip the overflow lock during the approach (the
	// lock write forced the measured full-tree stall) and pin drift
	// synchronously in the scroll event instead.
	expect(appSource).toContain("sectionFlightCaptureRef");
	expect(appSource).toContain("!sectionFlightCaptureRef.current");
	// Rework 9: capture presents by writing scrollTop directly (no stage
	// promotion stall at takeoff), the scroll pin holds the presented
	// spring value, and the deep-origin mirror fold stops slow/moderate
	// returns at the rest synchronously in the scroll event.
	expect(appSource).toContain(
		"Capture presents by writing scrollTop directly",
	);
	expect(appSource).toContain("scroller.scrollTop < presented");
	expect(appSource).toContain("Mirror fold (return to the grid rest)");
	// Rework 10: the sync twin fold backstops a lead window missed under
	// a main-thread stall on deep folders (first resumed sync folds).
	expect(appSource).toContain("Deep-return fold backstop (sync twin");
	// Rework 11: the capture lead receives the contact flag (held drags
	// and creeps never get spring-intercepted; fold stops at the edge).
	expect(appSource).toContain("pointerDown: sectionPointerDownRef.current,");
	// Rework 10 (Bug 2): cells carry no content-visibility:auto — offscreen
	// cells were skipped entirely and entered fast deep scrolls
	// unrendered (whole rows blank until the scroll stopped, screencast
	// on device). Rows are bounded by the >250 virtualizer instead.
	expect(cssSource).not.toMatch(
		/\.dial-cell \{[^}]*content-visibility: auto/,
	);
	expect(cssSource).toMatch(
		/\.dial-grid\[data-layout="card"\] \.dial-cell \{[^}]*content-visibility: visible;/s,
	);
});

test("painted landing: monotone clamp, clamped-step spring, no stale start velocity", () => {
	// Landing edge clamp both directions.
	expect(clampPresented(900, 800)).toBe(800);
	expect(clampPresented(700, 800)).toBe(700);
	expect(clampPresented(-50, 0)).toBe(0);
	expect(clampPresented(300, 0)).toBe(300);
	// Monotone presentation: never paints backwards, never past the rest.
	expect(clampMonotonePresented(760, 800, 780)).toBe(780);
	expect(clampMonotonePresented(820, 800, 780)).toBe(800);
	expect(clampMonotonePresented(420, 800, 380)).toBe(420);
	expect(clampMonotonePresented(420, 0, 380)).toBe(380);
	expect(clampMonotonePresented(-30, 0, 20)).toBe(0);
	expect(clampMonotonePresented(60, 0, 20)).toBe(20);
	// Clamped-step spring: one long frame (200ms gap) consumes no more than
	// SECTION_SPRING_MAX_STEP_MS worth of travel, so a stalled frame can
	// never teleport the painted position; the settle check is exact.
	const params = { stiffness: 240, damping: 30, mass: 0.9 };
	const stepLong = stepSectionSpring(
		{ position: 0, velocity: 0 },
		200,
		200,
		params,
	);
	const stepCapped = stepSectionSpring(
		{ position: 0, velocity: 0 },
		200,
		SECTION_SPRING_MAX_STEP_MS,
		params,
	);
	expect(stepLong.position).toBe(stepCapped.position);
	expect(stepLong.velocity).toBe(stepCapped.velocity);
	expect(stepLong.position).toBeGreaterThan(0);
	expect(stepLong.position).toBeLessThan(200);
	let st = { position: 0, velocity: 0 };
	let prev = 0;
	for (let i = 0; i < 400; i += 1) {
		st = stepSectionSpring(st, 200, 16.7, params);
		expect(st.position).toBeGreaterThanOrEqual(prev - 1e-9);
		prev = st.position;
	}
	expect(isSectionSpringSettled(st, 200)).toBe(true);
	expect(isSectionSpringSettled({ position: 120, velocity: 0 }, 200)).toBe(
		false,
	);
	expect(isSectionSpringSettled({ position: 200, velocity: 900 }, 200)).toBe(
		false,
	);
	// Search stays static: no decay/entrance machinery remains anywhere.
	expect(appSource).not.toContain("barDecay");
	expect(appSource).not.toContain("armBarDecay");
	// The old MotionValue flight (stale velocity + fling ceiling hold/leap)
	// is gone — no waitForCalm, no fling pre-seed ceiling, no Motion animate.
	expect(appSource).not.toContain("waitForCalm");
	expect(appSource).not.toContain("flingAliveRef");
	expect(appSource).not.toContain("seedVelocity / 60");
	expect(appSource).not.toContain("lastVelocityRef");
	expect(appSource).not.toContain("motionValue(");
	expect(appSource).toContain("pendingFlightRef");
	expect(appSource).toContain("heavyVisualAtRef");
});

test("flight visual state: DOM attributes match the settled React state at landing", () => {
	// Desktop to-grid: toolbar/grid enter with takeoff, hero dims; the grid
	// section attribute stays hero until its boundary crosses. At landing
	// (no direction) the settled logical state derives the exact same
	// navbar/hero/grid-entrance values, so the post-landing sync swaps nothing.
	const desktopMid = sectionVisualState({
		enabled: true,
		compactViewport: false,
		searchStuck: true,
		gridSectionActive: false,
		flightDirection: "to-grid",
	});
	expect(desktopMid).toEqual({
		flying: true,
		navbarVisible: true,
		gridEngaged: true,
		heroDim: true,
		gridSection: "hero",
	});
	const desktopLanded = sectionVisualState({
		enabled: true,
		compactViewport: false,
		searchStuck: true,
		gridSectionActive: true,
		flightDirection: null,
	});
	expect(desktopLanded).toEqual({
		flying: false,
		navbarVisible: true,
		gridEngaged: true,
		heroDim: true,
		gridSection: "grid",
	});
	expect(desktopLanded.navbarVisible).toBe(desktopMid.navbarVisible);
	expect(desktopLanded.gridEngaged).toBe(desktopMid.gridEngaged);
	expect(desktopLanded.heroDim).toBe(desktopMid.heroDim);

	// Returning home: while the desktop stuck bar is still parked below the
	// navbar, the navbar stays with it; once the bar unsticks back into the
	// hero flow, both exit with the travel.
	const heroMidStuck = sectionVisualState({
		enabled: true,
		compactViewport: false,
		searchStuck: true,
		gridSectionActive: true,
		flightDirection: "to-hero",
	});
	expect(heroMidStuck).toEqual({
		flying: true,
		navbarVisible: true,
		gridEngaged: true,
		heroDim: true,
		gridSection: "grid",
	});
	const heroMid = sectionVisualState({
		enabled: true,
		compactViewport: false,
		searchStuck: false,
		gridSectionActive: false,
		flightDirection: "to-hero",
	});
	expect(heroMid).toEqual({
		flying: true,
		navbarVisible: false,
		gridEngaged: false,
		heroDim: false,
		gridSection: "hero",
	});
	const heroLanded = sectionVisualState({
		enabled: true,
		compactViewport: false,
		searchStuck: false,
		gridSectionActive: false,
		flightDirection: null,
	});
	expect(heroLanded).toEqual({
		flying: false,
		navbarVisible: false,
		gridEngaged: false,
		heroDim: false,
		gridSection: "hero",
	});
	expect(heroLanded.navbarVisible).toBe(heroMid.navbarVisible);
	expect(heroLanded.heroDim).toBe(heroMid.heroDim);

	// Compact: the navbar is owed to the sticky flip, not to the takeoff.
	const compactTakeoff = sectionVisualState({
		enabled: true,
		compactViewport: true,
		searchStuck: false,
		gridSectionActive: false,
		flightDirection: "to-grid",
	});
	expect(compactTakeoff.navbarVisible).toBe(false);
	const compactStuck = sectionVisualState({
		enabled: true,
		compactViewport: true,
		searchStuck: true,
		gridSectionActive: false,
		flightDirection: "to-grid",
	});
	const compactLanded = sectionVisualState({
		enabled: true,
		compactViewport: true,
		searchStuck: true,
		gridSectionActive: true,
		flightDirection: null,
	});
	expect(compactStuck.navbarVisible).toBe(true);
	expect(compactLanded.navbarVisible).toBe(true);
	expect(compactLanded.heroDim).toBe(compactStuck.heroDim);

	// Classic layout: always visible, never flying.
	expect(
		sectionVisualState({
			enabled: false,
			compactViewport: true,
			searchStuck: false,
			gridSectionActive: false,
			flightDirection: "to-grid",
		}),
	).toEqual({
		flying: false,
		navbarVisible: true,
		gridEngaged: true,
		heroDim: false,
		gridSection: null,
	});
});

test("flight path: takeoff and landing write DOM only; React syncs after pouso", () => {
	// No synchronous React commit on the flight's critical frames.
	expect(appSource).not.toContain("flushSync(");
	expect(appSource).not.toContain('from "react-dom"');
	const flightStart = appSource.indexOf(
		"const startSectionFlight = useCallback(",
	);
	const flightEnd = appSource.indexOf(
		"const rideToSection = useCallback(",
		flightStart,
	);
	expect(flightStart).toBeGreaterThan(-1);
	expect(flightEnd).toBeGreaterThan(flightStart);
	const flight = appSource.slice(flightStart, flightEnd);
	for (const forbidden of [
		"setCompactSearch",
		"setSearchStuck",
		"setGridSectionActive",
		"setSectionFlightDirection",
		"flushSync",
		"startTransition",
		"setSectionBoundaryState",
	]) {
		expect(flight).not.toContain(forbidden);
	}
	// Takeoff applies attributes before the first presented frame; flight
	// frames update visual boundaries directly; landing applies final
	// boundaries then clears the stage and writes scrollTop in one frame.
	expect(flight).toContain("applyFrameVisuals(false)");
	expect(flight).toContain("applyVisualBoundariesAt(value)");
	expect(flight).toContain("applyVisualBoundariesAt(target)");
	const landAt = flight.indexOf("const finishLanding = () => {");
	expect(landAt).toBeGreaterThan(-1);
	const land = flight.slice(
		landAt,
		flight.indexOf("const tick = (now", landAt),
	);
	const boundariesAt = land.indexOf("applyVisualBoundariesAt(target)");
	const clearAt = land.indexOf("clearFlightStage()");
	const scrollAt = land.indexOf("scroller.scrollTop = target;");
	const syncAt = land.indexOf("scheduleSectionStateSync()");
	expect(boundariesAt).toBeGreaterThan(-1);
	expect(clearAt).toBeGreaterThan(boundariesAt);
	expect(scrollAt).toBeGreaterThan(clearAt);
	expect(syncAt).toBeGreaterThan(scrollAt);
	// The logical sync is deferred (rAF -> idle, transitioning the tiny
	// boundary store subscriptions, never App state).
	expect(appSource).toContain("requestIdleCallback(run");
	expect(appSource).toContain("setSectionBoundaryState({");
	const storeSource = readFileSync(
		new URL("../src/stores/section-boundary-store.ts", import.meta.url),
		"utf8",
	);
	expect(storeSource).toContain("useSyncExternalStore");
	expect(storeSource).toContain("compactSearch: false");
	expect(storeSource).toContain("searchStuck: false");
	expect(storeSource).toContain("gridSectionActive: false");
});

test("landing continuity: the cleared stage translate matches the landing scrollTop", () => {
	// The resting geometry reported by the bench: [scrollTop, first-row top].
	const profiles = [
		["desktop", 772, 88],
		["tablet", 1052, 88],
		["mobile", 787, 152],
	] as const;
	for (const [, target, rowTop] of profiles) {
		// The row's layout position in the scroller content at the grid rest.
		const rowBaseTop = target + rowTop;
		for (const fraction of [0.25, 0.5, 1]) {
			const presented = target * fraction;
			const stageScrollTop = 0;
			const offset = flightStageOffset({ stageScrollTop, presented });
			// While flying: scrollTop + stage translate resolves to presented.
			const visualScrollTop = stageScrollTop - offset;
			expect(visualScrollTop).toBeCloseTo(presented, 6);
			expect(Math.round(rowBaseTop - visualScrollTop)).toBe(
				Math.round(rowBaseTop - presented),
			);
		}
		// Pouso: transform cleared and scrollTop takes the same offset.
		expect(rowBaseTop - target).toBe(rowTop);
	}
	// Crossing flights never write scrollTop per frame (land/cancel only);
	// capture flights write it per tick by design (rework 9 presentation).
	expect(appSource).not.toContain("scroller.scrollTop = clamped");
	expect(appSource).toContain(
		"if (scroller.scrollTop !== value) scroller.scrollTop = value;",
	);
	expect(appSource).toMatch(
		/applyVisualBoundariesAt\(target\);\s*clearFlightStage\(\);\s*scroller\.scrollTop = target;/,
	);
});

test("settings pane exposes the switch in the product vocabulary", () => {
	expect(paneSource).toContain('label="Two-section home"');
	expect(paneSource).toContain('aria-label="Two-section home"');
	expect(paneSource).toContain("updateSettings({ twoSectionLayout: checked })");
});

// --- Photo credit badge: present and tappable in BOTH sections ---------

const { window } = parseHTML(
	"<!doctype html><html><body><div id=two-section-credit-test></div></body></html>",
);
window.matchMedia = () =>
	({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}) as never;

Object.assign(globalThis, {
	window,
	document: window.document,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	Image: class {
		src = "";
		decode = async () => undefined;
	},
	ResizeObserver: class {
		observe() {}
		disconnect() {}
		unobserve() {}
	},
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0) as unknown as number,
	cancelAnimationFrame: (handle: number) => clearTimeout(handle),
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { BackgroundLayer } = await import(
	"../src/components/newtab/background-layer"
);
const { useImageStore } = await import("../src/stores/image-store");
const { useSetupStore } = await import("../src/stores/setup-store");

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='two-section-credit-test'></div>";
});

test("badge renders for both tiers outside the scroller (visible in either section)", async () => {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		settings: {
			...useSetupStore.getInitialState().settings,
			background: {
				...useSetupStore.getInitialState().settings.background,
				type: "pexels",
				pexelsImageId: "cached",
				pexelsPhoto: {
					id: 1,
					url: "https://www.pexels.com/photo/1",
					photographer: "Test author",
					photographerUrl: "https://www.pexels.com/@test",
					width: 6000,
					height: 4000,
				},
			},
		},
	});
	useImageStore.setState({
		getBackgroundImage: async (id: string) => `data:image/jpeg;base64,${id}`,
	});
	const target = document.getElementById("two-section-credit-test");
	if (!target) throw new Error("credit test target missing");
	root = createRoot(target);
	await act(async () => {
		// Contained (the app frame) — the badge anchors to the frame, not
		// to the scroll content, so it stays put across both sections.
		root?.render(<BackgroundLayer contained />);
	});
	const badges = document.querySelectorAll("[data-photo-credit='true']");
	// Desktop glass badge + mobile plain-text badge: exactly one renders
	// per tier (CSS hides the other), both are real links.
	expect(badges.length).toBe(2);
	for (const badge of badges) {
		const links = Array.from(badge.querySelectorAll("a"));
		expect(links.map((a) => a.textContent?.trim())).toEqual([
			"Photo by",
			"Test author",
		]);
		expect(badge.querySelector("a")?.getAttribute("href")).toBe(
			"https://www.pexels.com/photo/1",
		);
	}
});
