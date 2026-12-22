/**
 * C3 regression test — Escape during a drag must make the rest of the
 * gesture inert. Run: cd apps/extension && bun test scripts/zz-audit-c3-esc-drop.test.tsx
 *
 * History: written as the pass-2 red loop (drop after Esc committed in BOTH
 * scenarios — scenario B being the stronger form: even a DELIVERED Esc whose
 * cancel handler ran was ignored by the background drop handler, which
 * re-resolved the drag from the persisted payload). Fixed in wave 3: drop
 * handlers consult the gesture-epoch `cancelled` flag BEFORE any fallback
 * (use-grid-dnd resetDragCancelled). The coordinator session keeps the
 * same contract on the dnd-kit engine: cancel() restores the snapshot and
 * settles the gesture, so a later dragEnd cannot re-commit. Scenario B is
 * the locked-in regression test; scenario A documents that a drop without
 * any observed cancel still commits (correct behavior — nothing cancelled
 * it).
 */
import { afterEach, expect, test } from "bun:test";
import { getActiveDrag, resetGestureEpoch } from "../src/lib/dnd";
import {
	createGridDndSession,
	type GridDndHandlers,
} from "../src/lib/grid-dnd-session";
import {
	clearFrozenDragGroup,
	clearGestureCapture,
} from "../src/lib/history-capture";
import type { ItemOrder, ItemRef } from "../src/lib/item-order";

const SNAPSHOT: ItemOrder = { root: ["card-1"] };

function makeSession() {
	const backgroundDrops: ItemRef[] = [];
	const folderDrops: string[] = [];
	const restores: ItemOrder[] = [];
	const handlers: GridDndHandlers = {
		onLiveReorder: () => undefined,
		onCombineCards: () => undefined,
		onDropOnFolder: (draggedId: string) => folderDrops.push(draggedId),
		onBackgroundDrop: (dragged: ItemRef) => backgroundDrops.push(dragged),
		onOpenFolder: () => undefined,
		onSnapshotOrder: () => SNAPSHOT,
		onRestoreOrder: (snapshot) => restores.push(snapshot),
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
	});
	return { session, backgroundDrops, folderDrops, restores };
}

afterEach(() => {
	resetGestureEpoch();
	clearGestureCapture();
	clearFrozenDragGroup();
});

test("C3 scenario A: drop with no observed cancel still commits", () => {
	const { session, backgroundDrops } = makeSession();
	session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-1" },
	});
	expect(getActiveDrag()).toEqual({ kind: "card", id: "card-1" });

	// No Escape was observed (on the old HTML5 engine the browser's drag
	// loop swallowed it): the drop commits normally.
	session.dragEnd(
		{ type: "grid-background", containerId: "root" },
		{ x: 0, y: 0 },
		null,
		false,
	);
	expect(backgroundDrops).toEqual([{ kind: "card", id: "card-1" }]);
	expect(getActiveDrag()).toBeNull();
});

test("C3 scenario B (regression): delivered Esc cancels, and the drop stays inert", () => {
	const { session, backgroundDrops, folderDrops, restores } = makeSession();
	session.dragStart({
		type: "grid-item",
		containerId: "root",
		ref: { kind: "card", id: "card-1" },
	});
	expect(getActiveDrag()).toEqual({ kind: "card", id: "card-1" });

	// Deliver Escape (what the coordinator's keydown listener does when the
	// key reaches the page mid-drag).
	session.cancel();
	expect(getActiveDrag()).toBeNull();
	expect(restores).toEqual([SNAPSHOT]);

	// The operation's own end arrives after the cancel: it must not
	// re-commit the move.
	session.dragEnd(
		{ type: "grid-background", containerId: "root" },
		{ x: 0, y: 0 },
		null,
		false,
	);
	expect(backgroundDrops).toEqual([]);
	expect(folderDrops).toEqual([]);
	expect(getActiveDrag()).toBeNull();
});
