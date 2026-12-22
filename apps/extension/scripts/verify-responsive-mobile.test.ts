/**
 * Mobile/responsive corrections (#15 rework): selection reveal, Settings
 * full-page shell, floating folder-pill carousel, free quick-link scroll,
 * plain photo credit, and long-press context menus that fit the viewport.
 *
 * These are contract tests over the shipped sources (the same style as
 * verify-sidebar-frost / verify-dial-grid-gutter): each correction is a
 * behavior of a specific rule or option, and the test fails if that rule or
 * option regresses, whatever the surrounding code looks like.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	isSearchStuck,
	MOBILE_SEARCH_STUCK_TOP_PX,
} from "../src/components/newtab/search/search-access";

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);

const productCss = read("../../../packages/ui/src/styles/product.css");
const toolbarPill = read("../../../packages/ui/src/product/toolbar-pill.tsx");
const navigationToolbar = read(
	"../src/components/newtab/toolbar/navigation-toolbar.tsx",
);
const quickLinks = read("../src/components/newtab/quick-links.tsx");
const backgroundLayer = read("../src/components/newtab/background-layer.tsx");
const contextMenu = read(
	"../../../packages/ui/src/components/motion/context-menu.tsx",
);
const responsive = read("../src/lib/responsive.ts");
const appEntry = read("../entrypoints/newtab/App.tsx");
const motionWorkspace = read(
	"../src/components/newtab/settings/settings-motion-workspace.tsx",
);
const settingsSidebar = read(
	"../src/components/newtab/settings/settings-sidebar.tsx",
);
const dialGridSrc = read("../src/components/newtab/dial-grid.tsx");
const dialCardSrc = read("../src/components/newtab/dial-card.tsx");
const folderPreviewCardSrc = read(
	"../src/components/newtab/folders/folder-preview-card.tsx",
);

test("touch reveals the selection checkbox only once selection exists", () => {
	// The old `@media (hover: none)` block forced every checkbox on at all
	// times on touch. It must be gone entirely: the three standing rules —
	// keyboard focus-visible, this card selected, selection mode active —
	// are the whole contract, and selection starts from the long-press menu.
	expect(productCss).not.toContain(
		"@media (hover: none) {\n\t.dial-card .selection-checkbox",
	);
	expect(productCss).toContain(
		'.dial-grid-wrap[data-selection-active="true"] .selection-checkbox',
	);
	expect(productCss).toContain(
		'.dial-card[data-selected="true"] .selection-checkbox',
	);
	expect(productCss).toContain(
		".dial-card:focus-within:has(:focus-visible) .selection-checkbox",
	);
	// And the grid really carries the active flag the rule keys on.
	const dialGrid = read("../src/components/newtab/dial-grid.tsx");
	expect(dialGrid).toContain("data-selection-active={selectedIds.length > 0");
});

test("compact folder pills are individual surfaces in a free scroller", () => {
	// No shared nav container on compact: a plain overflow-x-auto lane whose
	// children are per-folder glass surfaces (the spacious tier keeps its
	// single KtabGlassSurface shell).
	expect(toolbarPill).toContain('data-toolbar-pill-carousel="true"');
	expect(toolbarPill).toContain("overflow-x-auto");
	expect(toolbarPill).toContain("scrollbar-hidden");
	// Keyboard focus must be able to reach off-screen pills: each compact
	// pill reveals itself when focused — through the lane-local clamped
	// scroll, never scrollIntoView (which also scrolls ancestors and
	// shifted the whole page near the lane's end).
	expect(toolbarPill).toContain("scrollCarouselToTarget");
	expect(toolbarPill).not.toContain('inline: "center"');
	// Backstop: the page itself never scrolls sideways.
	expect(productCss).toContain("overflow-x: clip");
	// The spacious branch is untouched — one shell surface around the tabs.
	expect(toolbarPill).toContain('variant="toolbar"');
	// NavigationToolbar feeds the carousel every folder (no overflow split)
	// and renders no history group at all on the compact tier: the top bar
	// is the pills only, across the full width (both side lanes collapse).
	expect(navigationToolbar).toContain(
		"layout.compact ? sorted : sorted.slice(0, visibleCount)",
	);
	expect(navigationToolbar).toContain("layout.compact ? [] : sorted.slice");
	expect(navigationToolbar).toContain("{!layout.compact && (");
	expect(navigationToolbar).not.toContain("hideForward");
	expect(responsive).toContain('columns: "0 minmax(0,1fr) 0"');
});

test("compact pill surfaces have no internal padding around the trigger", () => {
	// The active wash used to float inset by TOOLBAR.groupPadding (3px),
	// which read as a glass ring around the active pill. On compact the
	// trigger fills the surface edge-to-edge instead: p-0 on the surface,
	// full surface height on the trigger. The spacious shell keeps its
	// inset group padding.
	expect(toolbarPill).toContain('data-compact-pill-surface="true"');
	expect(toolbarPill).toContain('"p-0"');
	expect(toolbarPill).toContain("compact && TOOLBAR.groupHeight");
	expect(toolbarPill).toContain("TOOLBAR.groupPadding");
});

test("compact settings float bottom-right, aligned with the photo credit", () => {
	// Same glass pill group, new corner: the actions slot leaves the top bar
	// and sits at bottom-right on compact, on the credit's 12px baseline,
	// clear of the safe area. The opt-in weather chip has no compact top
	// slot (pills only), and Go to Top stacks above the floating pill.
	expect(appEntry).toContain("speed-dial-floating-actions");
	expect(appEntry).toContain("speed-dial-weather-toolbar-slot");
	expect(productCss).toContain(".speed-dial-floating-actions");
	expect(productCss).toContain(
		"bottom: calc(12px + env(safe-area-inset-bottom, 0px))",
	);
	expect(productCss).toContain(".speed-dial-weather-toolbar-slot");
	expect(productCss).toContain('[data-go-to-top="true"]');
});

test("the workspace height tracks the visible viewport (dvh, not vh)", () => {
	// Regression (Galaxy/Vivaldi): 100vh is the LARGE viewport — with the
	// address bar showing, the frame was taller than the visible area, so
	// everything anchored to its bottom (floating Settings, photo credit,
	// the Settings panel's last section) was born off-screen. dvh follows
	// the visible viewport as the browser chrome appears/disappears.
	expect(motionWorkspace).toContain("h-dvh min-h-dvh");
	expect(motionWorkspace).not.toContain("h-screen");
	expect(motionWorkspace).not.toContain("w-screen");
	expect(productCss).toContain("height: 100dvh");
	const pageContextMenu = read(
		"../src/components/newtab/page-context-menu.tsx",
	);
	expect(pageContextMenu).toContain("min-h-dvh");
	expect(pageContextMenu).not.toContain("min-h-screen");
	const restMode = read("../src/components/newtab/rest-mode.tsx");
	expect(restMode).toContain("min-h-dvh");
	expect(restMode).not.toContain("min-h-screen");
});

test("compact settings scroll ends with respiro above the visible bottom", () => {
	// The scroll container is a true flex scroller (min-h-0 flex-1) and its
	// end padding clears the safe area, so the last section scrolls fully
	// into the visible viewport instead of ending under the browser chrome.
	expect(settingsSidebar).toContain(
		"settings-content-scroll scrollbar-hidden min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]",
	);
});

test("mobile search sticks exactly when its slot reaches the lock point", () => {
	// Above the lock point the bar is still travelling in flow; at/below it
	// the fixed position coincides with the natural one (no pop).
	const lockTopPx = MOBILE_SEARCH_STUCK_TOP_PX;
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: MOBILE_SEARCH_STUCK_TOP_PX + 40,
			anchorHeight: 56,
			lockTopPx,
		}),
	).toBe(false);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: MOBILE_SEARCH_STUCK_TOP_PX,
			anchorHeight: 56,
			lockTopPx,
		}),
	).toBe(true);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: -120,
			anchorHeight: 56,
			lockTopPx,
		}),
	).toBe(true);
	// A disabled bar has no laid-out anchor and never sticks.
	expect(
		isSearchStuck({
			enabled: false,
			anchorTop: -120,
			anchorHeight: 56,
			lockTopPx,
		}),
	).toBe(false);
	expect(
		isSearchStuck({
			enabled: true,
			anchorTop: -120,
			anchorHeight: 0,
			lockTopPx,
		}),
	).toBe(false);
});

test("mobile stuck search fixes the one bar above chips, desktop untouched", () => {
	// App drives the state from the anchor rect and flags the frame; the
	// visual engagement (fixed bar + chips gliding below it) is anchored on
	// the frame's stuck presentation mode, never on a global media query.
	expect(appEntry).toContain("data-stuck-anchor");
	expect(appEntry).toContain("data-search-stuck-presentation");
	expect(appEntry).toContain("isSearchStuck");
	expect(appEntry).toContain("searchStuckPresentation");
	expect(productCss).toContain(
		'.speed-dial-search-anchor[data-stuck-anchor="top"]',
	);
	// The glide distance is one named token (8px chrome + 56px bar + 4px
	// air) shared with the two-section compact stage padding that reserves it.
	expect(productCss).toContain("--speed-dial-mobile-stuck-drop: 68px");
	expect(productCss).toContain(
		"translateY(var(--speed-dial-mobile-stuck-drop))",
	);
	// Stacking order while stuck: the anchor subtree rises one step above
	// the app-toolbar layer so scrolled content passes under the bar (it
	// used to paint over it from the content layer), the open bar keeps the
	// search layer, and an open Settings panel covers the stuck bar again.
	expect(productCss).toContain(
		"z-index: calc(var(--speed-dial-layer-app-toolbar) + 1);",
	);
	expect(productCss).toContain("z-index: var(--speed-dial-layer-search);");
	expect(productCss).toContain(
		'[data-settings-sidebar-slot][data-settings-open="true"]',
	);
	// No Search button beside Settings where the bar itself sticks (mobile
	// and two-section); the compact button survives only in classic desktop
	// and where the bar is disabled + quick access is on.
	expect(appEntry).toContain(
		"const showCompactSearch =\n\t\t\tcontrols.showToolbar && !searchBarSticks;",
	);
	expect(appEntry).toContain("searchBarSticks={");
});

test("continuous folder pager is wired with the own-scroll exclusion", () => {
	// The gesture engine lives in the pager hook: touch-only, tablet tier
	// (not just compact — tablets page too), own-scroll/widget/editable
	// exclusions, and a hard abort when a long-press menu is open.
	const pagerHook = read("../src/hooks/use-folder-pager.ts");
	expect(pagerHook).toContain("isFolderSwipeBlockedStart");
	expect(pagerHook).toContain("folderSwipeIntent");
	expect(pagerHook).toContain("shouldCommitSwipe");
	expect(pagerHook).toContain('event.pointerType !== "touch"');
	expect(pagerHook).toContain('belowBreakpointQuery("tablet")');
	expect(pagerHook).toContain("[data-context-menu-portal]");
	// App owns the stage refs and commits instantly (the slide already
	// happened under the finger); the scroller keeps vertical pan native.
	expect(appEntry).toContain("useFolderPager");
	expect(appEntry).toContain("folderPagerTrackRef");
	expect(appEntry).toContain("data-folder-pager-stage");
	expect(appEntry).toContain("touch-pan-y");
	expect(appEntry).toContain("instant: true");
	// Slides are keyed by folder id so a commit rotates mounted instances
	// instead of remounting grids on the commit task; the new outer
	// neighbour's mount is deferred off that task.
	expect(appEntry).toContain("key={view.folderId}");
	expect(appEntry).toContain("pagerDeferSide");
	expect(pagerHook).toContain("setDeferSide(direction)");
});

test("compact quick links scroll free without a mandatory snap", () => {
	expect(quickLinks).toContain("dragFree: true");
	expect(quickLinks).toContain("skipSnaps: true");
	// The rail still owns only the horizontal axis and trims end-snap space.
	expect(quickLinks).toContain('axis: "x"');
	expect(quickLinks).toContain('containScroll: "trimSnaps"');
	expect(quickLinks).not.toContain("dragFree: false");
	expect(quickLinks).not.toContain("skipSnaps: false");
});

test("the photo credit drops its badge on mobile, plain text only", () => {
	// Badge (GlassSurface) hidden at ≤760px, plain credit shown there; the
	// desktop rendering keeps its shape above that width.
	expect(backgroundLayer).toContain('"max-[760px]:hidden"');
	expect(backgroundLayer).toContain('"hidden max-[760px]:flex"');
	// Legibility without a surface comes from the shared hero text shadow.
	expect(backgroundLayer).toContain("HERO_TEXT_SHADOW");
	expect(backgroundLayer).toContain("Photo by");
});

test("flat-mode hot paths stay off the per-frame paths", () => {
	// The grid is memoized: a pager commit must not re-render mounted
	// neighbour instances whose props did not change.
	expect(dialGridSrc).toContain("export const DialGrid = memo(DialGridImpl,");
	expect(dialGridSrc).toContain(
		"prev.navigation.direction !== next.navigation.direction",
	);
	// Offscreen neighbours defer thumbnail IDB reads/decodes until dragged
	// in — three mounted grids must not triple the decode work up front.
	expect(dialGridSrc).toContain("mediaDeferred");
	expect(dialCardSrc).toContain("if (mediaDeferred) return");
	expect(folderPreviewCardSrc).toContain("if (mediaDeferred) return");
	// An identity background filter (blur 0 / brightness 100) still forces a
	// full-screen filter layer on some engines; only apply real filters.
	expect(backgroundLayer).toContain("(blur ?? 0) > 0");
	// Stuck-search boundaries are measured once and re-measured only when the
	// layout changes (window resize or a ResizeObserver on the scroller and
	// its content) — never inside a scroll band on every frame (the rect read
	// there forced layout each frame and was the largest touch-scroll cost).
	expect(appEntry).not.toContain("BOUNDARY_BAND_PX");
	expect(appEntry).toContain("stuckScrollTop");
	expect(appEntry).toContain("measureBoundaries");
	expect(appEntry).toContain("layoutDirty");
	expect(appEntry).toContain("resizeObserver.observe(scrollContainer)");
});

test("the pill badge switches mid-gesture at the snap threshold", () => {
	// The pager reports the incoming folder once the dragged page crosses
	// the commit fraction; the override lives in pager-display-store and
	// NavigationToolbar subscribes (lane-local reveal follows), reverting
	// on snap-back. Keeping it out of App state means the crossing frame
	// re-renders the lane only, never the whole newtab tree.
	const pagerHook = read("../src/hooks/use-folder-pager.ts");
	expect(pagerHook).toContain("onDisplayChange");
	expect(pagerHook).toContain("FOLDER_SWIPE_COMMIT_FRACTION");
	expect(pagerHook).toContain("clearDisplay");
	expect(appEntry).not.toContain("pillActiveRootId");
	expect(appEntry).toContain("onDisplayChange: setPagerDisplayRootId");
	expect(navigationToolbar).toContain("usePagerDisplayStore");
	expect(navigationToolbar).toContain("pagerDisplayRootId ?? storeActiveRootId");
});

test("cold start paints the dark canvas first and commits the photo early", () => {
	// No white browser-default frame before the stylesheet: the document
	// starts class="dark", so the inline first-frame surface is dark too.
	const indexHtml = read("../entrypoints/newtab/index.html");
	expect(indexHtml).toContain("html{background:#171717}");
	// The wallpaper decode race: a slow full decode must not hold the
	// neutral frame hostage on every new tab.
	expect(backgroundLayer).toContain("Promise.race");
	expect(backgroundLayer).toContain('"slow"');
	// Neighbour preload starts delayed and is postponed by any input, out
	// of the startup and gesture windows.
	const pagerHook = read("../src/hooks/use-folder-pager.ts");
	expect(pagerHook).toContain("delay = window.setTimeout");
	expect(pagerHook).toContain(
		'window.addEventListener("pointerdown", postpone',
	);
	expect(pagerHook).toContain("}, 2000);");
});

test("search closes with the keyboard; settings never autofocuses on touch", () => {
	// Android keyboard dismissal does not blur the input: the visual
	// viewport regaining height while search is open is the cancel signal.
	const unifiedSearch = read(
		"../src/components/newtab/search/unified-search.tsx",
	);
	expect(unifiedSearch).toContain("visualViewport");
	expect(unifiedSearch).toContain('matchMedia("(pointer: coarse)")');
	expect(unifiedSearch).toContain("keyboardVisible");
	// Settings entry focus is fine-pointer only: on touch the compact
	// shell has no category button, so the old fallback focused the
	// search input and raised the keyboard on every entry.
	const settingsSidebar = read(
		"../src/components/newtab/settings/settings-sidebar.tsx",
	);
	expect(settingsSidebar).toContain('matchMedia("(pointer: fine)")');
	// The mobile back button wears the gear group's material + shape in
	// both appearances (glass when liquid, flat surface when flat).
	expect(settingsSidebar).toContain("GlassButtonGroup");
	expect(settingsSidebar).toContain('flatSurface("floating")');
	expect(settingsSidebar).toContain('ktabShape("toolbarGroup")');
});

test("preview-less cards use the design-system surface and a title-only center", () => {
	// No per-url decorative gradient anywhere in the fallback path.
	expect(dialCardSrc).not.toContain("softGradientFromString");
	expect(folderPreviewCardSrc).not.toContain("softGradientFromString");
	expect(productCss).toContain(".dial-card .thumb");
	expect(productCss).toContain("background-color: var(--card)");
	// Center carries the title alone (Vivaldi-style); the favicon lives in
	// the footer, so no giant center favicon/letter render remains.
	expect(dialCardSrc).toContain("dial-card-fallback-title");
	expect(dialCardSrc).not.toContain("icon-letter-mark");
	expect(productCss).toContain(".dial-card-fallback-title");
	// The pager stage keeps the top breathing room the grid stage's
	// negative safe-padding margin needs (hover/focus rings never clip).
	// The padding lives on the stage token (space-medium), shared by both
	// home modes — it also carries the navbar→first-row air.
	expect(appEntry).toContain('data-folder-pager-stage="true"');
	expect(appEntry).not.toContain("pt-3");
	expect(productCss).toContain(
		'[data-folder-pager-stage="true"] {\n\tpadding-top: var(--speed-dial-space-medium);',
	);
});

test("the empty-folder CTA never shows before the setup is ready", () => {
	// Without a usable mirror the first render is empty defaults; the CTA
	// is gated on hydration-or-mirror-seed so a folder with bookmarks can
	// never flash "Add a link" on open (deterministic device report).
	expect(appEntry).toContain("setupReady");
	expect(appEntry).toContain("setupSeededFromMirror");
	expect(appEntry).toContain("isEmpty && setupReady");
	const setupStore = read("../src/stores/setup-store.ts");
	expect(setupStore).toContain("setupSeededFromMirror = mirror !== null");
});

test("mobile padding grows while carousels bleed to a 12px inset", () => {
	// Dashboard gutter steps up on compact/tablet/phone (was 16/12px,
	// crowding the edges); the pill lane + quick-links rail bleed to 12px.
	expect(productCss).toContain("--speed-dial-lateral-gutter: 24px");
	expect(productCss).toContain("--speed-dial-lateral-gutter: 20px");
	expect(productCss).toContain(
		".speed-dial-home-stack .speed-dial-quick-links",
	);
	expect(productCss).toContain('[data-toolbar-pill-carousel="true"]');
	expect(productCss).toContain("padding-inline: 12px");
	// The toolbar container bleeds by the same 12px inset on compact.
	const navigationToolbar = read(
		"../src/components/newtab/toolbar/navigation-toolbar.tsx",
	);
	expect(navigationToolbar).toContain(
		"-mx-[calc(var(--speed-dial-lateral-gutter)_-_12px)]",
	);
});

test("search shell paints before its results list mounts", () => {
	const unifiedSearch = read(
		"../src/components/newtab/search/unified-search.tsx",
	);
	expect(unifiedSearch).toContain("resultsReady");
	expect(unifiedSearch).toContain(
		"startTransition(() => setResultsReady(true))",
	);
	// Phone GPUs pay less for the full-screen recession blur.
	expect(productCss).toContain("--search-frame-blur: 10px");
});

test("search position writes are deduped; settings prepares on gear intent", () => {
	const searchPosition = read(
		"../src/components/newtab/search/use-search-position.ts",
	);
	expect(searchPosition).toContain("lastWritten");
	expect(searchPosition).toContain("writeKey");
	const motionWorkspace = read(
		"../src/components/newtab/settings/settings-motion-workspace.tsx",
	);
	expect(motionWorkspace).toContain('closest("#settings-trigger")');
});

test("pager neighbours undefer media at lock and memo-skip the commit", () => {
	// The locked neighbour's thumbnails decode during the drag (not in the
	// commit frame), and neighbours carry a stable navigation identity so
	// the memoized grid skips them when the commit renders.
	expect(appEntry).toContain("pagerSide !== slot");
	expect(appEntry).toContain("pagerStableNavigation");
	expect(appEntry).toContain("slideNavigation ?? navigation");
});

test("long-press menus fit the viewport and grow 44px touch rows", () => {
	// A menu taller than a landscape phone must scroll inside its panel:
	// both the menu and its submenu cap their height/width to the viewport.
	const caps = contextMenu.match(/max-h-\[calc\(100dvh-16px\)\]/g) ?? [];
	expect(caps.length).toBeGreaterThanOrEqual(2);
	expect(contextMenu).toContain("overflow-y-auto");
	// Positioning still clamps inside the 8px viewport padding on both axes.
	expect(contextMenu).toContain("VIEWPORT_PADDING");
	expect(contextMenu).toContain("window.innerHeight - rect.height");
	expect(contextMenu).toContain("window.innerWidth - rect.width");
	// Touch rows reach the 44px minimum; desktop density is unchanged.
	expect(productCss).toContain(
		'[data-context-menu-portal] [data-context-menu-item="true"]',
	);
	expect(productCss).toContain("min-height: 44px");
});
