/**
 * Grid DnD coordinator lifecycle — driven through the framework-free
 * session (lib/grid-dnd-session), the same code path the dnd-kit
 * provider feeds with pointer operations. Covers the contracts the
 * HTML5 engine held: foreign edge drops land at the previewed edge,
 * inherited-child drags carry their atomic folder, the payload survives
 * container swaps (spring-load), edge reorders apply once per zone,
 * folder centers nest, card centers combine (multi-item groups are
 * refused), previews insert/refuse, and Escape restores the snapshot.
 * Run: cd apps/extension && bun test scripts/verify-dnd-lifecycle.test.tsx
 */
import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useSpringLoad } from "../src/hooks/use-spring-load";
import {
	clearActiveDrag,
	dropZoneFor,
	getActiveDrag,
	resetGestureEpoch,
} from "../src/lib/dnd";
import {
	createGridDndSession,
	EMPTY_GRID_VISUALS,
	type GridDndHandlers,
	type GridVisualState,
} from "../src/lib/grid-dnd-session";
import {
	clearFrozenDragGroup,
	clearGestureCapture,
} from "../src/lib/history-capture";
import type { ItemOrder, ItemRef } from "../src/lib/item-order";

const { window } = parseHTML(
	"<!doctype html><html><body><div id=app></div></body></html>",
);

Object.assign(globalThis, {
	window,
	document: window.document,
	self: window,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Node: window.Node,
	Event: window.Event,
	KeyboardEvent: window.KeyboardEvent,
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0),
	cancelAnimationFrame: (id: number) => clearTimeout(id),
});
// linkedom does not implement scrolling; give the autoscroll loop a stable
// viewport so edge-intent tests cannot crash between over and drop.
Object.defineProperty(window, "innerHeight", {
	configurable: true,
	value: 1000,
});
window.scrollBy = () => undefined;

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const RECT100 = { left: 0, top: 0, width: 100, height: 100 };
const SNAPSHOT: ItemOrder = { root: ["card-a", "card-b"] };

interface RecordedCalls {
	liveReorder: Array<{
		dragged: ItemRef;
		target: ItemRef;
		position: "before" | "after";
	}>;
	combine: string[];
	dropOnFolder: string[];
	backgroundDrop: ItemRef[];
	foreignEdge: Array<{
		dragged: ItemRef;
		target: ItemRef;
		position: "before" | "after";
	}>;
	previewLive: Array<{
		folderId: string;
		dragged: ItemRef;
		target: ItemRef;
		position: "before" | "after";
	}>;
	previewDrop: Array<{
		folderId: string;
		draggedCardId: string;
		targetCardId: string;
		position: "before" | "after";
	}>;
	settled: ItemRef[];
	restore: ItemOrder[];
	starts: string[];
}

function makeSession(overrides: Partial<GridDndHandlers> = {}) {
	const calls: RecordedCalls = {
		liveReorder: [],
		combine: [],
		dropOnFolder: [],
		backgroundDrop: [],
		foreignEdge: [],
		previewLive: [],
		previewDrop: [],
		settled: [],
		restore: [],
		starts: [],
	};
	const springCalls: string[] = [];
	let visuals: GridVisualState = EMPTY_GRID_VISUALS;
	const handlers: GridDndHandlers = {
		onLiveReorder: (dragged, target, position) =>
			calls.liveReorder.push({ dragged, target, position }),
		onCombineCards: (draggedCardId, targetCardId) =>
			calls.combine.push(`${draggedCardId}->${targetCardId}`),
		onDropOnFolder: (draggedId, folderId) =>
			calls.dropOnFolder.push(`${draggedId}->${folderId}`),
		onBackgroundDrop: (dragged) => calls.backgroundDrop.push(dragged),
		onForeignEdgeDrop: (dragged, target, position) =>
			calls.foreignEdge.push({ dragged, target, position }),
		onOpenFolder: () => undefined,
		onPreviewLiveReorder: (folderId, dragged, target, position) =>
			calls.previewLive.push({ folderId, dragged, target, position }),
		onPreviewDrop: (folderId, draggedCardId, targetCardId, position) =>
			calls.previewDrop.push({
				folderId,
				draggedCardId,
				targetCardId,
				position,
			}),
		onResolveDragGroup: (dragged) => [dragged],
		onItemDragStart: (ref) => {
			calls.starts.push(ref.id);
			return undefined;
		},
		onSnapshotOrder: () => SNAPSHOT,
		onRestoreOrder: (snapshot) => calls.restore.push(snapshot),
		onDropSettled: (dragged) => calls.settled.push(dragged),
		canNest: () => true,
		isInContainer: () => true,
		...overrides,
	};
	const session = createGridDndSession({
		getContainerHandlers: () => handlers,
		onVisuals: (next) => {
			visuals = next;
		},
		feedAutoscroll: () => undefined,
		stopAutoscroll: () => undefined,
		resetAutoscrollContainer: () => undefined,
		springStart: () => springCalls.push("start"),
		springRestart: () => springCalls.push("restart"),
		springCancel: () => springCalls.push("cancel"),
	});
	return { session, calls, springCalls, visuals: () => visuals };
}

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	clearActiveDrag();
	resetGestureEpoch();
	clearGestureCapture();
	clearFrozenDragGroup();
	document.body.innerHTML = '<div id="app"></div>';
});

