import {
	hapticTick,
	ITEM_DRAG_INTENT_PX,
	LONG_PRESS_DELAY_MS,
	touchItemIntent,
} from "@ktab/ui/lib/touch";
import { useEffect, useRef, useState } from "react";
import { dropZoneFor } from "../lib/dnd";
import type { ItemRef } from "../lib/item-order";

/** Stationary hold before the item lifts (drag armed). */
export const TOUCH_LIFT_MS = 300;
/** Continued stationary hold after lift+menu: enter selection mode. */
export const TOUCH_SELECT_MS = 1400;

export interface TouchItemDragArgs {
	/** Resolve a marquee cell id to its item ref (null = not draggable). */
	resolveRef: (id: string) => ItemRef | null;
	/** True when touching this item must not start a (single) touch drag. */
	isDragExcluded: (id: string) => boolean;
	/** Gesture capture + selection freeze (DialGrid owns the semantics). */
	onDragStart: (ref: ItemRef) => void;
	/** Live reorder while dragging (single item, this container). */
	onLiveReorder: (
		dragged: ItemRef,
		target: ItemRef,
		position: "before" | "after",
	) => void;
	/** Settle a finished/cancelled drag (history commit in DialGrid). */
	onSettle: (ref: ItemRef) => void;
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
	lifted: boolean;
	dragging: boolean;
	selected: boolean;
	lastStamp: string;
}

const INTERACTIVE_SELECTOR =
	'button, input, textarea, select, [contenteditable="true"]';

/**
 * Touch drag for grid items (cards + folder tiles), iOS-style arbitration
 * on top of the shared touchItemIntent thresholds:
 *
 * - tap = open (untouched, native click)
 * - move past intent before lift = folder pager / page scroll owns it
 * - hold 300ms stationary = item lifts (tick + scale); from there,
 *   moving drags it (siblings FLIP away via motion layout), holding to
 *   ~1.4s enters selection with this item toggled in
 * - the long-press context menu (520ms) still opens on a stationary hold;
 *   the selection tier closes it first (Escape) so the tiers never stack
 *
 * Desktop mouse/pen keep the HTML5 engine (useGridDnd) untouched. Single
 * item only: group drags, combine and nest stay mouse gestures.
 */
