import {
	hapticTick,
	ITEM_DRAG_INTENT_PX,
	LONG_PRESS_DELAY_MS,
	touchItemIntent,
} from "@ktab/ui/lib/touch";
import { useEffect, useRef, useState } from "react";
import { dropZoneFor } from "../lib/dnd";
import type { ItemOrder, ItemRef } from "../lib/item-order";

/** Stationary hold before the item lifts (drag armed). */
export const TOUCH_LIFT_MS = 300;
/** Continued stationary hold after lift+menu: enter selection mode. */
export const TOUCH_SELECT_MS = 1400;

export interface TouchItemDragArgs {
	/** Resolve a marquee cell id to its item ref (null = not draggable). */
	resolveRef: (id: string) => ItemRef | null;
	/** True when touching this item must not start a (single) touch drag. */
	isDragExcluded: (id: string) => boolean;
	/**
	 * Gesture capture + selection freeze (DialGrid owns the semantics).
	 * Returns the pre-drag order snapshot for cancel-restore.
	 */
	onDragStart: (ref: ItemRef) => ItemOrder | null;
	/** Live reorder while dragging (single item, this container). */
	onLiveReorder: (
		dragged: ItemRef,
		target: ItemRef,
		position: "before" | "after",
	) => void;
	/** Settle a finished drag (history commit in DialGrid). */
	onSettle: (ref: ItemRef) => void;
	/** Cancelled drag: restore the snapshot, discard the capture. */
	onRestore: (snapshot: ItemOrder) => void;
	onSettleCancelled: () => void;
	/** Tier-2 hold: toggle this item into selection mode. */
	onToggleSelect: (ref: ItemRef) => void;
}

interface PressState {
	pointerId: number;
	ref: ItemRef;
	cell: HTMLElement;
	startX: number;
	startY: number;
	startT: number;
	rect: { x: number; y: number; w: number; h: number };
	lifted: boolean;
	dragging: boolean;
	selected: boolean;
	lastStamp: string;
	snapshot: ItemOrder | null;
	ghost: HTMLElement | null;
	lastX: number;
	lastY: number;
}

const INTERACTIVE_SELECTOR =
	'button, input, textarea, select, [contenteditable="true"]';
const EDGE_ZONE_PX = 80;
const MAX_SCROLL_SPEED = 720; // px/s at the very edge

function closeOpenContextMenu() {
	const item = document.querySelector<HTMLElement>(
		"[data-context-menu-portal] [data-context-menu-item]",
	);
	item?.dispatchEvent(
		new KeyboardEvent("keydown", {
			key: "Escape",
			bubbles: true,
			cancelable: true,
		}),
	);
}

/**
 * Touch drag for grid items (cards + folder tiles), iOS-style arbitration
 * on the shared touchItemIntent thresholds:
 *
 * - tap = open (untouched, native click)
 * - move past intent before lift = folder pager / page scroll owns it
 * - hold 300ms stationary = item lifts as a floating ghost clone (the
 *   DragOverlay pattern: source dims in place, clone follows the finger,
 *   hit-testing always sees the cells beneath — never the ghost itself);
 *   moving drags it (siblings FLIP away via motion layout in real time),
 *   holding to ~1.4s enters selection with this item toggled in
 * - the long-press context menu (520ms) still opens on a stationary hold;
 *   starting the drag closes it, and the selection tier closes it first
 *
 * Desktop mouse/pen keep the HTML5 engine (useGridDnd) untouched. Single
 * item only: group drags, combine and nest stay mouse gestures.
 */
