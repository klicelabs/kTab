/**
 * Stuck search layout contracts across the three surfaces:
 *   - classic mobile: top bar (unchanged);
 *   - two-section compact (phone + tablet, 768–1024): same top bar as mobile,
 *     anchored on the two-section mode instead of a global breakpoint;
 *   - two-section desktop: the bar parks right below the navbar at its hero
 *     width and disappears again when scrolling back to the hero.
 *
 * Also guards the regression that hid the mobile dashboard search: the home
 * stage must never carry an idle will-change: transform (a containing block
 * that trapped the fixed stuck bar inside the scrolled stage).
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	DESKTOP_SEARCH_STUCK_TOP_PX,
	isMobileSearchStuck,
	isSearchStuck,
	MOBILE_SEARCH_STUCK_TOP_PX,
	SEARCH_STUCK_GAP_PX,
	searchStuckLockTopPx,
	searchStuckPresentation,
} from "../src/components/newtab/search/search-access";
import {
	navbarEntranceVisible,
	TWO_SECTION_COMPACT_MAX_WIDTH_PX,
	TWO_SECTION_TOOLBAR_HEIGHT_PX,
	usesCompactTwoSection,
} from "../src/lib/two-section";

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);

const appSource = read("../entrypoints/newtab/App.tsx");
const cssSource = read("../../../packages/ui/src/styles/product.css");
const toolbarActionsSource = read(
	"../src/components/newtab/toolbar/toolbar-actions.tsx",
);
const morphSource = read(
	"../../../packages/ui/src/components/motion/expandable-control.tsx",
);
const globalsSource = read("../../../packages/ui/src/styles/globals.css");
const navigationToolbarSource = read(
	"../src/components/newtab/toolbar/navigation-toolbar.tsx",
);

const cssNoComments = cssSource.replace(/\/\*[\s\S]*?\*\//g, "");

/** The @media query enclosing `index`, or null when the rule is top-level. */
function enclosingMedia(source: string, index: number): string | null {
	const before = source.slice(0, index);
	const last = before.lastIndexOf("@media");
	if (last < 0) return null;
	let depth = 0;
	for (let i = last; i < index; i += 1) {
		const char = source[i];
		if (char === "{") depth += 1;
		else if (char === "}") {
			depth -= 1;
			if (depth === 0) return null;
		}
	}
	return source.slice(last, source.indexOf("{", last)).trim();
}

test("stuck presentation and lock point follow the layout mode, not a global breakpoint", () => {
	expect(MOBILE_SEARCH_STUCK_TOP_PX).toBe(8);
	expect(SEARCH_STUCK_GAP_PX).toBe(4);
	expect(DESKTOP_SEARCH_STUCK_TOP_PX).toBe(
		TWO_SECTION_TOOLBAR_HEIGHT_PX + SEARCH_STUCK_GAP_PX,
	);
	expect(DESKTOP_SEARCH_STUCK_TOP_PX).toBe(60);

	// Classic: phone sticks at the top, desktop never sticks visually.
	expect(
		searchStuckPresentation({
			twoSectionLayout: false,
			compactViewport: true,
			twoSectionCompact: false,
		}),
	).toBe("top");
	expect(
		searchStuckPresentation({
			twoSectionLayout: false,
			compactViewport: false,
			twoSectionCompact: false,
		}),
	).toBe("none");
	// Two-section: compact (phone + tablet) top; desktop under the navbar.
	expect(
		searchStuckPresentation({
			twoSectionLayout: true,
			compactViewport: false,
			twoSectionCompact: true,
		}),
	).toBe("top");
	expect(
		searchStuckPresentation({
			twoSectionLayout: true,
			compactViewport: false,
			twoSectionCompact: false,
		}),
	).toBe("under-navbar");

	expect(searchStuckLockTopPx("top")).toBe(8);
	expect(searchStuckLockTopPx("none")).toBe(8);
	expect(searchStuckLockTopPx("under-navbar")).toBe(60);

	// Lock-point behavior: mobile sticks as soon as its anchor reaches 8px,
	// desktop only once the anchor reaches 60px below the frame top.
	expect(
		isMobileSearchStuck({ enabled: true, anchorTop: 8, anchorHeight: 56 }),
	).toBe(true);
	expect(
		isMobileSearchStuck({ enabled: true, anchorTop: 9, anchorHeight: 56 }),
	).toBe(false);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: 61,
			anchorHeight: 56,
			lockTopPx: searchStuckLockTopPx("under-navbar"),
		}),
	).toBe(false);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: 60,
			anchorHeight: 56,
			lockTopPx: searchStuckLockTopPx("under-navbar"),
		}),
	).toBe(true);

	// App writes the presentation as a frame attribute and keeps the flight
	// counter-translation active for desktop stuck bars too.
	expect(appSource).toContain("data-search-stuck-presentation={stuckPresentation}");
	expect(appSource).toContain("stuckPresentationRef.current !== \"none\"");
});