export function useTouchItemDrag(args: TouchItemDragArgs) {
	const [dragging, setDragging] = useState(false);
	const pressRef = useRef<PressState | null>(null);
	const liftTimerRef = useRef<number | null>(null);
	const selectTimerRef = useRef<number | null>(null);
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
	};

	const clearCellVisual = (cell: HTMLElement) => {
		cell.style.transition = "transform 180ms cubic-bezier(0.16, 1, 0.3, 1)";
		cell.style.transform = "";
		cell.style.zIndex = "";
		cell.style.position = "";
		window.setTimeout(() => {
			cell.style.transition = "";
		}, 200);
		const scroller = cell.closest<HTMLElement>("[data-speed-dial-scroll]");
		if (scroller) delete scroller.dataset.ktabTouchDrag;
	};

	const cancelPress = (settle: boolean) => {
		const press = pressRef.current;
		pressRef.current = null;
		clearTimers();
		if (!press) return;
		if (press.lifted) clearCellVisual(press.cell);
		setDragging(false);
		if (settle && press.dragging) argsRef.current.onSettle(press.ref);
	};

	useEffect(() => {
		const onMove = (event: PointerEvent) => {
			const press = pressRef.current;
			if (!press || event.pointerId !== press.pointerId) return;
			const deltaX = event.clientX - press.startX;
			const deltaY = event.clientY - press.startY;
			const elapsed = performance.now() - press.startT;
			const intent = touchItemIntent({ deltaX, deltaY, elapsedMs: elapsed });
			if (!press.lifted) {
				// Moved before lift: pager (horizontal) or scroll (vertical)
				// owns this touch — cancel the arm silently.
				if (intent === "drag" || intent === "scroll") cancelPress(false);
				return;
			}
			if (press.selected) return;
			if (intent === "scroll" && !press.dragging) {
				// Vertical-dominant after lift but before drag travel: let the
				// browser's pan claim it (pointercancel follows) — abort here
				// so visuals never strand.
				cancelPress(false);
				return;
			}
			const travel = Math.hypot(deltaX, deltaY);
			if (travel <= ITEM_DRAG_INTENT_PX) return;
			if (!press.dragging) {
				press.dragging = true;
				setDragging(true);
				if (selectTimerRef.current !== null) {
					window.clearTimeout(selectTimerRef.current);
					selectTimerRef.current = null;
				}
			}
			press.cell.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0) scale(1.04)`;
			const hit = document
				.elementFromPoint(event.clientX, event.clientY)
				?.closest<HTMLElement>("[data-marquee-id]");
			const targetId = hit?.dataset.marqueeId;
			if (!hit || !targetId || targetId === press.ref.id) return;
			const target = argsRef.current.resolveRef(targetId);
			if (!target) return;
			const fakeDragEvent = {
				clientX: event.clientX,
				clientY: event.clientY,
			} as DragEvent;
			const zone = dropZoneFor(
				fakeDragEvent as unknown as Parameters<typeof dropZoneFor>[0],
				hit,
			);
			if (zone === "center") return;
			const stamp = `${target.kind}:${target.id}|${zone}`;
			if (stamp === press.lastStamp) return;
			press.lastStamp = stamp;
			argsRef.current.onLiveReorder(press.ref, target, zone);
		};
		const onUp = (event: PointerEvent) => {
			const press = pressRef.current;
			if (!press || event.pointerId !== press.pointerId) return;
			const wasLifted = press.lifted;
			const wasDragging = press.dragging;
			pressRef.current = null;
			clearTimers();
			if (press.lifted) clearCellVisual(press.cell);
			setDragging(false);
			if (wasDragging) argsRef.current.onSettle(press.ref);
			if (wasLifted) {
				// A held press must not also navigate on release.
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
				cancelPress(true);
			}
		};
		window.addEventListener("pointermove", onMove);
		window.addEventListener("pointerup", onUp);
		window.addEventListener("pointercancel", onCancel);
		return () => {
			window.removeEventListener("pointermove", onMove);
			window.removeEventListener("pointerup", onUp);
			window.removeEventListener("pointercancel", onCancel);
			cancelPress(false);
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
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
		const press: PressState = {
			pointerId: event.pointerId,
			ref,
			cell,
			startX: event.clientX,
			startY: event.clientY,
			startT: performance.now(),
			lifted: false,
			dragging: false,
			selected: false,
			lastStamp: "",
		};
		pressRef.current = press;
		liftTimerRef.current = window.setTimeout(() => {
			liftTimerRef.current = null;
			if (pressRef.current !== press) return;
			press.lifted = true;
			hapticTick(8);
			press.cell.style.position = "relative";
			press.cell.style.zIndex = "30";
			press.cell.style.transform = "scale(1.03)";
			// The folder pager must not claim this touch's later moves.
			const scroller = press.cell.closest<HTMLElement>(
				"[data-speed-dial-scroll]",
			);
			if (scroller) scroller.dataset.ktabTouchDrag = "true";
			argsRef.current.onDragStart(press.ref);
			selectTimerRef.current = window.setTimeout(() => {
				selectTimerRef.current = null;
				if (pressRef.current !== press || press.dragging || press.selected)
					return;
				press.selected = true;
				// Close the long-press menu first (it owns Escape), then select.
				const menuItem = document.querySelector<HTMLElement>(
					"[data-context-menu-portal] [data-context-menu-item]",
				);
				menuItem?.dispatchEvent(
					new KeyboardEvent("keydown", {
						key: "Escape",
						bubbles: true,
						cancelable: true,
					}),
				);
				hapticTick(15);
				argsRef.current.onToggleSelect(press.ref);
				clearCellVisual(press.cell);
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