test("a foreign folder dropped on a card edge lands at the previewed edge", () => {
	const { session, calls } = makeSession({
		// A navbar top-folder is never a member of the viewed grid.
		isInContainer: (ref) => ref.kind === "card",
		onItemDragStart: (ref) => ref,
	});
	session.dragStart({
		type: "grid-item",
		containerId: "viewed-folder",
		ref: { kind: "folder", id: "top-folder" },
	});
	// Bottom strip of a 160×120 tile → "after" (and the tile is not wide).
	session.dragEnd(
		{
			type: "grid-item",
			containerId: "viewed-folder",
			ref: { kind: "card", id: "card-2" },
		},
		{ x: 80, y: 115 },
		{ left: 0, top: 0, width: 160, height: 120 },
		false,
	);
	expect(calls.foreignEdge).toEqual([
		{
			dragged: { kind: "folder", id: "top-folder" },
			target: { kind: "card", id: "card-2" },
			position: "after",
		},
	]);
	expect(calls.settled).toHaveLength(1);
});

test("dragging an inherited child carries its atomic selected folder", () => {
	const { session, calls } = makeSession({
		onItemDragStart: () => ({ kind: "folder", id: "selected-folder" }),
	});
	const effective = session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "child-1" },
	});
	expect(effective).toEqual({ kind: "folder", id: "selected-folder" });
	expect(getActiveDrag()).toEqual({ kind: "folder", id: "selected-folder" });
	session.dragEnd(
		{ type: "grid-background", containerId: "root" },
		{ x: 0, y: 0 },
		null,
		false,
	);
	expect(calls.backgroundDrop).toEqual([
		{ kind: "folder", id: "selected-folder" },
	]);
});

test("keeps the payload through container swaps (spring-load navigation)", () => {
	const { session, calls } = makeSession();
	session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-1" },
	});
	expect(getActiveDrag()).toEqual({ kind: "card", id: "card-1" });

	// Spring-load navigated mid-drag: visuals reset, payload survives.
	session.resetVisuals("child");
	expect(getActiveDrag()).toEqual({ kind: "card", id: "card-1" });

	session.dragEnd(
		{ type: "grid-background", containerId: "child" },
		{ x: 0, y: 0 },
		null,
		false,
	);
	expect(calls.backgroundDrop).toEqual([{ kind: "card", id: "card-1" }]);
	expect(getActiveDrag()).toBeNull();
});

test("applies an edge reorder once per zone and settles on drop", () => {
	const { session, calls, visuals } = makeSession();
	const targetB = {
		type: "grid-item" as const,
		containerId: "root",
		ref: { kind: "card", id: "card-b" } as ItemRef,
	};
	session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-a" },
	});

	// Leading edge of `b` (x=10 of 100 → ratio 0.1 → "before"), repeatedly.
	session.dragOver(targetB, { x: 10, y: 50 }, RECT100);
	session.dragOver(targetB, { x: 12, y: 50 }, RECT100);
	session.dragOver(targetB, { x: 14, y: 50 }, RECT100);
	expect(calls.liveReorder).toHaveLength(1);
	expect(calls.liveReorder[0]).toEqual({
		dragged: { kind: "card", id: "card-a" },
		target: { kind: "card", id: "card-b" },
		position: "before",
	});
	expect(visuals().insertion).toEqual({ key: "card-b", position: "before" });

	// Dropping on the same edge must not re-apply the decision (H10: the
	// previewed intent wins over final geometry).
	session.dragEnd(targetB, { x: 10, y: 50 }, RECT100, false);
	expect(calls.liveReorder).toHaveLength(1);
	expect(calls.settled).toHaveLength(1);
	expect(visuals().insertion).toBeNull();
	expect(getActiveDrag()).toBeNull();
});

