/**
 * Compact folder swipe (lib/folder-swipe.ts): horizontal intent, neighbour
 * paging without wrap-around, and the blocked-start contract — a touch that
 * begins inside a container with its own horizontal scroll (pill carousel,
 * Quick Links rail, any genuinely sideways-scrolling ancestor), a widget
 * slot, an editable field, or the floating chrome never pages between
 * folders.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import {
	FOLDER_SWIPE_COMMIT_FRACTION,
	FOLDER_SWIPE_EDGE_RESISTANCE,
	FOLDER_SWIPE_INTENT_PX,
	folderSwipeDragOffset,
	folderSwipeIntent,
	isFolderSwipeBlockedStart,
	neighborRootId,
	shouldCommitSwipe,
	swipeVelocityX,
} from "../src/lib/folder-swipe";

const { window } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
);
Object.assign(globalThis, {
	window,
	document: window.document,
	Element: window.Element,
});
// Generic own-scroll detection reads the computed overflow-x; the harness
// keys it off a dataset flag so each element can opt in.
Object.assign(globalThis, {
	getComputedStyle: (element: Element) => ({
		overflowX:
			(element as HTMLElement).dataset?.ownScroll === "true"
				? "auto"
				: "visible",
	}),
});

const document = window.document;

function el(html: string): HTMLElement {
	const host = document.createElement("div");
	host.innerHTML = html;
	document.body.append(host);
	return host.firstElementChild as HTMLElement;
}

function sized(element: HTMLElement, scrollWidth: number, clientWidth: number) {
	Object.defineProperties(element, {
		scrollWidth: { configurable: true, value: scrollWidth },
		clientWidth: { configurable: true, value: clientWidth },
	});
	return element;
}

// ---- Neighbour paging -----------------------------------------------------

test("neighbour paging steps without wrapping at either end", () => {
	const ids = ["speed-dial", "design", "dev"];
	expect(neighborRootId(ids, "speed-dial", "next")).toBe("design");
	expect(neighborRootId(ids, "design", "previous")).toBe("speed-dial");
	expect(neighborRootId(ids, "speed-dial", "previous")).toBeNull();
	expect(neighborRootId(ids, "dev", "next")).toBeNull();
	expect(neighborRootId(ids, "missing", "next")).toBeNull();
});

// ---- Blocked starts: own horizontal scroll --------------------------------

test("a touch starting on the pill carousel never pages", () => {
	const pill = el(
		'<div data-toolbar-pill-carousel="true"><button type="button">Design</button></div>',
	);
	expect(isFolderSwipeBlockedStart(pill.querySelector("button"), null)).toBe(
		true,
	);
});

test("a touch starting in the Quick Links rail never pages", () => {
	const rail = el(
		'<nav data-quick-links="true"><div><a href="https://example.com">L</a></div></nav>',
	);
	expect(isFolderSwipeBlockedStart(rail.querySelector("a"), null)).toBe(true);
});

test("a touch starting in any sideways-scrolling ancestor never pages", () => {
	const scroller = sized(
		el('<div data-own-scroll="true"><span>chip</span></div>'),
		400,
		200,
	);
	expect(isFolderSwipeBlockedStart(scroller.querySelector("span"), null)).toBe(
		true,
	);
	// A comfortable fit (nothing actually overflows) does not block.
	const fitting = sized(
		el('<div data-own-scroll="true"><span>chip</span></div>'),
		200,
		200,
	);
	expect(isFolderSwipeBlockedStart(fitting.querySelector("span"), null)).toBe(
		false,
	);
});

// ---- Blocked starts: slots, fields, chrome --------------------------------

test("widget slots, editable fields, and floating chrome never page", () => {
	const widget = el(
		'<div data-widget-slot-id="weather"><span>72°</span></div>',
	);
	expect(isFolderSwipeBlockedStart(widget.querySelector("span"), null)).toBe(
		true,
	);
	const field = el('<label><input type="text"></label>');
	expect(isFolderSwipeBlockedStart(field.querySelector("input"), null)).toBe(
		true,
	);
	const trigger = el(
		'<button type="button" data-settings-ui="true">⚙</button>',
	);
	expect(isFolderSwipeBlockedStart(trigger, null)).toBe(true);
	const dialog = el('<div role="dialog"><p>menu</p></div>');
	expect(isFolderSwipeBlockedStart(dialog.querySelector("p"), null)).toBe(true);
});

// ---- Continuous pager math --------------------------------------------------

test("horizontal intent locks early and only when clearly sideways", () => {
	expect(folderSwipeIntent(-(FOLDER_SWIPE_INTENT_PX - 1), 0)).toBeNull();
	expect(folderSwipeIntent(-FOLDER_SWIPE_INTENT_PX, 0)).toBe("next");
	expect(folderSwipeIntent(FOLDER_SWIPE_INTENT_PX, 0)).toBe("previous");
	// Mostly vertical (scroll start) never locks.
	expect(folderSwipeIntent(-30, 40)).toBeNull();
	// Slightly diagonal still locks.
	expect(folderSwipeIntent(-60, 30)).toBe("next");
});

test("drag offset follows the finger, resisted past the ends", () => {
	expect(folderSwipeDragOffset(-200, true)).toBe(-200);
	expect(folderSwipeDragOffset(120, true)).toBe(120);
	expect(folderSwipeDragOffset(-200, false)).toBe(
		-200 * FOLDER_SWIPE_EDGE_RESISTANCE,
	);
});

test("release commits by distance past the fraction of the stage", () => {
	const width = 412;
	const far = width * FOLDER_SWIPE_COMMIT_FRACTION + 1;
	expect(
		shouldCommitSwipe({
			deltaX: -far,
			velocityX: 0,
			width,
			direction: "next",
			hasNeighbor: true,
		}),
	).toBe(true);
	expect(
		shouldCommitSwipe({
			deltaX: -(far - 1),
			velocityX: 0,
			width,
			direction: "next",
			hasNeighbor: true,
		}),
	).toBe(false);
	// Opposite direction mirrors.
	expect(
		shouldCommitSwipe({
			deltaX: far,
			velocityX: 0,
			width,
			direction: "previous",
			hasNeighbor: true,
		}),
	).toBe(true);
});

test("a fast flick commits a shorter drag; a slow short drag snaps back", () => {
	const base = { width: 412, direction: "next" as const, hasNeighbor: true };
	// 80px at 1.2px/ms toward next (finger moving left).
	expect(shouldCommitSwipe({ ...base, deltaX: -80, velocityX: -1.2 })).toBe(
		true,
	);
	// Same travel, crawling: no commit.
	expect(shouldCommitSwipe({ ...base, deltaX: -80, velocityX: -0.1 })).toBe(
		false,
	);
	// Fast but barely moved: below the minimum progress, never pages.
	expect(shouldCommitSwipe({ ...base, deltaX: -20, velocityX: -2 })).toBe(
		false,
	);
	// Moving AWAY from the neighbour never velocity-commits to it — but a
	// drag already past the distance fraction commits on distance alone.
	expect(shouldCommitSwipe({ ...base, deltaX: -80, velocityX: 1.5 })).toBe(
		false,
	);
	expect(shouldCommitSwipe({ ...base, deltaX: -200, velocityX: 1.5 })).toBe(
		true,
	);
});

test("no neighbour, no commit — at any distance or velocity", () => {
	expect(
		shouldCommitSwipe({
			deltaX: -400,
			velocityX: -3,
			width: 412,
			direction: "next",
			hasNeighbor: false,
		}),
	).toBe(false);
});

test("velocity reads the trailing window, not stale travel", () => {
	const now = 1000;
	// Travelled early, then held: velocity ~0 despite total distance.
	expect(
		swipeVelocityX(
			[
				{ x: 350, t: 600 },
				{ x: 200, t: 650 },
				{ x: 200, t: 950 },
				{ x: 200, t: now },
			],
			now,
		),
	).toBe(0);
	// Steady leftward flick inside the window: signed px/ms.
	expect(
		swipeVelocityX(
			[
				{ x: 350, t: 900 },
				{ x: 250, t: 950 },
				{ x: 150, t: now },
			],
			now,
		),
	).toBeCloseTo(-2);
	// Degenerate samples never poison the math.
	expect(swipeVelocityX([], now)).toBe(0);
	expect(swipeVelocityX([{ x: 10, t: now }], now)).toBe(0);
});

test("plain page content is free to swipe", () => {
	const card = el(
		'<div class="dial-cell"><a href="https://example.com">Tile</a></div>',
	);
	expect(isFolderSwipeBlockedStart(card.querySelector("a"), card)).toBe(false);
	const blank = el("<main><p>hero</p></main>");
	expect(isFolderSwipeBlockedStart(blank.querySelector("p"), blank)).toBe(
		false,
	);
	expect(isFolderSwipeBlockedStart(null, null)).toBe(true);
});

// ---- Continuous pager frame budget -------------------------------------------
//
// 120fps drag contract (card 43e8f812): the pointermove path records and
// coalesces, one vsync frame writes; neighbour/preload/layout work happens
// at lock or idle, never per move; Glass backdrops freeze while dragging;
// the pill override never re-renders App. These are source contracts over
// the shipped hook/App/CSS the same way verify-flight-frame-budget pins
// the pager warm-up path.

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);
const pagerHookSrc = read("../src/hooks/use-folder-pager.ts");
const appSrc = read("../entrypoints/newtab/App.tsx");
const toolbarSrc = read(
	"../src/components/newtab/toolbar/navigation-toolbar.tsx",
);
const pagerDisplayStoreSrc = read("../src/stores/pager-display-store.ts");
const productCssSrc = read("../../../packages/ui/src/styles/product.css");

function sliceBetween(source: string, start: string, end: string): string {
	const from = source.indexOf(start);
	const to = source.indexOf(end, from + start.length);
	expect(from).toBeGreaterThan(-1);
	expect(to).toBeGreaterThan(from);
	return source.slice(from, to);
}

test("pointermove records the delta; one vsync frame writes the transform", () => {
	const move = sliceBetween(
		pagerHookSrc,
		"function onPointerMove",
		"function onPointerUp",
	);
	// The move handler itself writes no style and derives nothing: it
	// records velocity samples + the latest delta and schedules a frame.
	expect(move).toContain("gesture.pendingDeltaX = deltaX");
	expect(move).toContain("scheduleDragFrame(gesture)");
	expect(move).not.toContain("style.transform");
	expect(pagerHookSrc).toContain("window.requestAnimationFrame");
	// The frame write rounds to whole pixels (stable compositor texture).
	const apply = sliceBetween(
		pagerHookSrc,
		"const applyDragOffset",
		"const runDragFrame",
	);
	expect(apply).toContain("Math.round(");
	expect(apply).toContain("translate3d(");
	// Release/cancel land from the finger's final position, and both
	// settle paths cancel any pending frame before transitioning.
	const up = sliceBetween(
		pagerHookSrc,
		"function onPointerUp",
		"function onPointerCancel",
	);
	expect(up).toContain("applyDragOffset(gesture, event.clientX - gesture.startX)");
	const settleBack = sliceBetween(
		pagerHookSrc,
		"const settleBack",
		"const settleCommit",
	);
	expect(settleBack).toContain("cancelDragFrame(gesture)");
	expect(pagerHookSrc).toContain("window.cancelAnimationFrame");
});

test("neighbour and width resolve once at lock; the frame path reads no layout", () => {
	const move = sliceBetween(
		pagerHookSrc,
		"function onPointerMove",
		"function onPointerUp",
	);
	expect(move).toContain("gesture.neighborId = neighborRootId(");
	const frame = sliceBetween(
		pagerHookSrc,
		"const runDragFrame",
		"const scheduleDragFrame",
	);
	// Frame path: cached neighbour only — no lane re-derivation, no
	// clientWidth/layout read, no per-event menu query storm (the menu
	// check runs here, once per frame at most).
	expect(frame).toContain("gesture.neighborId");
	expect(frame).not.toContain("neighborRootId(");
	expect(frame).not.toContain("clientWidth");
	expect(frame).toContain('document.querySelector("[data-context-menu-portal]")');
	// Pre-lock moves never query the menu either: the check sits behind
	// horizontal intent, so vertical scrolls pay no DOM query per move.
	const lockGate = move.indexOf("if (!intent) return;");
	const menuCheck = move.indexOf('document.querySelector("[data-context-menu-portal]")');
	expect(lockGate).toBeGreaterThan(-1);
	expect(menuCheck).toBeGreaterThan(lockGate);
});

test("glass backdrops freeze only while dragging and restore at idle", () => {
	// Per-surface marks only: an ancestor attribute on the track would
	// invalidate the whole grid subtree at lock and at reset (measured
	// +100ms/+300ms at 4x CPU) — the hook must never set one.
	expect(pagerHookSrc).toContain('surface.dataset.pagerFrozen = "true"');
	expect(pagerHookSrc).toContain("delete surface.dataset.pagerFrozen");
	expect(pagerHookSrc).not.toContain("dataset.pagerDragging");
	// The freeze query is scoped to real Glass surfaces inside the track.
	expect(pagerHookSrc).toContain("[data-glass-role], .icon-glass-tile");
	// A cold neighbour mounts after the lock-time query (setSide render),
	// so the first drag frame re-freezes once to catch its surfaces.
	expect(pagerHookSrc).toContain("frozeColdNeighbor");
	// Cleanup clears the pill override even for an already-settling
	// gesture (whose settle timer cleanup cancels before clearDisplay).
	expect(pagerHookSrc).toContain("latestRef.current.onDisplayChange?.(null)");
	expect(productCssSrc).toContain('[data-pager-frozen="true"]');
	expect(productCssSrc).toContain("backdrop-filter: none !important");
	// Neighbour pages are paint-contained servers: the drag transform
	// moves rasterized pages instead of repainting two grids per frame.
	expect(productCssSrc).toContain("[data-folder-pager-neighbor]");
	expect(productCssSrc).toContain("contain: paint");
});

test("the mid-drag pill override never re-renders App", () => {
	expect(appSrc).not.toContain("pillActiveRootId");
	expect(appSrc).toContain("onDisplayChange: setPagerDisplayRootId");
	expect(pagerDisplayStoreSrc).toContain("usePagerDisplayStore");
	expect(toolbarSrc).toContain("usePagerDisplayStore");
	expect(toolbarSrc).toContain("pagerDisplayRootId ?? storeActiveRootId");
});

test("idle-preloaded neighbours decode at mount; cold neighbours at lock", () => {
	// Preload (idle) mounts decode thumbnails then — the lock frame must
	// not start a decode wave. A never-preloaded neighbour still undefer
	// at horizontal lock via pagerSide.
	expect(appSrc).toContain("pagerPreloaded={pagerPreloaded}");
	expect(appSrc).toContain("!pagerPreloaded &&");
	expect(appSrc).toContain("pagerSide !== slot");
});

test("commit rotation flushes the swap; the side clears after the paint", () => {
	const commit = sliceBetween(
		pagerHookSrc,
		"const settleCommit",
		"const suppressNextClick",
	);
	expect(commit).toContain("flushSync(() => {");
	expect(commit).toContain("setDeferSide(direction);");
	expect(commit).toContain("latestRef.current.onCommit(neighborId);");
	// setSide(null) stays OUTSIDE the flushSync: folding it in merges the
	// rotation render and the side-clear render into one long commit task
	// (measured worse max frame at 4x CPU). After the flush the DOM is
	// already correct (deferSide hides the new outer neighbour), so the
	// clear can land in a follow-up render after the landed frame paints.
	expect(commit.indexOf("setSide(null);")).toBeGreaterThan(
		commit.indexOf("resetTrack();"),
	);
});
