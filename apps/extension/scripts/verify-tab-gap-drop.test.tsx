/**
 * Tab-bar gap model — reorder lives in the GAPS, nesting lives on the tabs.
 * Run: cd apps/extension && bun test scripts/verify-tab-gap-drop.test.tsx
 *
 * The decisions live in lib/dnd as pure functions (tabDropTargetFor
 * geometry, resolveTabIntent hover intent, resolveTabDropAction commit)
 * and are asserted directly; FolderTabs renders whichever intent it is
 * handed. Tab-sourced drags routing into the grid coordinator (epoch
 * arming + background acceptance/refusal) are asserted through the
 * session. The DOM wiring (bar droppable → coordinator → decisions) is
 * covered by the live drag probe in the PR.
 */

import { afterEach, expect, test } from "bun:test";
import {
	clearActiveDrag,
	getActiveDrag,
	hasLiveGestureEpoch,
	resetGestureEpoch,
	resolveTabDropAction,
	resolveTabIntent,
	TAB_GAP_HALF,
	type TabBox,
	tabDropTargetFor,
	tabGapIndex,
} from "../src/lib/dnd";
import {
	createGridDndSession,
	type GridDndHandlers,
} from "../src/lib/grid-dnd-session";
import {
	clearFrozenDragGroup,
	clearGestureCapture,
} from "../src/lib/history-capture";
import type { ItemRef } from "../src/lib/item-order";

// ---- Pure geometry -------------------------------------------------------

// Two-pixel visual gaps, exactly like the real lane (`gap-0.5`).
const LANE: TabBox[] = [
	{ id: "a", left: 0, right: 100 },
	{ id: "b", left: 102, right: 202 },
	{ id: "c", left: 204, right: 304 },
];

test("the reorder slot spans a boundary, not the whole tab", () => {
	// A 10px slot centred on the a|b boundary (x=101).
	expect(TAB_GAP_HALF * 2).toBe(10);
	for (const x of [96, 98, 101, 104, 106]) {
		expect(tabDropTargetFor(x, LANE)).toEqual({
			kind: "gap",
			key: "b",
			position: "before",
		});
	}
});

test("a gap wins even where it overlaps the neighbouring tab's own padding", () => {
	// x=97 is inside tab a's box (0..100) and inside the slot: the gap must
	// win, or the pointer would have to thread a 2px slot to reorder.
	expect(tabDropTargetFor(97, LANE)).toEqual({
		kind: "gap",
		key: "b",
		position: "before",
	});
	// x=105 is inside tab b's box (102..202) and inside the same slot.
	expect(tabDropTargetFor(105, LANE)).toEqual({
		kind: "gap",
		key: "b",
		position: "before",
	});
});

test("the body of a tab nests", () => {
	expect(tabDropTargetFor(50, LANE)).toEqual({ kind: "nest", id: "a" });
	expect(tabDropTargetFor(150, LANE)).toEqual({ kind: "nest", id: "b" });
	expect(tabDropTargetFor(250, LANE)).toEqual({ kind: "nest", id: "c" });
});

test("the lane ends are slots too, so a tab can go first or last", () => {
	expect(tabDropTargetFor(3, LANE)).toEqual({
		kind: "gap",
		key: "a",
		position: "before",
	});
	expect(tabDropTargetFor(301, LANE)).toEqual({
		kind: "gap",
		key: "c",
		position: "after",
	});
	// Past the end of the lane still appends at the end.
	expect(tabDropTargetFor(900, LANE)).toEqual({
		kind: "gap",
		key: "c",
		position: "after",
	});
});

test("an empty lane has no target", () => {
	expect(tabDropTargetFor(10, [])).toBeNull();
});

test("a gap target maps to the index it inserts at", () => {
	expect(tabGapIndex(LANE, { key: "b", position: "before" })).toBe(1);
	expect(tabGapIndex(LANE, { key: "a", position: "before" })).toBe(0);
	expect(tabGapIndex(LANE, { key: "c", position: "after" })).toBe(3);
	expect(tabGapIndex(LANE, { key: "missing", position: "before" })).toBe(-1);
});

// ---- Intent + drop decisions ---------------------------------------------

const folder = (id: string): ItemRef => ({ kind: "folder", id });
const card = (id: string): ItemRef => ({ kind: "card", id });
const allRoots = { isRootFolder: () => true };

test("dragging a tab into a gap resolves the gap intent and commits once", () => {
	// c is last; the slot between a and b would put it there.
	expect(resolveTabIntent(101, folder("c"), LANE, allRoots)).toEqual({
		kind: "gap",
		key: "b",
		position: "before",
	});
	expect(resolveTabDropAction(101, folder("c"), LANE, allRoots)).toEqual({
		kind: "commit-gap",
		draggedId: "c",
		key: "b",
		position: "before",
	});
});

test("hovering the same gap repeatedly resolves the same intent", () => {
	// The component previews once per stamp; the decision underneath must
	// stay identical across the slot so the stamp can dedupe it.
	for (const x of [99, 100, 103]) {
		expect(resolveTabIntent(x, folder("c"), LANE, allRoots)).toEqual({
			kind: "gap",
			key: "b",
			position: "before",
		});
	}
});

test("dragging a tab onto the gap beside itself is not a move", () => {
	// a already sits immediately before b, so "insert before b" reproduces
	// the current order — no rail, no preview, no history entry.
	expect(resolveTabIntent(101, folder("a"), LANE, allRoots)).toBeNull();
	expect(resolveTabDropAction(101, folder("a"), LANE, allRoots)).toEqual({
		kind: "refused",
	});
});