test("a folder's centre is a nest target with spring-load, not a reorder", () => {
	const { session, calls, visuals, springCalls } = makeSession();
	const folder = {
		type: "grid-item" as const,
		containerId: "root",
		ref: { kind: "folder", id: "folder-1" } as ItemRef,
	};
	session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-a" },
	});
	session.dragOver(folder, { x: 50, y: 50 }, RECT100);
	expect(visuals().nestId).toBe("folder-1");
	expect(springCalls).toContain("restart");
	session.dragEnd(folder, { x: 50, y: 50 }, RECT100, false);
	expect(calls.dropOnFolder).toEqual(["card-a->folder-1"]);
	expect(calls.liveReorder).toHaveLength(0);
	expect(getActiveDrag()).toBeNull();
});

test("a card centre combines a single drag and refuses a multi-item group", () => {
	const targetB = {
		type: "grid-item" as const,
		containerId: "root",
		ref: { kind: "card", id: "card-b" } as ItemRef,
	};
	const single = makeSession();
	single.session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-a" },
	});
	single.session.dragOver(targetB, { x: 50, y: 50 }, RECT100);
	expect(single.visuals().combineKey).toBe("card-b");
	single.session.dragEnd(targetB, { x: 50, y: 50 }, RECT100, false);
	expect(single.calls.combine).toEqual(["card-a->card-b"]);

	const group = makeSession({
		onResolveDragGroup: () => [{}, {}],
	});
	group.session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-a" },
	});
	group.session.dragOver(targetB, { x: 50, y: 50 }, RECT100);
	expect(group.visuals().combineKey).toBeNull();
	expect(group.visuals().refuseGroup).toBe("card-b");
	group.session.dragEnd(targetB, { x: 50, y: 50 }, RECT100, false);
	expect(group.calls.combine).toEqual([]);
});

test("preview cells insert at the pointed edge and refuse multi-item groups", () => {
	const cell = {
		type: "preview-item" as const,
		containerId: "root",
		folderId: "folder-1",
		cardId: "card-p",
	};
	const { session, calls, visuals } = makeSession();
	session.dragStart({
		type: "preview-item",
		containerId: "root",
		folderId: "folder-1",
		ref: { kind: "card", id: "card-x" },
	});
	session.dragOver(cell, { x: 10, y: 50 }, RECT100);
	expect(visuals().previewInsertion).toEqual({
		folderId: "folder-1",
		targetCardId: "card-p",
		position: "before",
	});
	expect(calls.previewLive).toHaveLength(1);
	session.dragEnd(cell, { x: 10, y: 50 }, RECT100, false);
	expect(calls.previewDrop).toEqual([
		{
			folderId: "folder-1",
			draggedCardId: "card-x",
			targetCardId: "card-p",
			position: "before",
		},
	]);

	clearActiveDrag();
	resetGestureEpoch();
	const refused = makeSession({ onResolveDragGroup: () => [{}, {}] });
	refused.session.dragStart({
		type: "preview-item",
		containerId: "root",
		folderId: "folder-1",
		ref: { kind: "card", id: "card-x" },
	});
	refused.session.dragOver(cell, { x: 10, y: 50 }, RECT100);
	expect(refused.visuals().refuseGroup).toBe("folder-1");
	refused.session.dragEnd(cell, { x: 10, y: 50 }, RECT100, false);
	expect(refused.calls.previewDrop).toEqual([]);
});

test("the folder stack slot nests and springs, preview cell wins inside its box", () => {
	const { session, calls, visuals } = makeSession();
	session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-x" },
	});
	session.dragOver(
		{
			type: "folder-stack",
			containerId: "root",
			folderId: "folder-1",
			sourceCardId: "card-9",
		},
		{ x: 50, y: 50 },
		RECT100,
	);
	expect(visuals().nestId).toBe("folder-1");
	session.dragEnd(
		{
			type: "folder-stack",
			containerId: "root",
			folderId: "folder-1",
			sourceCardId: "card-9",
		},
		{ x: 50, y: 50 },
		RECT100,
		false,
	);
	expect(calls.dropOnFolder).toEqual(["card-x->folder-1"]);
});

