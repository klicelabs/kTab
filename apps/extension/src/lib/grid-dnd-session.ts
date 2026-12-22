import {
	bumpGestureEpoch,
	clearActiveDrag,
	dropZoneAt,
	hasLiveGestureEpoch,
	insertPositionAt,
	isValidItemDrop,
	resetGestureEpoch,
	setActiveDrag,
	type GridSourceData,
	type GridTargetData,
	type PointRect,
} from "./dnd";
import {
	clearFrozenDragGroup,
	clearGestureCapture,
} from "./history-capture";
import type { ItemOrder, ItemRef } from "./item-order";

/**
 * Grid drag-and-drop coordinator core (framework-free).
 *
 * This is the old useGridDnd hook logic lifted out of React: one session
 * owns the whole gesture — active payload, gesture epoch, pre-drag order
 * snapshot for Escape restore, live-reorder stamps, spring-load dwell —
 * and resolves intent from (source, target, pointer point, target rect)
 * triples. The React provider (hooks/use-grid-dnd) translates dnd-kit
 * operations into these calls; tests drive the session directly. Drop
 * intent is deliberately NOT dnd-kit's sortable displacement: hover
 * writes are real store writes (live reorder + motion FLIP), exactly as
 * the HTML5 engine behaved, so siblings never move twice.
 *
 * Intent contract (unchanged from the HTML5 engine):
 *   - pointer over an item's edges → live reorder via `onLiveReorder`;
 *   - pointer over a card's center → combine (drop creates a subfolder);
 *   - pointer over a folder's center → nest (drop moves inside) + spring-load;
 *   - drop on empty background → container append (this is what lets a
 *     spring-loaded navigation swap the grid mid-drag without swallowing
 *     the move — navigation is never a substitute for the drop);
 *   - foreign items (tab bar, tray) never live-reorder: edge drops land
 *     exactly at the previewed edge via `onForeignEdgeDrop`;
 *   - Escape restores the pre-drag order snapshot and makes the rest of
 *     the gesture inert (C3 epoch semantics).
 */

export interface GridDndHandlers {
	/** Live mixed reorder inside one container (never reparents). */
	onLiveReorder: (
		dragged: ItemRef,
		target: ItemRef,
		position: "before" | "after",
	) => void;
	/** Drop a card onto another card: create a subfolder with both. */
	onCombineCards: (draggedCardId: string, targetCardId: string) => void;
	/** Drop anything onto a folder: move (multi-selection aware upstream). */
	onDropOnFolder: (draggedId: string, folderId: string) => void;
	/** Drop onto empty grid background. */
	onBackgroundDrop: (dragged: ItemRef) => void;
	/**
	 * H9/P1: a foreign item (not a member of this container) dropped on a
	 * card/folder EDGE lands exactly at the previewed position — the owner
	 * inserts a block at that edge instead of appending. Center zones never
	 * reach this (folder-nest/combine paths run first).
	 */
	onForeignEdgeDrop?: (
		dragged: ItemRef,
		target: ItemRef,
		position: "before" | "after",
	) => void;
	/** Spring-loaded navigation into a folder. */
	onOpenFolder: (id: string) => void;
	/** Spring-load on folder-center hover (default true). */
	allowFolderSpringLoad?: boolean;
	/** Preview reorder callbacks share the grid's active drag lifecycle. */
	onPreviewLiveReorder?: (
		targetFolderId: string,
		dragged: ItemRef,
		target: ItemRef,
		position: "before" | "after",
	) => void;
	onPreviewDrop?: (
		targetFolderId: string,
		draggedCardId: string,
		targetCardId: string,
		position: "before" | "after",
	) => void;
	/**
	 * H7/P2: resolve the drag group for a preview hover — a length > 1
	 * group is refused by preview cells (folders cannot be positioned
	 * there), with a refusal cue rendered by the owner.
	 */
	onResolveDragGroup?: (dragged: ItemRef) => readonly unknown[];
	/** Cycle guard for folder-in-folder drops. */
	canNest: (folderId: string, targetFolderId: string) => boolean;
	/** True when the ref belongs to this grid's container. */
	isInContainer: (ref: ItemRef) => boolean;
	/**
	 * Escape support: hover-applied live reorders are real store writes, so
	 * cancelling must undo them. The owner snapshots the persisted order at
	 * dragstart and restores it on Escape; the session only holds the
	 * opaque snapshot (store access stays with the owner).
	 */
	onSnapshotOrder?: () => ItemOrder | null;
	onRestoreOrder?: (snapshot: ItemOrder) => void;
	/**
	 * Runs first inside dragstart: the owner adjusts selection (dragging an
	 * unselected item starts a fresh single drag) and freezes the drag
	 * group + gesture capture. Returns the effective grabbed ref when the
	 * grabbed item rides inside a selected ancestor.
	 */
	onItemDragStart?: (ref: ItemRef) => ItemRef | undefined;
	/**
	 * Fires after every settled grid drop (all paths), once the owner's
	 * drop handler has run. Lets the owner diff gesture state for history
	 * without distinguishing hover writes from drop commits.
	 */
	onDropSettled?: (dragged: ItemRef) => void;
}

