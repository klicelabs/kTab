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
	DESKTOP_FOLDER_TABS_BOTTOM_PX,
	DESKTOP_SEARCH_STUCK_GAP_PX,
	DESKTOP_SEARCH_STUCK_TOP_PX,
	isMobileSearchStuck,
	isSearchStuck,
	MOBILE_SEARCH_STUCK_TOP_PX,
	SEARCH_STUCK_GAP_PX,
	searchStuckLockTopPx,
	searchStuckPresentation,
} from "../src/components/newtab/search/search-access";
import {
	desktopSearchHandoffScrollTop,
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
	expect(DESKTOP_FOLDER_TABS_BOTTOM_PX).toBe(
		TWO_SECTION_TOOLBAR_HEIGHT_PX - 10,
	);
	expect(DESKTOP_SEARCH_STUCK_GAP_PX).toBe(44);
	expect(DESKTOP_SEARCH_STUCK_TOP_PX).toBe(
		DESKTOP_FOLDER_TABS_BOTTOM_PX + DESKTOP_SEARCH_STUCK_GAP_PX,
	);
	expect(DESKTOP_SEARCH_STUCK_TOP_PX).toBe(90);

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
	// Two-section: compact (phone + tablet) top; desktop parks below navbar.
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
	expect(searchStuckLockTopPx("under-navbar")).toBe(90);

	// Lock-point behavior: mobile sticks as soon as its anchor reaches 8px,
	// desktop only once the anchor reaches 90px below the frame top.
	expect(
		isMobileSearchStuck({ enabled: true, anchorTop: 8, anchorHeight: 56 }),
	).toBe(true);
	expect(
		isMobileSearchStuck({ enabled: true, anchorTop: 9, anchorHeight: 56 }),
	).toBe(false);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: 91,
			anchorHeight: 56,
			lockTopPx: searchStuckLockTopPx("under-navbar"),
		}),
	).toBe(false);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: 90,
			anchorHeight: 56,
			lockTopPx: searchStuckLockTopPx("under-navbar"),
		}),
	).toBe(true);

	// Desktop two-section handoff: at the grid rest the parked bar stays
	// stuck and rides up under the toolbar as the grid scrolls; it hands
	// off to the compact Search segment beside Settings only at the
	// geometric swap point — one exit travel (90px: parked top) past the
	// rest, where the parked bar's bottom meets the toolbar's bottom.
	const gridRest = 772;
	const handoff = desktopSearchHandoffScrollTop(gridRest);
	expect(handoff).toBe(gridRest + 90);
	expect(gridRest >= handoff).toBe(false);
	expect(handoff + 1 >= handoff).toBe(true);
	// The parked bar slides out with the scroll (JS exit translate in
	// native sync + capped flight pin) and is hidden exactly at the swap.
	expect(appSource).toContain("writeDesktopSearchExit");
	expect(appSource).toContain("SECTION_DESKTOP_SEARCH_EXIT_PX");
	expect(cssNoComments).toMatch(
		/\[data-stuck-anchor="under-navbar-compact"\][\s\S]*?visibility: hidden;/,
	);

	// App writes the presentation as a frame attribute and keeps the flight
	// counter-translation active for desktop stuck bars too.
	expect(appSource).toContain(
		"data-search-stuck-presentation={stuckPresentation}",
	);
	expect(appSource).toContain('stuckPresentationRef.current !== "none"');
	expect(appSource).toContain('"data-search-compact"');
	expect(appSource).toContain("desktopSearchHandoffScrollTop(gridThreshold)");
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
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\[data-grid-clamped="true"\]\s*\.speed-dial-two-section-grid\s*\{/,
		/\[data-speed-dial-frame\]\[data-two-section-compact="true"\]\s*\.speed-dial-floating-actions\s*\{/,
		/\[data-speed-dial-frame\]\[data-two-section="true"\]\[data-two-section-compact="true"\]\s*\.speed-dial-toolbar-inner\s*,/,
		/\[data-two-section-compact="true"\]\s*\.speed-dial-stuck-band\[data-stuck-band\]\s*\{/,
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
		'.speed-dial-search-anchor[data-stuck-anchor="top"]',
	);
	expect(topRule).toBeGreaterThan(-1);
	expect(enclosingMedia(cssNoComments, topRule)).toBeNull();
	expect(cssNoComments).toMatch(
		/\.speed-dial-search-anchor\[data-stuck-anchor="top"\]\s*> \[data-unified-search\] \{\s*position: fixed;\s*top: calc\(8px \+ env\(safe-area-inset-top, 0px\)\);/,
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
		/\[data-two-section-compact="true"\]\s*\.speed-dial-stuck-band\[data-stuck-band\] \{[^}]*height: calc\(\s*56px \+\s*var\(--speed-dial-mobile-stuck-drop\) \+\s*var\(--speed-dial-space-medium\)\s*\);/,
	);
	// Permanent frost: the blur is ON the stuck rule itself (from the flip
	// frame, every stuck frame) at the measured band radius. Device
	// traces showed the idle-gated frost arriving ~1s late and vanishing
	// mid-scroll; the smaller band radius + brightness keeps the
	// permanent re-filter cadence-neutral, and no JS timer lifecycle
	// remains to churn per scroll event.
	expect(cssNoComments).toMatch(
		/\[data-two-section-compact="true"\]\s*\.speed-dial-stuck-band\[data-stuck-band\] \{[^}]*backdrop-filter: blur\(var\(--stuck-band-blur\)\)\s*brightness\(var\(--stuck-band-brightness\)\)/,
	);
	expect(cssNoComments).not.toMatch(
		/\.speed-dial-stuck-band\[data-stuck-band\]\[data-band-frost\] \{/,
	);
	expect(appSource).not.toContain("scheduleBandFrost");
	expect(appSource).not.toContain("data-band-frost");
	expect(appSource).toContain(
		'searchStuckRef.current && stuckPresentationRef.current !== "none"',
	);

	// Compact two-section hides the compact Search button: the sticking bar is
	// the way in (classic desktop keeps the offscreen-bar button).
	expect(appSource).toContain(
		"searchBarSticks={\n\t\t\t\t\t\t\t\t\t\t\t\t\tsearchEnabled &&\n\t\t\t\t\t\t\t\t\t\t\t\t\t(compactViewport || twoSectionCompact)\n\t\t\t\t\t\t\t\t\t\t\t\t}",
	);
});

test("desktop two-section parks the search under the navbar, then hands it to Settings", () => {
	// The bar stays fixed right below the navbar while the grid sits at its
	// top; once the grid scrolls past its rest, data-search-compact hides the
	// fixed bar and the compact Search segment beside Settings takes over.
	expect(
		searchStuckPresentation({
			twoSectionLayout: true,
			compactViewport: false,
			twoSectionCompact: false,
		}),
	).toBe("under-navbar");
	expect(DESKTOP_SEARCH_STUCK_TOP_PX).toBe(
		DESKTOP_FOLDER_TABS_BOTTOM_PX + DESKTOP_SEARCH_STUCK_GAP_PX,
	);
	expect(cssNoComments).toMatch(
		/\.speed-dial-search-anchor\[data-stuck-anchor="under-navbar"\]\s*> \[data-unified-search\] \{\s*position: fixed;\s*top: var\(--speed-dial-desktop-stuck-top\);\s*left: 0;\s*right: 0;/,
	);
	// The page search stays instant; only the toolbar compact Search carries
	// the restored morph. No opacity/transform tween on the parked page bar.
	expect(cssNoComments).not.toMatch(
		/\.speed-dial-search-anchor\[data-stuck-anchor="under-navbar"\][^{]*\{[^}]*transition:/,
	);
	// No frame-level stuck attr remains anywhere in the stylesheet: every
	// stuck-gated rule is scoped to the element it styles, so the flip
	// invalidates only those subtrees (device hitch measured 50-90ms).
	expect(cssNoComments).not.toContain('[data-search-stuck="true"]');
	// The compact Search exit rides the frame attribute instead of waiting for
	// the post-flight React compactSearch sync: the collapsed track, exit glyph,
	// divider fade and pointer guard all key off data-search-compact="false".
	expect(cssNoComments).toMatch(
		/\[data-search-stuck-presentation="under-navbar"\]\s*\[data-speed-dial-app-toolbar\]\[data-search-compact="false"\]\s*\[data-toolbar-actions="true"\]\s*\[data-morph-segment="true"\] \{\s*grid-template-columns: 0fr !important;\s*transition: grid-template-columns 180ms var\(--ease-drawer\) !important;/,
	);
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-app-toolbar\]\[data-search-compact="false"\][\s\S]*?\[data-compact-search-control="true"\]\s*> span:last-child \{[^}]*opacity: 0 !important;[^}]*clip-path: inset\(0 0 0 100%\) !important;/,
	);
	expect(cssNoComments).toMatch(
		/\[data-speed-dial-app-toolbar\]\[data-search-compact="false"\][\s\S]*?\[data-toolbar-action-divider="true"\] \{\s*opacity: 0;/,
	);
	// No band or blur on desktop — only the parked bar itself.
	expect(cssNoComments).not.toMatch(
		/\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)[^{]*\.speed-dial-stuck-band/,
	);
	// The stage glides down by the parked clearance while stuck (even after
	// the bar hands off to the compact icon, because the stuck flag stays on)
	// so the grid never jumps mid-scroll.
	expect(cssNoComments).toMatch(
		/\[data-two-section="true"\]:not\(\s*\[data-two-section-compact="true"\]\s*\)\s*\[data-folder-pager-stage="true"\]\[data-stuck-pager\] \{\s*transform: translateY\(var\(--speed-dial-desktop-stuck-clearance\)\);/,
	);
	expect(cssSource).toContain("--speed-dial-desktop-folder-tabs-bottom: 46px;");
	expect(cssSource).toContain("--speed-dial-desktop-stuck-gap: 44px;");
	expect(cssSource).toContain(
		"--speed-dial-desktop-stuck-top: calc(\n\t\t\tvar(--speed-dial-desktop-folder-tabs-bottom) +\n\t\t\t\tvar(--speed-dial-desktop-stuck-gap)\n\t\t);",
	);
	expect(cssSource).toContain(
		"--speed-dial-desktop-stuck-clearance: calc(\n\t\t\tvar(--speed-dial-desktop-folder-tabs-bottom) +\n\t\t\t\tvar(--speed-dial-desktop-stuck-gap) +\n\t\t\t\tvar(--speed-dial-desktop-stuck-gap) -\n\t\t\t\tvar(--speed-dial-space-medium)\n\t\t);",
	);
	// Desktop two-section does not hide the compact Search segment permanently:
	// it appears once compactSearch flips on the grid-scroll handoff.
	expect(appSource).toContain(
		"searchBarSticks={\n\t\t\t\t\t\t\t\t\t\t\t\t\tsearchEnabled &&\n\t\t\t\t\t\t\t\t\t\t\t\t\t(compactViewport || twoSectionCompact)\n\t\t\t\t\t\t\t\t\t\t\t\t}",
	);
	expect(appSource).toContain(
		"const showCompactSearch =\n\t\t\tcontrols.showToolbar && !searchBarSticks;",
	);

	// The navbar stays with the parked bar on the way home until the search
	// unsticks back into the hero flow.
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
	// Both toolbar action segments carry no border box: the ghost Button's
	// 1px transparent border painted a dark arc on the Liquid Glass capsule
	// end and offset the Search face from Settings. Stripping it on both keeps
	// the capsule clean and the shared hover wash on the exact same box.
	expect(globalsSource).toMatch(
		/\.ktab-button-group\[data-toolbar-actions="true"\] > button\[data-slot="button"\],[\s\S]*?border: 0;\s*\}/,
	);
	expect(globalsSource).not.toContain("border-left-width: 1px;");
});
