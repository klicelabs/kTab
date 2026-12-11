/**
 * Touch arbitration (@ktab/ui/lib/touch): one shared decision for every
 * surface that is both draggable and menu-able. Stationary hold → context
 * menu; sideways travel past intent → drag; mostly-vertical travel →
 * scroll (cancels both); short still press → tap. The drag intent travel
 * sits beyond the long-press tolerance, so a drag can never start while
 * the menu timer is still armed.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	ITEM_DRAG_INTENT_PX,
	LONG_PRESS_DELAY_MS,
	LONG_PRESS_TOLERANCE_PX,
	touchItemIntent,
} from "../../../packages/ui/src/lib/touch";

const read = (relative: string) =>
	readFileSync(new URL(relative, import.meta.url), "utf8").replace(
		/\r\n/g,
		"\n",
	);

test("threshold order: menu cancels before drag may start", () => {
	expect(ITEM_DRAG_INTENT_PX).toBeGreaterThan(LONG_PRESS_TOLERANCE_PX);
	expect(LONG_PRESS_DELAY_MS).toBeGreaterThanOrEqual(450);
});

test("a stationary hold classifies as long-press, a short press as tap", () => {
	expect(
		touchItemIntent({ deltaX: 3, deltaY: -2, elapsedMs: LONG_PRESS_DELAY_MS }),
	).toBe("long-press");
	expect(touchItemIntent({ deltaX: 2, deltaY: 0, elapsedMs: 120 })).toBe("tap");
	expect(touchItemIntent({ deltaX: 0, deltaY: 0, elapsedMs: 0 })).toBe("tap");
});

test("sideways travel past intent is a drag, vertical travel is a scroll", () => {
	expect(touchItemIntent({ deltaX: -40, deltaY: 5, elapsedMs: 80 })).toBe(
		"drag",
	);
	expect(touchItemIntent({ deltaX: 4, deltaY: -60, elapsedMs: 80 })).toBe(
		"scroll",
	);
	// Diagonal mostly-vertical still reads as scroll (page keeps the gesture).
	expect(touchItemIntent({ deltaX: 20, deltaY: -50, elapsedMs: 80 })).toBe(
		"scroll",
	);
});

test("widgets drag on the shared intent threshold, not a private one", () => {
	const widgetSection = read("../src/components/newtab/widget-section.tsx");
	expect(widgetSection).toContain("ITEM_DRAG_INTENT_PX");
	expect(widgetSection).toContain(
		"WIDGET_DRAG_THRESHOLD = ITEM_DRAG_INTENT_PX",
	);
});

test("grid touch drag lifts, drags, then selects — pager yields to the lift", () => {
	const touchDrag = read("../src/hooks/use-touch-item-drag.ts");
	expect(touchDrag).toContain("TOUCH_LIFT_MS = 300");
	expect(touchDrag).toContain("TOUCH_SELECT_MS = 1400");
	expect(touchDrag).toContain("data-marquee-id");
	expect(touchDrag).toContain("ktabTouchDrag");
	expect(touchDrag).toContain("onLiveReorder");
	// The folder pager aborts its gesture once an item has lifted.
	const pager = read("../src/hooks/use-folder-pager.ts");
	expect(pager).toContain("ktabTouchDrag");
	// Haptics: long-press open ticks; the helper is guarded.
	const contextMenu = read(
		"../../../packages/ui/src/components/motion/context-menu.tsx",
	);
	expect(contextMenu).toContain("hapticTick(10)");
	expect(touchDrag).toContain("hapticTick(8)");
});

test("touch drag floats a ghost clone and never hit-tests itself", () => {
	const touchDrag = read("../src/hooks/use-touch-item-drag.ts");
	// DragOverlay pattern: the ghost is pointer-events-none so
	// elementFromPoint always sees the cells beneath (the old transform-
	// the-source approach hit-tested the dragged cell itself and live
	// reorder never fired); the source dims in place.
	expect(touchDrag).toContain('ghost.style.pointerEvents = "none"');
	expect(touchDrag).toContain("cloneNode(true)");
	expect(touchDrag).toContain("applyHitTest");
	// Edge auto-scroll while dragging, with the browser as vertical arbiter.
	expect(touchDrag).toContain("EDGE_ZONE_PX");
	expect(touchDrag).toContain("autoscrollTick");
	// Cancel restores the exact pre-drag order via the snapshot.
	expect(touchDrag).toContain("onRestore");
	expect(touchDrag).toContain('finishPress("cancel")');
	// Starting the drag closes any long-press menu instead of fighting it.
	expect(touchDrag).toContain("closeOpenContextMenu");
});

test("the context-menu trigger runs on the shared long-press constants", () => {
	const contextMenu = read(
		"../../../packages/ui/src/components/motion/context-menu.tsx",
	);
	expect(contextMenu).toContain("LONG_PRESS_DELAY_MS");
	expect(contextMenu).toContain("LONG_PRESS_TOLERANCE_PX");
	expect(contextMenu).not.toContain("const LONG_PRESS_DELAY =");
});