/** Rendered intent for one container, emitted on every change. */
export interface GridVisualState {
	containerId: string | null;
	drag: ItemRef | null;
	insertion: { key: string; position: "before" | "after" } | null;
	combineKey: string | null;
	nestId: string | null;
	previewInsertion: {
		folderId: string;
		targetCardId: string;
		position: "before" | "after";
	} | null;
	/** H7/P2: folder (or card) id currently refusing a multi-item group. */
	refuseGroup: string | null;
}

export const EMPTY_GRID_VISUALS: GridVisualState = {
	containerId: null,
	drag: null,
	insertion: null,
	combineKey: null,
	nestId: null,
	previewInsertion: null,
	refuseGroup: null,
};

export interface GridPoint {
	x: number;
	y: number;
}

export interface GridDndSessionDeps {
	/** Handlers of the grid container that owns a target/source. */
	getContainerHandlers: (containerId: string) => GridDndHandlers | undefined;
	onVisuals: (visuals: GridVisualState) => void;
	feedAutoscroll: (point: GridPoint) => void;
	stopAutoscroll: () => void;
	resetAutoscrollContainer: () => void;
	springStart: () => void;
	springRestart: () => void;
	springCancel: () => void;
	/** Tab-pill dragstart bookkeeping (capture, frozen group, selection). */
	startTabDrag?: (folderId: string) => void;
	/** Tray dragstart bookkeeping; returns the effective grabbed ref. */
	startTrayDrag?: () => ItemRef | undefined;
	/** Tab-bar hover intent (gap preview / nest / blocked cues). */
	onTabBarOver?: (point: GridPoint, dragged: ItemRef) => void;
	/** Tab-bar drop commit, or intent cleanup when canceled. */
	onTabBarEnd?: (point: GridPoint, dragged: ItemRef, canceled: boolean) => void;
	/** Overflow-row drop commit (nest into a hidden folder). */
	onTabOverflowDrop?: (folderId: string, dragged: ItemRef) => void;
	/** Source-surface cleanup after the drop resolved (tray/tab reset). */
	onSourceEnd?: (source: GridSourceData) => void;
}

export interface GridDndSession {
	/** Begin a gesture. Returns the effective grabbed ref. */
	dragStart: (source: GridSourceData) => ItemRef;
	/** Pointer moved / target changed: apply hover intent. */
	dragOver: (
		target: GridTargetData | null,
		point: GridPoint,
		rect: PointRect | null,
	) => void;
	/**
	 * Settle the gesture. Returns "stays-live" only when the operation died
	 * without an observed cancel right after a spring-load navigation
	 * (source cell unmounted) — the provider's pointerup fallback then
	 * commits the drop wherever the pointer lands.
	 */
	dragEnd: (
		target: GridTargetData | null,
		point: GridPoint,
		rect: PointRect | null,
		canceled: boolean,
	) => "ended" | "stays-live";
	/** Escape: restore the snapshot and make the rest of the gesture inert. */
	cancel: () => void;
	/** Fire the armed spring-load navigation, if any. */
	fireSpringLoad: () => void;
	/** Container swapped mid-drag: clear visuals, keep the gesture alive. */
	resetVisuals: (containerId?: string) => void;
	/** Settle visuals + payload without history cleanup (legacy reset). */
	reset: () => void;
	hasLiveDrag: () => boolean;
}

