export const TOUCH_GESTURE_CLASS = "select-none [-webkit-touch-callout:none]";

/**
 * Shared touch-item arbitration. Every component that is both draggable
 * and menu-able (bookmark cards, folder pills, widgets, quick links)
 * decides its press with the same three thresholds, so the gestures can
 * never fight: a stationary hold past the delay opens the context menu, a
 * sideways/diagonal move past the intent travel starts the drag, a
 * mostly-vertical move is a scroll that cancels both, and a short still
 * press stays a plain click.
 *
 * Order matters: the drag intent travel (12px) sits beyond the long-press
 * tolerance (10px), so by the time a drag may start the menu timer has
 * already been cancelled — and a menu that DID open (stationary hold)
 * aborts any pager/drag the same finger tries to start afterward.
 */
export const LONG_PRESS_DELAY_MS = 520;
export const LONG_PRESS_TOLERANCE_PX = 10;
export const ITEM_DRAG_INTENT_PX = 12;

export type TouchItemIntent = "tap" | "long-press" | "drag" | "scroll";

/**
 * Short vibration affordance for touch gestures (Android Vibration API;
 * no-op where unsupported, e.g. iOS Safari). Best-effort only.
 */
export function hapticTick(ms = 10): void {
	try {
		if (typeof navigator !== "undefined" && "vibrate" in navigator) {
			navigator.vibrate(ms);
		}
	} catch {
		// Haptics are decoration — never let them break a gesture.
	}
}

/** Classify a live touch press from its travel + still-down duration. */
export function touchItemIntent(input: {
	deltaX: number;
	deltaY: number;
	elapsedMs: number;
}): TouchItemIntent {
	const travel = Math.hypot(input.deltaX, input.deltaY);
	if (travel > ITEM_DRAG_INTENT_PX) {
		return Math.abs(input.deltaY) > Math.abs(input.deltaX) ? "scroll" : "drag";
	}
	if (input.elapsedMs >= LONG_PRESS_DELAY_MS) return "long-press";
	return "tap";
}

/**
 * The same opt-out for a gesture surface that wraps content the consumer owns:
 * a scroller, a context-menu trigger, a sheet header, a list row. Selection is
 * suppressed only where the platform runs its own press gestures — a coarse
 * pointer — so a mouse user can still select and copy that content. If the
 * gesture itself would paint a selection under the cursor, add `select-none`
 * for the duration of the gesture rather than reaching for
 * `TOUCH_GESTURE_CLASS`.
 *
 * `pointer: coarse` describes the *primary* pointer and nothing else, so a
 * hybrid machine reads it wrong in both directions: a tablet with a mouse
 * plugged in keeps touch as primary and loses mouse selection, and a laptop
 * with a touchscreen keeps the mouse as primary and leaves selection live
 * under a finger. No media query can answer per interaction — the query is
 * about the device, and the question is about the gesture in progress. The
 * default stays here because it is right on the machines that are one thing or
 * the other, and losing a selection is a nuisance; where the miss costs a
 * *gesture* instead, the surface pairs it with `holdSelection` on the press.
 */
export const TOUCH_GESTURE_CONTENT_CLASS =
	"[-webkit-touch-callout:none] pointer-coarse:select-none";

/**
 * Suppress selection on `element` for as long as a gesture is running on it,
 * whatever the primary pointer of the machine happens to be. Returns the
 * release. Inline, so it wins over the class above and is gone again the
 * moment the gesture ends.
 *
 * For the press gestures a native selection would otherwise steal — a
 * long-press that opens a menu. Elsewhere prefer the classes: a surface that
 * takes selection away for the whole session is a surface whose text nobody
 * can copy.
 */
export function holdSelection(element: HTMLElement) {
	element.style.setProperty("user-select", "none");
	element.style.setProperty("-webkit-user-select", "none");
	return () => {
		element.style.removeProperty("user-select");
		element.style.removeProperty("-webkit-user-select");
	};
}

/**
 * Pointer capture, best effort. WebKit throws `NotFoundError` when the pointer
 * is already gone by the time the handler runs — routine on iOS, where the
 * system can claim the touch first — and an uncaught throw takes the rest of
 * the handler, the gesture included, down with it. Touch pointers carry
 * implicit capture anyway, so losing it is never fatal.
 */
export function capturePointer(element: Element, pointerId: number) {
	try {
		element.setPointerCapture(pointerId);
	} catch {
		// Pointer is no longer active — implicit capture still applies on touch.
	}
}

/** Release a capture taken with `capturePointer`, ignoring a stale pointer. */
export function releasePointer(element: Element, pointerId: number) {
	try {
		if (element.hasPointerCapture(pointerId)) {
			element.releasePointerCapture(pointerId);
		}
	} catch {
		// Capture was already dropped by the browser.
	}
}

/**
 * Whether this event came from a pointer that is *hovering*: not a touch, and
 * not currently pressed. Which input the user is holding right now is not
 * something a device capability can answer — a touchscreen laptop hovers and
 * taps, and iPadOS reports a fine hovering pointer for a finger — so both
 * paths stay live and each handler branches on the event it was given.
 *
 * A pen resting on the glass is making contact, not hovering: `buttons` is the
 * tell, and it sends a pen tap down the same route a finger takes.
 *
 * This answers what an *enter* asks. A leave is the other half of a pair and
 * has to be read against the enter that started it — `useHoverGesture` in
 * `lib/hooks/use-hover-gesture` does that, and hover surfaces should use it
 * rather than asking this question twice.
 */
export const isHoveringPointer = (event: {
	pointerType: string;
	buttons: number;
}) => event.pointerType !== "touch" && event.buttons === 0;