export function useTouchItemDrag(args: TouchItemDragArgs) {
	const [dragging, setDragging] = useState(false);
	const pressRef = useRef<PressState | null>(null);
	const liftTimerRef = useRef<number | null>(null);
	const selectTimerRef = useRef<number | null>(null);
	const scrollFrameRef = useRef<number | null>(null);
	const argsRef = useRef(args);
	argsRef.current = args;

	const clearTimers = () => {
		if (liftTimerRef.current !== null) {
			window.clearTimeout(liftTimerRef.current);
			liftTimerRef.current = null;
		}
		if (selectTimerRef.current !== null) {
			window.clearTimeout(selectTimerRef.current);
			selectTimerRef.current = null;
		}
		if (scrollFrameRef.current !== null) {
			cancelAnimationFrame(scrollFrameRef.current);
			scrollFrameRef.current = null;
		}
	};

	const removeGhost = (press: PressState) => {
		press.ghost?.remove();
		press.ghost = null;
		press.cell.style.opacity = "";
		const scroller = press.cell.closest<HTMLElement>(
			"[data-speed-dial-scroll]",
		);
		if (scroller) delete scroller.dataset.ktabTouchDrag;
	};

	/** Remove ghost now + restore the source cell. */
	const teardown = (press: PressState) => {
		removeGhost(press);
	};

	/**
	 * Animate the ghost onto the source cell's current slot, then reveal.
	 * The source stays dimmed until the ghost lands, so the drop has no
	 * jump or double image.
	 */
	const settleGhost = (press: PressState, done: () => void) => {
		const ghost = press.ghost;
		if (!ghost) {
			done();
			return;
		}
		const target = press.cell.getBoundingClientRect();
		ghost.style.transition = "transform 180ms cubic-bezier(0.16, 1, 0.3, 1)";
		ghost.style.transform = `translate3d(${target.left}px, ${target.top}px, 0) scale(1)`;
		window.setTimeout(() => {
			removeGhost(press);
			done();
		}, 190);
	};

	const finishPress = (mode: "settle" | "cancel" | "abort") => {
		const press = pressRef.current;
		pressRef.current = null;
		clearTimers();
		if (!press) return;
		setDragging(false);
		if (mode === "settle" && press.dragging) {
			settleGhost(press, () => argsRef.current.onSettle(press.ref));
			return;
		}
		if (mode === "cancel" && press.dragging && press.snapshot) {
			// Browser claimed the gesture mid-drag: restore the exact order.
			argsRef.current.onRestore(press.snapshot);
			argsRef.current.onSettleCancelled();
			settleGhost(press, () => undefined);
			return;
		}
		teardown(press);
	};

	/** Edge auto-scroll + hit-test tick while dragging. */
	const applyHitTest = (press: PressState, x: number, y: number) => {
		const hit = document
			.elementFromPoint(x, y)
			?.closest<HTMLElement>("[data-marquee-id]");
		const targetId = hit?.dataset.marqueeId;
		if (!hit || !targetId || targetId === press.ref.id) return;
		const target = argsRef.current.resolveRef(targetId);
		if (!target) return;
		const fakeDragEvent = {
			clientX: x,
			clientY: y,
		} as unknown as Parameters<typeof dropZoneFor>[0];
		const zone = dropZoneFor(fakeDragEvent, hit);
		if (zone === "center") return;
		const stamp = `${target.kind}:${target.id}|${zone}`;
		if (stamp === press.lastStamp) return;
		press.lastStamp = stamp;
		argsRef.current.onLiveReorder(press.ref, target, zone);
	};

	const autoscrollTick = () => {
		scrollFrameRef.current = null;
		const press = pressRef.current;
		if (!press?.dragging) return;
		const scroller = press.cell.closest<HTMLElement>(
			"[data-speed-dial-scroll]",
		);
		if (scroller && press.ghost) {
			const rect = scroller.getBoundingClientRect();
			let dy = 0;
			if (press.lastY > rect.bottom - EDGE_ZONE_PX) {
				const depth =
					(press.lastY - (rect.bottom - EDGE_ZONE_PX)) / EDGE_ZONE_PX;
				dy = Math.min(1, depth) * (MAX_SCROLL_SPEED / 60);
			} else if (press.lastY < rect.top + EDGE_ZONE_PX) {
				const depth = (rect.top + EDGE_ZONE_PX - press.lastY) / EDGE_ZONE_PX;
				dy = -Math.min(1, depth) * (MAX_SCROLL_SPEED / 60);
			}
			if (dy !== 0) {
				scroller.scrollTop += dy;
				// Content moved under a stationary finger: ghost rides along
				// (its delta is recomputed from the live pointer below) and
				// the drop target re-resolves against the shifted grid.
				applyHitTest(press, press.lastX, press.lastY);
			}
		}
		scrollFrameRef.current = requestAnimationFrame(autoscrollTick);
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: mount-once listeners read everything through refs (argsRef/pressRef) by design.
	useEffect(() => {
		const onMove = (event: PointerEvent) => {
			const press = pressRef.current;
			if (!press || event.pointerId !== press.pointerId) return;
			press.lastX = event.clientX;
			press.lastY = event.clientY;
			const deltaX = event.clientX - press.startX;
			const deltaY = event.clientY - press.startY;
			const elapsed = performance.now() - press.startT;
			const intent = touchItemIntent({ deltaX, deltaY, elapsedMs: elapsed });
			if (!press.lifted) {
				if (intent === "drag" || intent === "scroll") finishPress("abort");
				return;
			}
			if (press.selected) return;
			// After lift, direction no longer aborts: a mostly-vertical start
			// is claimed by the browser's pan (pointercancel → restore path),
			// while horizontal/diagonal starts drag and can reach the edges
			// for auto-scroll. The browser arbitrates, not intent.
			const travel = Math.hypot(deltaX, deltaY);
			if (travel <= ITEM_DRAG_INTENT_PX) return;
			if (!press.dragging) {
				press.dragging = true;
				setDragging(true);
				closeOpenContextMenu();
				if (selectTimerRef.current !== null) {
					window.clearTimeout(selectTimerRef.current);
					selectTimerRef.current = null;
				}
				if (scrollFrameRef.current === null) {
					scrollFrameRef.current = requestAnimationFrame(autoscrollTick);
				}
			}
			if (press.ghost) {
				press.ghost.style.transform = `translate3d(${press.rect.x + deltaX}px, ${press.rect.y + deltaY}px, 0) scale(1.04)`;
			}
			applyHitTest(press, event.clientX, event.clientY);
		};
		const onUp = (event: PointerEvent) => {
			const press = pressRef.current;
			if (!press || event.pointerId !== press.pointerId) return;
			const wasLifted = press.lifted;
			finishPress(press.dragging ? "settle" : "abort");
			if (wasLifted) {
				const swallow = (click: MouseEvent) => {
					click.preventDefault();
					click.stopPropagation();
				};
				window.addEventListener("click", swallow, {
					capture: true,
					once: true,
				});
				window.setTimeout(
					() =>
						window.removeEventListener("click", swallow, {
							capture: true,
						}),
					700,
				);
			}
		};
		const onCancel = (event: PointerEvent) => {
			if (pressRef.current?.pointerId === event.pointerId) {
				finishPress("cancel");
			}
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onCancel);
		return () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onCancel);
			finishPress("abort");
		};
	}, []);

	function onPointerDown(event: React.PointerEvent<HTMLElement>) {
		if (event.pointerType !== "touch" || !event.isPrimary) return;
		if (pressRef.current) return;
		const target = event.target;
		if (!(target instanceof Element)) return;
		if (target.closest(INTERACTIVE_SELECTOR)) return;
		const cell = target.closest<HTMLElement>("[data-marquee-id]");
		if (!cell) return;
		const id = cell.dataset.marqueeId;
		if (!id) return;
		const ref = argsRef.current.resolveRef(id);
		if (!ref || argsRef.current.isDragExcluded(id)) return;
		const rect = cell.getBoundingClientRect();
		const press: PressState = {
			pointerId: event.pointerId,
			ref,
			cell,
			startX: event.clientX,
			startY: event.clientY,
			startT: performance.now(),
			rect: { x: rect.left, y: rect.top, w: rect.width, h: rect.height },
			lifted: false,
			dragging: false,
			selected: false,
			lastStamp: "",
			snapshot: null,
			ghost: null,
			lastX: event.clientX,
			lastY: event.clientY,
		};
		pressRef.current = press;
		liftTimerRef.current = window.setTimeout(() => {
			liftTimerRef.current = null;
			if (pressRef.current !== press) return;
			press.lifted = true;
			hapticTick(8);
			press.snapshot = argsRef.current.onDragStart(press.ref);
			// Floating ghost clone (DragOverlay pattern): follows the finger,
			// never hit-testable; the source cell dims in place.
			const ghost = press.cell.cloneNode(true) as HTMLElement;
			ghost.removeAttribute("data-marquee-id");
			ghost.setAttribute("aria-hidden", "true");
			ghost.style.position = "fixed";
			ghost.style.left = "0";
			ghost.style.top = "0";
			ghost.style.width = `${press.rect.w}px`;
			ghost.style.height = `${press.rect.h}px`;
			ghost.style.margin = "0";
			ghost.style.zIndex = "9999";
			ghost.style.pointerEvents = "none";
			ghost.style.opacity = "0.95";
			ghost.style.filter = "drop-shadow(0 18px 32px rgb(0 0 0 / 0.35))";
			ghost.style.transform = `translate3d(${press.rect.x}px, ${press.rect.y}px, 0) scale(1.04)`;
			document.body.appendChild(ghost);
			press.ghost = ghost;
			press.cell.style.opacity = "0.35";
			const scroller = press.cell.closest<HTMLElement>(
				"[data-speed-dial-scroll]",
			);
			if (scroller) scroller.dataset.ktabTouchDrag = "true";
			selectTimerRef.current = window.setTimeout(() => {
				selectTimerRef.current = null;
				if (pressRef.current !== press || press.dragging || press.selected)
					return;
				press.selected = true;
				closeOpenContextMenu();
				hapticTick(15);
				argsRef.current.onToggleSelect(press.ref);
				removeGhost(press);
				press.lifted = false;
			}, TOUCH_SELECT_MS);
		}, TOUCH_LIFT_MS);
	}

	return {
		dragging,
		sectionProps: { onPointerDown },
		// Re-exported for tests/callers that want the menu-tier constant.
		longPressMs: LONG_PRESS_DELAY_MS,
	};
}