export function createGridDndSession(
	deps: GridDndSessionDeps,
): GridDndSession {
	let dragRef: ItemRef | null = null;
	let source: GridSourceData | null = null;
	let sourceContainerId: string | null = null;
	let snapshotOwnerContainerId: string | null = null;
	let orderSnapshot: ItemOrder | null = null;
	let gestureCancelled = false;
	let lastApplied: string | null = null;
	let springTarget: string | null = null;
	let springFired = false;

	// Visual fields (mirrored into GridVisualState emissions).
	let visualContainerId: string | null = null;
	let visualDrag: ItemRef | null = null;
	let insertion: GridVisualState["insertion"] = null;
	let combineKey: string | null = null;
	let nestId: string | null = null;
	let previewInsertion: GridVisualState["previewInsertion"] = null;
	let refuseGroup: string | null = null;
	let lastEmitted: GridVisualState = EMPTY_GRID_VISUALS;

	function emit() {
		const next: GridVisualState = {
			containerId: visualContainerId,
			drag: visualDrag,
			insertion,
			combineKey,
			nestId,
			previewInsertion,
			refuseGroup,
		};
		const prev = lastEmitted;
		if (
			prev.containerId === next.containerId &&
			prev.drag?.id === next.drag?.id &&
			prev.drag?.kind === next.drag?.kind &&
			prev.insertion?.key === next.insertion?.key &&
			prev.insertion?.position === next.insertion?.position &&
			prev.combineKey === next.combineKey &&
			prev.nestId === next.nestId &&
			prev.previewInsertion?.folderId === next.previewInsertion?.folderId &&
			prev.previewInsertion?.targetCardId ===
				next.previewInsertion?.targetCardId &&
			prev.previewInsertion?.position === next.previewInsertion?.position &&
			prev.refuseGroup === next.refuseGroup
		) {
			return;
		}
		lastEmitted = next;
		deps.onVisuals(next);
	}

	function clearVisualFields() {
		visualDrag = null;
		insertion = null;
		combineKey = null;
		nestId = null;
		previewInsertion = null;
		refuseGroup = null;
	}

	function clearAllVisuals() {
		visualContainerId = null;
		clearVisualFields();
	}

	function armSpring(folderId: string) {
		// A target change restarts the dwell: reusing start() would keep the
		// stale timer and navigate to the previous folder (A → B → A).
		if (springTarget === folderId) deps.springStart();
		else {
			springTarget = folderId;
			deps.springRestart();
		}
	}

	function disarmSpring() {
		springTarget = null;
		deps.springCancel();
	}

	function restoreSnapshot() {
		const snapshot = orderSnapshot;
		orderSnapshot = null;
		if (!snapshot) return;
		const owner =
			(snapshotOwnerContainerId
				? deps.getContainerHandlers(snapshotOwnerContainerId)
				: undefined) ??
			(sourceContainerId
				? deps.getContainerHandlers(sourceContainerId)
				: undefined);
		owner?.onRestoreOrder?.(snapshot);
	}

	function applyLiveReorder(
		handlers: GridDndHandlers,
		dragged: ItemRef,
		target: ItemRef,
		position: "before" | "after",
	) {
		const stamp = `${dragged.kind}:${dragged.id}|${target.kind}:${target.id}|${position}`;
		if (lastApplied === stamp) return;
		lastApplied = stamp;
		handlers.onLiveReorder(dragged, target, position);
	}

	const dragStart: GridDndSession["dragStart"] = (nextSource) => {
		bumpGestureEpoch();
		gestureCancelled = false;
		lastApplied = null;
		springTarget = null;
		springFired = false;
		deps.resetAutoscrollContainer();

		let effective: ItemRef = nextSource.ref;
		sourceContainerId = null;
		snapshotOwnerContainerId = null;
		orderSnapshot = null;

		if (nextSource.type === "grid-item" || nextSource.type === "preview-item") {
			const handlers = deps.getContainerHandlers(nextSource.containerId);
			effective =
				handlers?.onItemDragStart?.(nextSource.ref) ?? nextSource.ref;
			sourceContainerId = nextSource.containerId;
			snapshotOwnerContainerId = nextSource.containerId;
			// Snapshot the persisted order before hover-applied live reorders
			// mutate it, so Escape can return to a stable pre-drag state.
			orderSnapshot = handlers?.onSnapshotOrder?.() ?? null;
		} else if (nextSource.type === "tab") {
			deps.startTabDrag?.(nextSource.ref.id);
		} else {
			effective = deps.startTrayDrag?.() ?? nextSource.ref;
		}

		source = nextSource;
		dragRef = effective;
		setActiveDrag({ kind: effective.kind, id: effective.id });
		clearVisualFields();
		if (sourceContainerId) {
			visualContainerId = sourceContainerId;
			visualDrag = effective;
		}
		emit();
		return effective;
	};

	const dragOver: GridDndSession["dragOver"] = (target, point, rect) => {
		const dragged = dragRef;
		if (!dragged || gestureCancelled) return;

		if (!target) {
			// Pointer left every droppable: the old dragleave semantics.
			clearVisualFields();
			disarmSpring();
			emit();
			return;
		}

		switch (target.type) {
			case "tab-bar":
				deps.onTabBarOver?.(point, dragged);
				return;
			case "tab-overflow-row":
			case "history-nav":
				return;
			case "grid-background": {
				visualContainerId = target.containerId;
				deps.feedAutoscroll(point);
				emit();
				return;
			}
			case "folder-stack": {
				if (dragged.kind !== "card" || dragged.id === target.sourceCardId) {
					return;
				}
				visualContainerId = target.containerId;
				deps.feedAutoscroll(point);
				nestId = target.folderId;
				armSpring(target.folderId);
				emit();
				return;
			}
			case "preview-item": {
				const handlers = deps.getContainerHandlers(target.containerId);
				if (!handlers) return;
				if (dragged.kind !== "card" || dragged.id === target.cardId) return;
				visualContainerId = target.containerId;
				// H7/P2: resolve the real drag group — a multi-item selection
				// cannot be preview-inserted (folders have no position).
				const groupSize =
					handlers.onResolveDragGroup?.(dragged).length ?? 1;
				if (groupSize > 1) {
					previewInsertion = null;
					refuseGroup = target.folderId;
					emit();
					return;
				}
				refuseGroup = null;
				const position = rect
					? insertPositionAt(point.x, rect)
					: "before";
				deps.feedAutoscroll(point);
				previewInsertion = {
					folderId: target.folderId,
					targetCardId: target.cardId,
					position,
				};
				const stamp = `preview:${target.folderId}|${dragged.id}|${target.cardId}|${position}`;
				if (lastApplied !== stamp) {
					lastApplied = stamp;
					handlers.onPreviewLiveReorder?.(
						target.folderId,
						dragged,
						{ kind: "card", id: target.cardId },
						position,
					);
				}
				emit();
				return;
			}
			case "grid-item": {
				const handlers = deps.getContainerHandlers(target.containerId);
				if (!handlers) return;
				const ref = target.ref;
				if (dragged.id === ref.id) return;
				const zone = rect
					? dropZoneAt(point.x, point.y, rect)
					: "center";
				if (!isValidItemDrop(dragged, ref, zone, handlers)) return;
				visualContainerId = target.containerId;
				const foreign = !handlers.isInContainer(dragged);
				deps.feedAutoscroll(point);

				if (ref.kind === "folder") {
					if (zone === "center") {
						lastApplied = null;
						insertion = null;
						combineKey = null;
						nestId = ref.id;
						if (handlers.allowFolderSpringLoad !== false) {
							armSpring(ref.id);
						} else {
							disarmSpring();
						}
						emit();
						return;
					}
					// Edge: reorder for locals; foreign items land on drop.
					if (foreign) {
						emit();
						return;
					}
					disarmSpring();
					nestId = null;
					combineKey = null;
					insertion = { key: ref.id, position: zone };
					applyLiveReorder(handlers, dragged, ref, zone);
					emit();
					return;
				}

				// Target is a card.
				if (zone === "center") {
					// Only card-on-card combines; a folder cannot nest into a card.
					if (dragged.kind !== "card" || foreign) return;
					// H7/P2 (decisão A): a multi-item selection never combines —
					// merging one member would strand the rest of the selection.
					if ((handlers.onResolveDragGroup?.(dragged).length ?? 1) > 1) {
						insertion = null;
						combineKey = null;
						refuseGroup = ref.id;
						emit();
						return;
					}
					refuseGroup = null;
					lastApplied = null;
					disarmSpring();
					insertion = null;
					nestId = null;
					combineKey = ref.id;
					emit();
					return;
				}
				if (foreign) {
					emit();
					return;
				}
				disarmSpring();
				nestId = null;
				combineKey = null;
				insertion = { key: ref.id, position: zone };
				applyLiveReorder(handlers, dragged, ref, zone);
				emit();
				return;
			}
		}
	};

	/**
	 * Phase 1 of settlement: clear the session fields and visuals (the old
	 * handlers cleared visuals before calling owners, so a navigation
	 * triggered by a drop handler never re-renders stale intent). The
	 * gesture epoch, history capture and frozen group stay live until
	 * phase 2 — drop handlers read all three.
	 */
	function clearSessionFields() {
		dragRef = null;
		source = null;
		sourceContainerId = null;
		snapshotOwnerContainerId = null;
		orderSnapshot = null;
		lastApplied = null;
		springTarget = null;
		springFired = false;
		gestureCancelled = false;
		clearAllVisuals();
		disarmSpring();
		deps.stopAutoscroll();
		clearActiveDrag();
		emit();
	}

	/** Phase 2: surface cleanup, then capture/frozen/epoch retirement. */
	function finishTeardown(endedSource: GridSourceData | null) {
		if (endedSource) deps.onSourceEnd?.(endedSource);
		clearGestureCapture();
		clearFrozenDragGroup();
		resetGestureEpoch();
	}

	const dragEnd: GridDndSession["dragEnd"] = (
		target,
		point,
		rect,
		canceled,
	) => {
		const endedSource = source;
		const dragged = dragRef;
		if (!endedSource || !dragged) {
			// Stale end after cancel() already settled the gesture: the
			// window-level backstop zeroes the epoch (old dragend path).
			if (hasLiveGestureEpoch()) {
				resetGestureEpoch();
				clearGestureCapture();
				clearFrozenDragGroup();
			}
			return "ended";
		}

		const wasCancelled = canceled || gestureCancelled;
		if (wasCancelled) {
			if (!gestureCancelled && springFired && sourceContainerId) {
				// The operation died with no observed cancel right after a
				// spring-load navigation unmounted the source cell. Stay
				// live: the provider's pointerup fallback resolves the drop.
				return "stays-live";
			}
			if (endedSource.type === "tab") {
				deps.onTabBarEnd?.(point, dragged, true);
			}
			restoreSnapshot();
			clearSessionFields();
			finishTeardown(endedSource);
			return "ended";
		}

		// Capture everything the resolution needs before phase 1 clears the
		// session fields. The gesture epoch, history capture and frozen
		// group outlive phase 1 (phase 2 retires them) because drop
		// handlers read all three.
		const appliedStamp = lastApplied;
		const refusedFolderId = refuseGroup;
		const livePreview = previewInsertion;
		clearSessionFields();
		resolveDrop({
			target,
			point,
			rect,
			dragged,
			appliedStamp,
			refusedFolderId,
			livePreview,
		});
		finishTeardown(endedSource);
		return "ended";
	};

	function resolveDrop(args: {
		target: GridTargetData | null;
		point: GridPoint;
		rect: PointRect | null;
		dragged: ItemRef;
		appliedStamp: string | null;
		refusedFolderId: string | null;
		livePreview: GridVisualState["previewInsertion"];
	}) {
		const { target, point, rect, dragged } = args;
		if (!target) return;

		switch (target.type) {
			case "history-nav":
				// View-only spring target: swallow the drop, persist nothing.
				return;
			case "tab-bar":
				deps.onTabBarEnd?.(point, dragged, false);
				return;
			case "tab-overflow-row":
				deps.onTabOverflowDrop?.(target.folderId, dragged);
				return;
			case "grid-background": {
				if (!hasLiveGestureEpoch()) return;
				const handlers = deps.getContainerHandlers(target.containerId);
				if (!handlers) return;
				handlers.onBackgroundDrop(dragged);
				handlers.onDropSettled?.(dragged);
				return;
			}
			case "folder-stack": {
				const handlers = deps.getContainerHandlers(target.containerId);
				if (!handlers) return;
				if (dragged.kind !== "card" || dragged.id === target.sourceCardId) {
					return;
				}
				handlers.onDropOnFolder(dragged.id, target.folderId);
				return;
			}
			case "preview-item": {
				const handlers = deps.getContainerHandlers(target.containerId);
				if (!handlers) return;
				if (dragged.kind !== "card" || dragged.id === target.cardId) {
					return;
				}
				// H7/P2: the refusal seen on hover holds at drop.
				if (args.refusedFolderId === target.folderId) return;
				const position =
					args.livePreview?.folderId === target.folderId &&
					args.livePreview.targetCardId === target.cardId
						? args.livePreview.position
						: rect
							? insertPositionAt(point.x, rect)
							: "before";
				handlers.onPreviewDrop?.(
					target.folderId,
					dragged.id,
					target.cardId,
					position,
				);
				return;
			}
			case "grid-item": {
				// D4/NPD-4: a zero epoch means no live same-document gesture.
				if (!hasLiveGestureEpoch()) return;
				const handlers = deps.getContainerHandlers(target.containerId);
				if (!handlers) return;
				const ref = target.ref;
				if (dragged.id === ref.id) return;
				const zone = rect
					? dropZoneAt(point.x, point.y, rect)
					: "center";
				if (!isValidItemDrop(dragged, ref, zone, handlers)) return;

				if (ref.kind === "folder" && zone === "center") {
					// H8: drop sites expand the drag group upstream (the owner
					// resolves the full selection) — the session hands over the
					// grabbed ref; nothing is moved twice.
					handlers.onDropOnFolder(dragged.id, ref.id);
					handlers.onDropSettled?.(dragged);
					return;
				}
				if (
					ref.kind === "card" &&
					dragged.kind === "card" &&
					zone === "center"
				) {
					// H7/P2: the refusal seen on hover holds at drop.
					if ((handlers.onResolveDragGroup?.(dragged).length ?? 1) > 1) {
						return;
					}
					handlers.onCombineCards(dragged.id, ref.id);
					handlers.onDropSettled?.(dragged);
					return;
				}
				if (!handlers.isInContainer(dragged)) {
					// H9/P1: a foreign item dropped on an edge lands EXACTLY at
					// the indicated edge — the previewed position is the
					// persisted one.
					if (zone === "center") {
						handlers.onBackgroundDrop(dragged);
						handlers.onDropSettled?.(dragged);
						return;
					}
					handlers.onForeignEdgeDrop?.(dragged, ref, zone);
					handlers.onDropSettled?.(dragged);
					return;
				}
				// Edge drop: live reorder already applied on hover; ensure the
				// final position in case the drop fired without a preceding over.
				// H10: the previewed intent wins — reuse the hover stamp even
				// when final geometry resolves differently.
				if (zone === "center") return;
				const stamp = `${dragged.kind}:${dragged.id}|${ref.kind}:${ref.id}|${zone}`;
				if (args.appliedStamp !== stamp) {
					handlers.onLiveReorder(dragged, ref, zone);
				}
				handlers.onDropSettled?.(dragged);
				return;
			}
		}
	}

	const cancel: GridDndSession["cancel"] = () => {
		if (!dragRef || !source) return;
		const endedSource = source;
		const dragged = dragRef;
		gestureCancelled = true;
		restoreSnapshot();
		// A tab drag cancelled by Escape clears its bar intent here; the
		// operation's own dragend arrives later and finds no live session.
		if (endedSource.type === "tab") {
			deps.onTabBarEnd?.({ x: 0, y: 0 }, dragged, true);
		}
		clearSessionFields();
		finishTeardown(endedSource);
	};

	const fireSpringLoad: GridDndSession["fireSpringLoad"] = () => {
		const target = springTarget;
		if (!target) return;
		const handlers =
			(visualContainerId
				? deps.getContainerHandlers(visualContainerId)
				: undefined) ??
			(snapshotOwnerContainerId
				? deps.getContainerHandlers(snapshotOwnerContainerId)
				: undefined) ??
			(sourceContainerId
				? deps.getContainerHandlers(sourceContainerId)
				: undefined);
		if (!handlers) return;
		springFired = true;
		handlers.onOpenFolder(target);
	};

	const resetVisuals: GridDndSession["resetVisuals"] = (containerId) => {
		lastApplied = null;
		springTarget = null;
		deps.springCancel();
		clearVisualFields();
		if (containerId) {
			visualContainerId = containerId;
			snapshotOwnerContainerId = containerId;
		}
		emit();
	};

	const reset: GridDndSession["reset"] = () => {
		dragRef = null;
		source = null;
		sourceContainerId = null;
		snapshotOwnerContainerId = null;
		orderSnapshot = null;
		lastApplied = null;
		gestureCancelled = false;
		springTarget = null;
		springFired = false;
		clearAllVisuals();
		deps.springCancel();
		deps.stopAutoscroll();
		clearActiveDrag();
		emit();
	};

	return {
		dragStart,
		dragOver,
		dragEnd,
		cancel,
		fireSpringLoad,
		resetVisuals,
		reset,
		hasLiveDrag: () => dragRef !== null || source !== null,
	};
}
