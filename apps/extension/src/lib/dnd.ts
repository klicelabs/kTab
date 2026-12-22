import type { ItemRef } from "./item-order";

/**
 * Shared drag payload conventions and the dnd-kit bridge vocabulary.
 *
 * The grid engine runs on @dnd-kit/react (0.5.3, pinned in
 * apps/extension/package.json — the same major the settings quick-links
 * list already used before this migration; the legacy
 * @dnd-kit/core/@dnd-kit/sortable packages named in the backlog card are
 * the previous generation of the same library and are NOT added, so the
 * app carries exactly one drag engine). Draggables carry a
 * `GridSourceData` payload in their dnd-kit `data`; droppables carry the
 * matching `GridTargetData`. The coordinator (lib/grid-dnd-session)
 * resolves intent from those payloads plus pointer geometry — the same
 * zone math and tab-gap geometry the HTML5 engine used, kept here as
 * pure functions so every surface reads intent identically.
 */
export type DragKind = "card" | "folder";

export interface ActiveDrag {
	kind: DragKind;
	id: string;
}

// Pointer-driven drags outlive React renders (and can outlive the source
// node when spring-load navigation swaps a folder). Keep only the small
// payload in module state so bystanders that must stand down during a
// drag — the folder pager, the history-button spring — can still read it.
let _activeDrag: ActiveDrag | null = null;

/** Get the currently active in-memory drag state (available mid-drag). */
export function getActiveDrag(): ActiveDrag | null {
	return _activeDrag ? { ..._activeDrag } : null;
}

/** Set or clear the active in-memory drag state. */
export function setActiveDrag(drag: ActiveDrag | null): void {
	_activeDrag = drag;
}

/** Clear the payload at a terminal drag boundary (drop, end, or cancel). */
export function clearActiveDrag(): void {
	_activeDrag = null;
}

/**
 * D4/NPD-4: same-document gesture epoch. Every local dragstart bumps it;
 * a zero epoch at a drop handler means no live same-document gesture —
 * the payload came from another window and must be refused.
 */
declare global {
	// eslint-disable-next-line no-var
	var __ktabDndGestureEpoch: number | undefined;
}

export function bumpGestureEpoch(): void {
	globalThis.__ktabDndGestureEpoch =
		(globalThis.__ktabDndGestureEpoch ?? 0) + 1;
}

export function resetGestureEpoch(): void {
	globalThis.__ktabDndGestureEpoch = 0;
}

export function hasLiveGestureEpoch(): boolean {
	return Boolean(globalThis.__ktabDndGestureEpoch);
}

/** What a draggable carries: where it started and which item it grabbed. */
export type GridSourceData =
	| { type: "grid-item"; containerId: string; ref: ItemRef }
	| {
			type: "preview-item";
			containerId: string;
			folderId: string;
			ref: ItemRef;
	  }
	| { type: "tab"; ref: ItemRef }
	| { type: "tray"; ref: ItemRef };

/** What a droppable carries: which intent a drop on it commits. */
export type GridTargetData =
	| { type: "grid-item"; containerId: string; ref: ItemRef }
	| { type: "grid-background"; containerId: string }
	| {
			type: "preview-item";
			containerId: string;
			folderId: string;
			cardId: string;
	  }
	| {
			type: "folder-stack";
			containerId: string;
			folderId: string;
			sourceCardId?: string;
	  }
	| { type: "tab-bar" }
	| { type: "tab-overflow-row"; folderId: string }
	| { type: "history-nav" };