test("dragging the last tab onto the end-of-lane slot is not a move either", () => {
	expect(resolveTabIntent(302, folder("c"), LANE, allRoots)).toBeNull();
});

test("dropping a tab back where it already sits is not a move", () => {
	// b is index 1; the slot before b inserts at index 1.
	expect(resolveTabIntent(101, folder("b"), LANE, allRoots)).toBeNull();
	expect(resolveTabDropAction(101, folder("b"), LANE, allRoots)).toEqual({
		kind: "refused",
	});
});

test("a tab body nests instead of reordering", () => {
	expect(resolveTabIntent(150, folder("a"), LANE, allRoots)).toEqual({
		kind: "nest",
		id: "b",
	});
	expect(resolveTabDropAction(150, folder("a"), LANE, allRoots)).toEqual({
		kind: "nest-folder",
		folderId: "b",
	});
});

test("dropping a folder on itself resolves blocked, never a drop", () => {
	const options = {
		...allRoots,
		canNestFolder: (folderId: string, targetId: string) =>
			folderId !== targetId,
	};
	expect(resolveTabIntent(150, folder("b"), LANE, options)).toEqual({
		kind: "blocked",
		id: "b",
	});
	expect(resolveTabDropAction(150, folder("b"), LANE, options)).toEqual({
		kind: "refused",
	});
});

test("dropping a folder on its own descendant resolves blocked with the same cue", () => {
	const options = {
		...allRoots,
		canNestFolder: (folderId: string, targetId: string) =>
			!(folderId === "a" && targetId === "c"),
	};
	expect(resolveTabIntent(250, folder("a"), LANE, options)).toEqual({
		kind: "blocked",
		id: "c",
	});
	expect(resolveTabDropAction(250, folder("a"), LANE, options)).toEqual({
		kind: "refused",
	});
});

test("a refused target stops being refused once the pointer moves on", () => {
	const options = {
		...allRoots,
		canNestFolder: (folderId: string, targetId: string) =>
			folderId !== targetId,
	};
	expect(resolveTabIntent(150, folder("b"), LANE, options)).toEqual({
		kind: "blocked",
		id: "b",
	});
	expect(resolveTabIntent(50, folder("b"), LANE, options)).toEqual({
		kind: "nest",
		id: "a",
	});
});

test("a non-root folder dropped in a gap is hoisted to the top level", () => {
	const options = { isRootFolder: () => false };
	expect(resolveTabIntent(101, folder("a"), LANE, options)).toEqual({
		kind: "gap",
		key: "b",
		position: "before",
	});
	expect(resolveTabDropAction(101, folder("a"), LANE, options)).toEqual({
		kind: "hoist-folder",
		draggedId: "a",
		key: "b",
		position: "before",
	});
});

test("a card over the tab bar nests into the nearest tab, never reorders", () => {
	expect(resolveTabIntent(101, card("card-1"), LANE, allRoots)).toEqual({
		kind: "nest",
		id: "b",
	});
	expect(resolveTabDropAction(101, card("card-1"), LANE, allRoots)).toEqual({
		kind: "nest-card",
		folderId: "b",
	});
});

// ---- Cross-surface routing (session) -------------------------------------

// A root folder lives only in the tab bar, so the bar is the only place that
// can arm the same-document gesture the grid insists on (D4/NPD-4). Without
// that the grid refuses every tab-originated drop as a foreign payload, which
// is exactly what used to make "drag a tab into the grid" silently do nothing.

afterEach(() => {
	resetGestureEpoch();
	clearGestureCapture();
	clearFrozenDragGroup();
	clearActiveDrag();
});

function makeTabSession() {
	const drops: ItemRef[] = [];
	const tabStarts: string[] = [];
	const handlers: GridDndHandlers = {
		onLiveReorder: () => undefined,
		onCombineCards: () => undefined,
		onDropOnFolder: () => undefined,
		onBackgroundDrop: (dragged) => drops.push(dragged),
		onOpenFolder: () => undefined,
		canNest: () => true,
		isInContainer: () => true,
	};
	const session = createGridDndSession({
		getContainerHandlers: () => handlers,
		onVisuals: () => undefined,
		feedAutoscroll: () => undefined,
		stopAutoscroll: () => undefined,
		resetAutoscrollContainer: () => undefined,
		springStart: () => undefined,
		springRestart: () => undefined,
		springCancel: () => undefined,
		startTabDrag: (folderId) => tabStarts.push(folderId),
	});
	return { session, drops, tabStarts };
}

test("a tab dragstart arms the same-document gesture, so the grid accepts the drop", () => {
	const { session, drops, tabStarts } = makeTabSession();
	expect(hasLiveGestureEpoch()).toBe(false);
	session.dragStart({ type: "tab", ref: folder("a") });
	expect(tabStarts).toEqual(["a"]);
	expect(hasLiveGestureEpoch()).toBe(true);
	expect(getActiveDrag()).toEqual({ kind: "folder", id: "a" });
	session.dragEnd(
		{ type: "grid-background", containerId: "root" },
		{ x: 50, y: 50 },
		null,
		false,
	);
	expect(drops).toEqual([{ kind: "folder", id: "a" }]);
	expect(getActiveDrag()).toBeNull();
});

test("the grid still refuses a tab payload with no same-document gesture", () => {
	const { session, drops } = makeTabSession();
	session.dragStart({ type: "tab", ref: folder("a") });
	// A foreign window's payload arrives with no epoch of its own.
	resetGestureEpoch();
	session.dragEnd(
		{ type: "grid-background", containerId: "root" },
		{ x: 50, y: 50 },
		null,
		false,
	);
	expect(drops).toEqual([]);
});
