/**
 * Folder pill touch reorder contract.
 *
 * Pills used to be mouse-only (HTML5 drag never fires for touch). The touch
 * path mirrors the gap drag: hold-lift arms, preview writes the order live,
 * drop commits once, cancel walks back. The lane is a native scroller, so
 * after the lift a non-passive touchmove preventDefault owns the gesture
 * (touch-action set mid-gesture is too late — the browser already judged
 * it at touchstart and would pointercancel us into a lane scroll).
 * Behavioral evidence: scripts/bench-pills.mjs (tap/hold/drag/cancel).
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const tabsSource = readFileSync(
	new URL("../src/components/newtab/toolbar/folder-tabs.tsx", import.meta.url),
	"utf8",
)
	.replace(/\r\n/g, "\n")
	.replace(/\s+/g, " ");
const pillSource = readFileSync(
	new URL("../../../packages/ui/src/product/toolbar-pill.tsx", import.meta.url),
	"utf8",
).replace(/\r\n/g, "\n");

test("host wires touch drag onto every pill", () => {
	expect(tabsSource).toContain("touchDragProps");
	expect(tabsSource).toContain("onPillPointerDown(e, folder.id)");
	expect(pillSource).toContain("touchDragProps?");
	// Spread on the rendered button, after the mouse drag handlers.
	expect(pillSource).toContain("{...touchDragProps}");
});

test("lift arms the drag and captures history like the mouse dragstart", () => {
	expect(tabsSource).toContain(
		"beginGestureCapture(setup.cards, setup.folders, setup.itemOrder)",
	);
	expect(tabsSource).toContain("freezeDragGroup(");
	expect(tabsSource).toContain("hapticTick(8)");
	// Touch-only: mouse/pen keep the HTML5 path untouched.
	expect(tabsSource).toContain('event.pointerType !== "touch"');
});

test("lane takeover is stopped only after the lift", () => {
	expect(tabsSource).toContain(
		'window.addEventListener("touchmove", press.onTouchMove',
	);
	expect(tabsSource).toContain("passive: false");
	expect(tabsSource).toContain(
		"if (press.lifted) touchEvent.preventDefault();",
	);
	// Pre-lift horizontal movement aborts to the lane scroll.
	expect(tabsSource).toContain('finishPillPress("abort")');
});

test("preview writes live, drop commits once, cancel walks back", () => {
	expect(tabsSource).toContain(
		"onPreviewReorderFolders?.(press.id, targetId, position)",
	);
	expect(tabsSource).toContain(
		"onCommitReorderFolders?.( press.id, press.lastTargetId, press.lastPosition, )",
	);
	expect(tabsSource).toContain(
		'onPreviewReorderFolders?.(press.id, press.origNextId, "before")',
	);
	expect(tabsSource).toContain("clearFrozenDragGroup()");
	// Lane auto-scroll while dragging near an edge.
	expect(tabsSource).toContain("lane.scrollLeft +=");
});
