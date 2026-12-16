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
	decideBoundaryFlight,
	gridSectionScrollTop,
	hasReachedGridSection,
	isTwoSectionNavbarVisible,
	nextWheelAccumulation,
	SECTION_FLING_VELOCITY_PX_S,
	SECTION_WHEEL_INTENT_PX,
	sectionFlightTarget,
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

test("grid section boundary: top parks right below the toolbar", () => {
	expect(TWO_SECTION_TOOLBAR_HEIGHT_PX).toBe(56);
	expect(gridSectionScrollTop({ gridOffsetTop: 1000 })).toBe(944);
	expect(gridSectionScrollTop({ gridOffsetTop: 30 })).toBe(0);
	expect(hasReachedGridSection({ scrollTop: 943, gridOffsetTop: 1000 })).toBe(
		false,
	);
	expect(hasReachedGridSection({ scrollTop: 944, gridOffsetTop: 1000 })).toBe(
		true,
	);
	expect(hasReachedGridSection({ scrollTop: 5000, gridOffsetTop: 1000 })).toBe(
		true,
	);
});

test("flight decision: momentum crossing the line completes one gesture", () => {
	const base = {
		gridThreshold: 800,
		pointerDown: false,
		modality: "touch" as const,
		flightActive: false,
	};
	// Forward: crosses the decision line (threshold − 200) fast, parks near.
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 590,
			scrollTop: 610,
			velocityPxS: SECTION_FLING_VELOCITY_PX_S,
		}),
	).toBe("to-grid");
	// Slow drags never teleport…
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 590,
			scrollTop: 610,
			velocityPxS: 200,
		}),
	).toBeNull();
	// …nor does a held finger (the drag is the user's, not momentum's)…
	expect(
		decideBoundaryFlight({
			...base,
			pointerDown: true,
			prevScrollTop: 590,
			scrollTop: 610,
			velocityPxS: 1500,
		}),
	).toBeNull();
	// …nor a keyboard jump / focus scroll…
	expect(
		decideBoundaryFlight({
			...base,
			modality: "keyboard",
			prevScrollTop: 590,
			scrollTop: 610,
			velocityPxS: 1500,
		}),
	).toBeNull();
	// …nor an already-flying spring, and a hard fling that wants depth
	// keeps its overshoot (no yank-back park assist past tolerance).
	expect(
		decideBoundaryFlight({
			...base,
			flightActive: true,
			prevScrollTop: 590,
			scrollTop: 610,
			velocityPxS: 1500,
		}),
	).toBeNull();
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 500,
			scrollTop: 1200,
			velocityPxS: 1500,
		}),
	).toBeNull();
	// Reverse: fast upward momentum crossing back over the reverse line
	// completes the trip home; slow up-scrolls in the grid stay native.
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 1010,
			scrollTop: 990,
			velocityPxS: -SECTION_FLING_VELOCITY_PX_S,
		}),
	).toBe("to-hero");
	expect(
		decideBoundaryFlight({
			...base,
			prevScrollTop: 1010,
			scrollTop: 990,
			velocityPxS: -200,
		}),
	).toBeNull();
	expect(sectionFlightTarget("to-grid", 800)).toBe(800);
	expect(sectionFlightTarget("to-hero", 800)).toBe(0);
});

test("wheel intent: bursts accumulate inside the window, ticks stay native", () => {
	let acc = { sum: 0, startedAt: 0 };
	acc = nextWheelAccumulation(acc, 120, 1000);
	acc = nextWheelAccumulation(acc, 120, 1080);
	expect(acc.sum).toBe(240);
	expect(acc.sum).toBeGreaterThanOrEqual(SECTION_WHEEL_INTENT_PX);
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

test("flight wiring: spring owns scrollTop, gestures interrupt, reduced lands instant", () => {
	// Named travel token, shared spring machinery outside React state.
	expect(appSource).toContain("...SPRING.section");
	expect(appSource).toContain("scroller.scrollTop = value");
	// Fresh pointer grab cancels in place; reverse wheel burst retargets.
	expect(appSource).toContain("headingToGrid");
	expect(appSource).toMatch(
		/onPointerDown[\s\S]{0,500}cancelSectionFlight\(\)/,
	);
	// Pill landing rides the same flight (Q3 obs, spring-governed now).
	expect(appSource).toContain("startSectionFlight(gridSectionScrollTop");
	// Reduced motion: still one gesture, zero travel animation.
	expect(appSource).toContain('behavior: "auto"');
	// Native scroll is only ever prevented while a flight owns the scroller.
	expect(appSource).toContain("event.preventDefault()");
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
	expect(appSource).toMatch(/useState\(false\)/);
	expect(appSource).toContain(
		"const [gridSectionActive, setGridSectionActive]",
	);
	expect(appSource).not.toMatch(/localStorage[^\n]*[Gg]ridSection/);
	expect(appSource).not.toMatch(/storage[^\n]*gridSectionActive/);
});

test("wiring: hidden navbar is inert, gated by the section (mode off = classic)", () => {
	expect(appSource).toContain("inert={twoSectionLayout && !gridSectionActive}");
	expect(appSource).toContain(
		"const navbarVisible = !twoSectionLayout || gridSectionActive;",
	);
	expect(appSource).toContain(
		'data-two-section={twoSectionLayout ? "true" : undefined}',
	);
	expect(appSource).toContain('data-home-section="hero"');
	expect(appSource).toContain('data-home-section="grid"');
});

test("motion: springs on transform/opacity, no entrance on boot, reduced = opacity", () => {
	// Named spring token from @ktab/ui, never an inline bespoke curve.
	expect(appSource).toContain("...SPRING.depth");
	// Boot never animates the sections in (new tabs open many times a day).
	expect(appSource).toContain("initial={false}");
	// Full transform strings (WAAPI-capable), exit retraces entrance path.
	expect(appSource).toContain('"translateY(-110%)"');
	expect(appSource).toContain('"translateY(12px)"');
	// Reduced motion branch: opacity-only with the feedback duration token.
	expect(appSource).toContain("duration: DURATION.feedback");
	expect(cssSource).toContain("@media (prefers-reduced-motion: reduce)");
});

test("travel spring token: overdamped so the flight parks without overshoot", async () => {
	const { SPRING_SECTION } = await import("../../../packages/ui/src/lib/ease");
	const dampingRatio =
		SPRING_SECTION.damping /
		(2 * Math.sqrt(SPRING_SECTION.stiffness * SPRING_SECTION.mass));
	expect(dampingRatio).toBeGreaterThan(1);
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
	expect(cssSource).toContain('[data-search-stuck="true"]');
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