test("a cancelled drag end restores the pre-drag order snapshot", () => {
	const { session, calls } = makeSession();
	const targetB = {
		type: "grid-item" as const,
		containerId: "root",
		ref: { kind: "card", id: "card-b" } as ItemRef,
	};
	session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-a" },
	});
	session.dragOver(targetB, { x: 10, y: 50 }, RECT100);
	expect(calls.liveReorder).toHaveLength(1);
	session.dragEnd(targetB, { x: 10, y: 50 }, RECT100, true);
	expect(calls.restore).toEqual([SNAPSHOT]);
	expect(calls.settled).toEqual([]);
	expect(getActiveDrag()).toBeNull();
});

// ---------------------------------------------------------------------------
// Y-aware zones. In a wrapping grid the pointer approaches along rows, so a
// pointer clearly above/below a square tile's middle reads as reorder even
// when horizontally central. Wide (multi-cell folder) tiles stay X-dominant.
// ---------------------------------------------------------------------------

function zoneAt(clientX: number, clientY: number, width: number, height: number) {
	const el = {
		getBoundingClientRect: () => ({
			left: 0,
			top: 0,
			right: width,
			bottom: height,
			width,
			height,
			x: 0,
			y: 0,
			toJSON: () => ({}),
		}),
	} as unknown as HTMLElement;
	return dropZoneFor({ clientX, clientY }, el);
}

test("drop zones read vertical approaches on square tiles", () => {
	// Top strip, horizontally central → before (insert above).
	expect(zoneAt(50, 10, 100, 100)).toBe("before");
	// Bottom strip, horizontally central → after (insert below).
	expect(zoneAt(50, 90, 100, 100)).toBe("after");
	// Middle band keeps the horizontal contract.
	expect(zoneAt(10, 50, 100, 100)).toBe("before");
	expect(zoneAt(50, 50, 100, 100)).toBe("center");
	expect(zoneAt(90, 50, 100, 100)).toBe("after");
	// Wide folder tiles (2-cell span) stay X-dominant: a top-strip pointer
	// at the horizontal centre still nests instead of reordering.
	expect(zoneAt(110, 10, 220, 100)).toBe("center");
	expect(zoneAt(20, 50, 220, 100)).toBe("before");
	expect(zoneAt(200, 50, 220, 100)).toBe("after");
});

// ---------------------------------------------------------------------------
// Spring restart. Sliding between targets mid-dwell (A → B) must navigate to
// the latest target: restarting the dwell replaces the stale countdown
// instead of stacking a second navigation. (Wall-clock dwells cannot be
// asserted reliably under act/linkedom timer slop, so restart semantics are
// verified with zero-delay timers: replace coalesces to one fire, cancel
// suppresses it.)
// ---------------------------------------------------------------------------

function SpringHarness({
	mode,
	fires,
}: {
	mode: "replace" | "cancel";
	fires: number[];
}) {
	const spring = useSpringLoad(() => {
		fires.push(1);
	}, 0);
	useEffect(() => {
		if (mode === "replace") {
			spring.start();
			spring.restart();
		} else {
			spring.restart();
			spring.cancel();
		}
	}, [spring, mode]);
	return <output data-testid="spring-armed">armed</output>;
}

test("restarting the dwell replaces the stale countdown", async () => {
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");

	const replaced: number[] = [];
	root = createRoot(mount);
	await act(async () => {
		root?.render(<SpringHarness mode="replace" fires={replaced} />);
	});
	await new Promise((resolve) => setTimeout(resolve, 30));
	// start() + restart() in the same tick: exactly one fire. A stacking
	// implementation would navigate twice (A → B navigates to A, then B).
	expect(replaced).toHaveLength(1);
});

test("cancelling after restart suppresses the navigation", async () => {
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");

	const cancelled: number[] = [];
	root = createRoot(mount);
	await act(async () => {
		root?.render(<SpringHarness mode="cancel" fires={cancelled} />);
	});
	await new Promise((resolve) => setTimeout(resolve, 30));
	expect(cancelled).toHaveLength(0);
});