function isItemRef(value: unknown): value is ItemRef {
	if (!value || typeof value !== "object") return false;
	const ref = value as { kind?: unknown; id?: unknown };
	return (
		(ref.kind === "card" || ref.kind === "folder") &&
		typeof ref.id === "string" &&
		ref.id.length > 0
	);
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

/** Parse a draggable's dnd-kit data payload, or null when it is not ours. */
export function parseGridSourceData(
	data: Record<string, unknown> | undefined | null,
): GridSourceData | null {
	if (!data || typeof data.type !== "string") return null;
	switch (data.type) {
		case "grid-item":
			return isNonEmptyString(data.containerId) && isItemRef(data.ref)
				? {
						type: "grid-item",
						containerId: data.containerId,
						ref: { kind: data.ref.kind, id: data.ref.id },
					}
				: null;
		case "preview-item":
			return isNonEmptyString(data.containerId) &&
				isNonEmptyString(data.folderId) &&
				isItemRef(data.ref)
				? {
						type: "preview-item",
						containerId: data.containerId,
						folderId: data.folderId,
						ref: { kind: data.ref.kind, id: data.ref.id },
					}
				: null;
		case "tab":
			return isItemRef(data.ref)
				? { type: "tab", ref: { kind: data.ref.kind, id: data.ref.id } }
				: null;
		case "tray":
			return isItemRef(data.ref)
				? { type: "tray", ref: { kind: data.ref.kind, id: data.ref.id } }
				: null;
		default:
			return null;
	}
}

/** Parse a droppable's dnd-kit data payload, or null when it is not ours. */
export function parseGridTargetData(
	data: Record<string, unknown> | undefined | null,
): GridTargetData | null {
	if (!data || typeof data.type !== "string") return null;
	switch (data.type) {
		case "grid-item":
			return isNonEmptyString(data.containerId) && isItemRef(data.ref)
				? {
						type: "grid-item",
						containerId: data.containerId,
						ref: { kind: data.ref.kind, id: data.ref.id },
					}
				: null;
		case "grid-background":
			return isNonEmptyString(data.containerId)
				? { type: "grid-background", containerId: data.containerId }
				: null;
		case "preview-item":
			return isNonEmptyString(data.containerId) &&
				isNonEmptyString(data.folderId) &&
				isNonEmptyString(data.cardId)
				? {
						type: "preview-item",
						containerId: data.containerId,
						folderId: data.folderId,
						cardId: data.cardId,
					}
				: null;
		case "folder-stack":
			return isNonEmptyString(data.containerId) &&
				isNonEmptyString(data.folderId)
				? {
						type: "folder-stack",
						containerId: data.containerId,
						folderId: data.folderId,
						sourceCardId:
							typeof data.sourceCardId === "string"
								? data.sourceCardId
								: undefined,
					}
				: null;
		case "tab-bar":
			return { type: "tab-bar" };
		case "tab-overflow-row":
			return isNonEmptyString(data.folderId)
				? { type: "tab-overflow-row", folderId: data.folderId }
				: null;
		case "history-nav":
			return { type: "history-nav" };
		default:
			return null;
	}
}

/**
 * Every droppable element also stamps its payload into dataset attributes
 * (`data-dnd-target-type` + fields) so the coordinator can re-hit-test
 * the element under a stationary pointer while autoscroll moves the
 * content (H11) and recover the intended target if the dnd-kit operation
 * loses its source mid-drag (spring-load navigation unmounts it).
 */
export const DND_TARGET_ATTR = "data-dnd-target-type";

export function gridTargetDataFromElement(
	el: Element,
): GridTargetData | null {
	const dataset = (el as HTMLElement).dataset;
	const type = dataset?.dndTargetType;
	if (!type) return null;
	return parseGridTargetData({
		type,
		containerId: dataset.dndContainer || undefined,
		kind: dataset.dndKind || undefined,
		id: dataset.dndId || undefined,
		ref:
			dataset.dndKind && dataset.dndId
				? { kind: dataset.dndKind, id: dataset.dndId }
				: undefined,
		folderId: dataset.dndFolderId || undefined,
		cardId: dataset.dndCardId || undefined,
		sourceCardId: dataset.dndSourceCardId || undefined,
	});
}

/** Dataset attributes a droppable element stamps for hit-test recovery. */
export function gridTargetDataset(data: GridTargetData): Record<string, string> {
	switch (data.type) {
		case "grid-item":
			return {
				[DND_TARGET_ATTR]: data.type,
				"data-dnd-container": data.containerId,
				"data-dnd-kind": data.ref.kind,
				"data-dnd-id": data.ref.id,
			};
		case "grid-background":
			return {
				[DND_TARGET_ATTR]: data.type,
				"data-dnd-container": data.containerId,
			};
		case "preview-item":
			return {
				[DND_TARGET_ATTR]: data.type,
				"data-dnd-container": data.containerId,
				"data-dnd-folder-id": data.folderId,
				"data-dnd-card-id": data.cardId,
			};
		case "folder-stack":
			return {
				[DND_TARGET_ATTR]: data.type,
				"data-dnd-container": data.containerId,
				"data-dnd-folder-id": data.folderId,
				...(data.sourceCardId
					? { "data-dnd-source-card-id": data.sourceCardId }
					: {}),
			};
		case "tab-bar":
			return { [`data-${DND_TARGET_ATTR}`]: data.type };
		case "tab-overflow-row":
			return {
				[DND_TARGET_ATTR]: data.type,
				"data-dnd-folder-id": data.folderId,
			};
		case "history-nav":
			return { [`data-${DND_TARGET_ATTR}`]: data.type };
	}
}

/**
 * H11: after an autoscroll delta the content under a stationary pointer has
 * moved. Hit-test the droppable element now under the point and return its
 * payload so the coordinator can re-apply the over intent against the
 * CONTENT, not the screen.
 */
export function hitTestGridTargetAt(
	x: number,
	y: number,
	doc: Pick<Document, "elementFromPoint"> = document,
): { data: GridTargetData; element: HTMLElement } | null {
	if (typeof doc.elementFromPoint !== "function") return null;
	const hit = doc.elementFromPoint(x, y);
	const el = hit?.closest<HTMLElement>(`[${DND_TARGET_ATTR}]`);
	if (!el) return null;
	const data = gridTargetDataFromElement(el);
	return data ? { data, element: el } : null;
}

/**
 * Which part of a drop target the pointer is over. Edges mean "insert
 * before/after" (reorder); the center means "drop onto/into" (nest/combine).
 * Shared by the grid and the tabbar so intent reads identically everywhere.
 */
export type DropZone = "before" | "after" | "center";

export interface PointRect {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** Preview cells always represent insertion, including over their center. */
export function insertPositionAt(
	clientX: number,
	rect: PointRect,
): "before" | "after" {
	return clientX < rect.left + rect.width / 2 ? "before" : "after";
}

export function insertPositionFor(
	e: { clientX: number },
	el: HTMLElement,
): "before" | "after" {
	return insertPositionAt(e.clientX, el.getBoundingClientRect());
}

export function dropZoneAt(x: number, y: number, rect: PointRect): DropZone {
	// Y-aware zones for wrapping grids: a pointer clearly above/below the
	// tile's vertical middle is a reorder signal even when horizontally
	// central. This keeps top/bottom approaches forgiving across rows and
	// variable heights, while the X ratio still decides within the middle
	// band. Wide (multi-cell folder) tiles keep X-dominant behavior because
	// their center band is physically meaningful.
	const ratioX = (x - rect.left) / Math.max(1, rect.width);
	const ratioY = (y - rect.top) / Math.max(1, rect.height);
	const isWide = rect.width > rect.height * 1.5;
	if (!isWide) {
		// L5: the Y bands are unconditional — the previous X guards created a
		// corner inversion (top-right corner fell through to X>0.72 → "after"
		// while the mirrored bottom-left said "before"). A pointer clearly in
		// the top strip now ALWAYS inserts before, bottom strip always after,
		// corners included; the middle band keeps the horizontal contract.
		if (ratioY < 0.25) return "before";
		if (ratioY > 0.75) return "after";
	}
	if (ratioX < 0.28) return "before";
	if (ratioX > 0.72) return "after";
	return "center";
}

export function dropZoneFor(
	e: { clientX: number; clientY: number },
	el: HTMLElement,
): DropZone {
	return dropZoneAt(e.clientX, e.clientY, el.getBoundingClientRect());
}

/**
 * Whether dropping `dragged` on `target` in `zone` is a legal intent for
 * the grid that owns the target. Center zones nest/combine (with the
 * folder cycle guard); edge zones reorder locals and land foreign items
 * at the indicated edge.
 */
export function isValidItemDrop(
	dragged: ItemRef,
	target: ItemRef,
	zone: DropZone,
	handlers: {
		canNest: (folderId: string, targetFolderId: string) => boolean;
		isInContainer: (ref: ItemRef) => boolean;
	},
): boolean {
	if (dragged.id === target.id) return false;
	if (zone === "center") {
		if (target.kind === "folder") {
			return (
				dragged.kind !== "folder" || handlers.canNest(dragged.id, target.id)
			);
		}
		return dragged.kind === "card" && handlers.isInContainer(dragged);
	}
	return (
		handlers.isInContainer(dragged) ||
		target.kind === "folder" ||
		target.kind === "card"
	);
}

/** Horizontal extent of one tab, in client coordinates. */
export interface TabBox {
	id: string;
	left: number;
	right: number;
}

/**
 * Half-width of a gap band, in pixels. Two neighbouring tabs share the band
 * across their boundary, so the full reorder slot is twice this — wide enough
 * to hit without threading the 2px visual gap, narrow enough that the middle
 * of a tab still reads as "on top of this tab".
 */
export const TAB_GAP_HALF = 5;

/**
 * Where a pointer over the tab bar lands.
 *
 * The bar reorders roots by dropping into a GAP, not onto a tab edge: the
 * band around every boundary (plus a band before the first tab and after the
 * last) inserts at that position, and it wins even where it overlaps a tab's
 * own padding. Everywhere else the pointer is over a tab body, which nests.
 * One function decides, so the two intents can never fight over the same
 * pixel — the gap is not "a narrower edge", it is the only reorder target.
 */
export type TabDropTarget =
	| { kind: "gap"; key: string; position: "before" | "after" }
	| { kind: "nest"; id: string };

export function tabDropTargetFor(
	clientX: number,
	tabs: readonly TabBox[],
	gapHalf = TAB_GAP_HALF,
): TabDropTarget | null {
	const first = tabs[0];
	const last = tabs[tabs.length - 1];
	if (!first || !last) return null;

	// Outer bands: past either end of the lane appends at that end.
	if (clientX <= first.left + gapHalf) {
		return { kind: "gap", key: first.id, position: "before" };
	}
	if (clientX >= last.right - gapHalf) {
		return { kind: "gap", key: last.id, position: "after" };
	}

	// Inner boundaries. Anchored on the NEXT tab's leading edge, so the rail
	// is drawn by the tab the item is about to land in front of.
	for (let i = 0; i < tabs.length - 1; i++) {
		const before = tabs[i];
		const after = tabs[i + 1];
		if (!before || !after) continue;
		const boundary = (before.right + after.left) / 2;
		if (Math.abs(clientX - boundary) <= gapHalf) {
			return { kind: "gap", key: after.id, position: "before" };
		}
	}

	const hit = tabs.find((tab) => clientX >= tab.left && clientX <= tab.right);
	return hit ? { kind: "nest", id: hit.id } : null;
}

/**
 * Index a gap target inserts at, or -1 when the anchor is unknown. Compared
 * against the dragged item's current index, this is what tells a real move
 * from a drop that would land it exactly where it already is.
 */
export function tabGapIndex(
	tabs: readonly TabBox[],
	target: { key: string; position: "before" | "after" },
): number {
	const anchor = tabs.findIndex((tab) => tab.id === target.key);
	if (anchor === -1) return -1;
	return target.position === "after" ? anchor + 1 : anchor;
}

/** What the pointer over the tab bar currently means. */
export type TabIntent =
	| { kind: "gap"; key: string; position: "before" | "after" }
	| { kind: "nest"; id: string }
	/** Refused destination (itself or a descendant): cue, never a drop. */
	| { kind: "blocked"; id: string };

export interface TabIntentOptions {
	isRootFolder?: (id: string) => boolean;
	canNestFolder?: (folderId: string, targetFolderId: string) => boolean;
}

function nestIntent(
	dragged: ItemRef,
	targetId: string,
	options: TabIntentOptions,
): TabIntent {
	if (
		options.canNestFolder &&
		!options.canNestFolder(dragged.id, targetId)
	) {
		// Dropping a folder on itself or a descendant would build a cycle.
		// Say so on the target instead of silently refusing the drop.
		return { kind: "blocked", id: targetId };
	}
	return { kind: "nest", id: targetId };
}

/**
 * Resolve the tab-bar intent at a pointer x: gaps reorder/hoist, tab
 * bodies nest, refused nests read "blocked". Cards are not lane items,
 * so they never reorder: the gap they land in is simply the nearest tab
 * to nest into. Landing a root back in its own slot is not a move.
 */
export function resolveTabIntent(
	clientX: number,
	dragged: ItemRef,
	tabs: readonly TabBox[],
	options: TabIntentOptions = {},
): TabIntent | null {
	if (tabs.length === 0) return null;
	const target = tabDropTargetFor(clientX, tabs);
	if (!target) return null;

	if (dragged.kind === "card") {
		return nestIntent(
			dragged,
			target.kind === "gap" ? target.key : target.id,
			options,
		);
	}

	if (target.kind === "nest") return nestIntent(dragged, target.id, options);

	// Gap. Roots reorder within the top level; anything nested is hoisted
	// to it at this position. Neither touches the hierarchy below.
	if (options.isRootFolder?.(dragged.id) ?? true) {
		const from = tabs.findIndex((tab) => tab.id === dragged.id);
		const to = tabGapIndex(tabs, target);
		// Landing back where it started is not a move: no rail, no drop.
		if (from !== -1 && (to === from || to === from + 1)) return null;
	}
	return { kind: "gap", key: target.key, position: target.position };
}

/** The committed drop a tab-bar release performs (or its refusal). */
export type TabDropAction =
	| { kind: "nest-card"; folderId: string }
	| { kind: "nest-folder"; folderId: string }
	| {
			kind: "commit-gap";
			draggedId: string;
			key: string;
			position: "before" | "after";
	  }
	| {
			kind: "hoist-folder";
			draggedId: string;
			key: string;
			position: "before" | "after";
	  }
	| { kind: "refused" };

export function resolveTabDropAction(
	clientX: number,
	dragged: ItemRef,
	tabs: readonly TabBox[],
	options: TabIntentOptions = {},
): TabDropAction {
	const intent = resolveTabIntent(clientX, dragged, tabs, options);
	if (!intent || intent.kind === "blocked") return { kind: "refused" };
	if (intent.kind === "nest") {
		return dragged.kind === "card"
			? { kind: "nest-card", folderId: intent.id }
			: { kind: "nest-folder", folderId: intent.id };
	}
	return options.isRootFolder?.(dragged.id) ?? true
		? {
				kind: "commit-gap",
				draggedId: dragged.id,
				key: intent.key,
				position: intent.position,
			}
		: {
				kind: "hoist-folder",
				draggedId: dragged.id,
				key: intent.key,
				position: intent.position,
			};
}