test("two-section compact covers phone through tablet and leaves classic/desktop alone", () => {
	expect(TWO_SECTION_COMPACT_MAX_WIDTH_PX).toBe(1024);
	for (const width of [412, 760, 768, 820, 900, 1024]) {
		expect(
			usesCompactTwoSection({ twoSectionLayout: true, viewportWidth: width }),
		).toBe(true);
	}
	for (const width of [1025, 1280, 1440]) {
		expect(
			usesCompactTwoSection({ twoSectionLayout: true, viewportWidth: width }),
		).toBe(false);
	}
	expect(
		usesCompactTwoSection({ twoSectionLayout: false, viewportWidth: 820 }),
	).toBe(false);

	// App anchors the presentation on two-section + viewport, flags the frame,
	// and passes the compact toolbar layout without touching the global tier.
	expect(appSource).toContain("data-two-section-compact={");
	expect(appSource).toContain("compactLayout={twoSectionCompact}");
	expect(navigationToolbarSource).toContain("compactToolbarLayout()");

	// Compact two-section rules are attribute-gated, not inside the 760px
	// global media query, so 820px/tablet gets the same presentation.
	const markers = [
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\s*\[data-folder-pager-stage="true"\],/,
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\s*\.speed-dial-floating-actions\s*\{/,
		/\[data-speed-dial-frame\]\[data-two-section="true"\]\[data-two-section-compact="true"\]\s*\.speed-dial-toolbar-inner\s*,/,
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\[data-search-stuck="true"\]\s*\.speed-dial-stuck-band\s*\{/,
	];
	for (const marker of markers) {
		const match = marker.exec(cssNoComments);
		expect(match).not.toBeNull();
		expect(enclosingMedia(cssNoComments, match?.index ?? 0)).toBeNull();
	}

	// Classic tablet stays classic: no compact two-section attribute applies,
	// and the toolbar's compact tier still comes from its measured width.
	expect(cssNoComments).not.toMatch(
		/@media \(max-width: 1024px\)\s*\{[^}]*data-two-section/,
	);
});

test("dashboard mobile/tablet keeps the fixed search and frost band visible at rest", () => {
	// The top stuck rules are presentation-gated, not hidden inside the 760px
	// media query, so tablet two-section gets the exact same fixed search.
	const topRule = cssNoComments.indexOf(
		'[data-speed-dial-frame][data-search-stuck-presentation="top"][data-search-stuck="true"]',
	);
	expect(topRule).toBeGreaterThan(-1);
	expect(enclosingMedia(cssNoComments, topRule)).toBeNull();
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-frame\]\[data-search-stuck-presentation="top"\]\[data-search-stuck="true"\]\s*\.speed-dial-search-anchor\s*> \[data-unified-search\] \{\s*position: fixed;\s*top: calc\(8px \+ env\(safe-area-inset-top, 0px\)\);/,
	);

	// Regression root cause: an idle will-change: transform on the home stack
	// made the stage a containing block for fixed descendants, anchoring the
	// stuck bar/band to the scrolled stage (y = -scrollTop). The stage is only
	// promoted while a flight actually presents (inline write in App).
	expect(cssNoComments).not.toMatch(
		/\[data-two-section="true"\]\s*\.speed-dial-home-stack\s*\{[^}]*will-change:\s*transform/s,
	);
	expect(appSource).toContain('stage.style.willChange = "transform"');
	expect(appSource).toContain('stage.style.willChange = ""');

	// The band is inside the stage (shares the flight stacking context) and
	// both compact two-section frame attrs drive its layout. Compact keeps
	// the live frost over the gliding badges: same treatment as the phone had.
	expect(appSource).toContain('className="speed-dial-stuck-band"');
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\[data-search-stuck="true"\]\s*\.speed-dial-stuck-band \{\s*height: calc\(\s*56px \+\s*var\(--speed-dial-mobile-stuck-drop\) \+\s*var\(--speed-dial-space-medium\)\s*\);/,
	);
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\[data-search-stuck="true"\]\s*\.speed-dial-stuck-band \{[^}]*backdrop-filter: blur\(var\(--search-frame-blur\)\)/,
	);
	expect(appSource).toContain(
		"searchStuckRef.current && stuckPresentationRef.current !== \"none\"",
	);

	// Compact two-section hides the compact Search button: the sticking bar is
	// the way in (classic desktop keeps the offscreen-bar button).
	expect(appSource).toContain(
		"searchBarSticks={\n\t\t\t\t\t\t\t\t\t\t\t\t\tsearchEnabled &&\n\t\t\t\t\t\t\t\t\t\t\t\t\t(compactViewport || twoSectionLayout)\n\t\t\t\t\t\t\t\t\t\t\t\t}",
	);
});

test("desktop two-section parks the search under the navbar and unsticks home", () => {
	// Locked right below the 56px navbar at the same 4px air as mobile, at
	// its natural hero width (centered, not stretched full-width).
	expect(
		DESKTOP_SEARCH_STUCK_TOP_PX,
	).toBe(TWO_SECTION_TOOLBAR_HEIGHT_PX + SEARCH_STUCK_GAP_PX);
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-frame\]\[data-search-stuck-presentation="under-navbar"\]\[data-search-stuck="true"\]\s*\.speed-dial-search-anchor\s*> \[data-unified-search\] \{\s*position: fixed;\s*top: var\(--speed-dial-desktop-stuck-top\);\s*left: 0;\s*right: 0;/,
	);
	const underNavbarAt = cssNoComments.indexOf(
		'[data-search-stuck-presentation="under-navbar"][data-search-stuck="true"]',
	);
	const underNavbarBlock = cssNoComments.slice(
		underNavbarAt,
		cssNoComments.indexOf("}", underNavbarAt),
	);
	// No width override: the inline min(420px, 100%) hero width stays and
	// margin-inline:auto centers it.
	expect(underNavbarBlock).not.toContain("width: auto");
	expect(underNavbarBlock).toContain("margin-inline: auto;");
	// The desktop band covers the navbar + parked bar and fades below. It
	// keeps the masked tint without a live full-width backdrop blur: blurring
	// moving desktop cards every frame blew the frame budget.
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-frame\]\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)\[data-search-stuck="true"\]\s*\.speed-dial-stuck-band \{[^}]*height: calc\(\s*var\(--speed-dial-desktop-stuck-top\) \+\s*56px \+\s*var\(--speed-dial-space-medium\)\s*\);[^}]*backdrop-filter: none;/,
	);
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-frame\]\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)\[data-search-stuck="true"\]\s*\.speed-dial-stuck-band \{[^}]*background: color-mix\(in srgb, var\(--background\)/,
	);
	// The stage glides down by that clearance with a composited transform so
	// the first grid row starts below the parked bar; height, scroll extent
	// and the grid's own rest offset stay untouched.
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-frame\]\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)\[data-search-stuck="true"\]\s*\[data-folder-pager-stage="true"\] \{\s*transform: translateY\(var\(--speed-dial-desktop-stuck-clearance\)\);\s*\}/,
	);
	expect(cssNoComments).not.toMatch(
		/\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)\s*\[data-folder-pager-stage="true"\] \{\s*padding-top: calc\(/,
	);
	expect(cssSource).toContain(
		"--speed-dial-desktop-stuck-top: calc(56px + var(--speed-dial-stuck-gap));",
	);
	expect(cssSource).toContain(
		"--speed-dial-desktop-stuck-clearance: calc(\n\t\t\tvar(--speed-dial-stuck-gap) + 56px\n\t\t);",
	);

	// Unstick threshold on the way home: with the hero anchor reaching its
	// natural slot, scrolling back below the lock clears stuck again.
	const anchorTopAtRest = 100;
	const lockTop = searchStuckLockTopPx("under-navbar");
	const stuckThreshold = 0 + anchorTopAtRest - lockTop;
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: anchorTopAtRest,
			anchorHeight: 56,
			lockTopPx: lockTop,
		}),
	).toBe(false);
	expect(stuckThreshold).toBe(40);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: anchorTopAtRest - stuckThreshold,
			anchorHeight: 56,
			lockTopPx: lockTop,
		}),
	).toBe(true);

	// The navbar stays with the parked bar during the return flight, then
	// exits once the bar unsticks back into the hero.
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: false,
			searchStuck: true,
			gridSectionActive: true,
			flightDirection: "to-hero",
		}),
	).toBe(true);
	expect(
		navbarEntranceVisible({
			enabled: true,
			compactViewport: false,
			searchStuck: false,
			gridSectionActive: false,
			flightDirection: "to-hero",
		}),
	).toBe(false);
});

test("hover wash uses the same settings face/classes in Flat and Glass", () => {
	// One face element, one segment class string shared by Search and Settings.
	expect(toolbarActionsSource).toMatch(
		/<MorphSegment[\s\S]*?face=\{face\}[\s\S]*?className=\{segment\}/,
	);
	expect(toolbarActionsSource).not.toContain("morphSegment");
	expect(morphSource).toContain('variant="ghost"');
	expect(morphSource).toContain('size="icon"');
	expect(morphSource).toContain("{face}");
	// The single hover selector matches the nested morph button too, and the
	// divider hides for either button's hover/active/focus.
	expect(cssSource).toMatch(
		/\[data-toolbar-actions\]\s*button:is\(:hover, :active, :focus-visible\)\s*\.toolbar-action-hover \{\s*opacity: 1;/,
	);
	expect(cssSource).toMatch(
		/\[data-toolbar-actions\]:has\(button:is\(:hover, :active, :focus-visible\)\)\s*\[data-toolbar-action-divider\] \{\s*opacity: 0;/,
	);
	// The nested morph segment gets the same capsule end as the direct
	// sibling segment instead of inheriting a 0 radius from its track wrapper.
	expect(globalsSource).toContain(
		"border-top-left-radius: var(--ktab-toolbar-radius);",
	);
	// Both action segments keep the same transparent border on every side, so
	// the shared hover wash computes to the exact same box on Search and
	// Settings (the group seam used to strip Settings' left border).
	expect(globalsSource).toMatch(
		/\.ktab-button-group\[data-toolbar-actions="true"\] > \[data-slot="button"\] \{\s*border-left-width: 1px;\s*\}/,
	);
});
