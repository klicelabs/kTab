/**
 * Compact folder carousel: the active pill is revealed on mount and when
 * the active root changes, without any tap/focus on the pill — by scrolling
 * the lane itself the minimum needed, flush against the crossed edge
 * (Vivaldi-style edge stickiness, never centered), and never via
 * scrollIntoView (which also scrolls ancestors and shifted the whole page
 * near the lane's end).
 *
 * On the compact tier there is no contextual title fallback, so a lane
 * opening at scrollLeft 0 on a persisted active folder (or after
 * Back/Forward navigation) hid the current folder entirely. The spacious
 * tier truncates folders into the overflow instead and must never scroll.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FolderTabs } from "../src/components/newtab/toolbar/folder-tabs";
import type { Folder } from "../src/types";

// ---- DOM environment (same linkedom harness as the overflow-menu test) ---
const { window } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
);
const raf = (callback: FrameRequestCallback) =>
	setTimeout(() => callback(Date.now()), 0) as unknown as number;

Object.assign(globalThis, {
	window,
	document: window.document,
	self: window,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	Event: window.Event,
	requestAnimationFrame: raf,
	cancelAnimationFrame: (id: number) => clearTimeout(id),
	ResizeObserver: class {
		observe() {}
		unobserve() {}
		disconnect() {}
	},
	// The lib GlassSegmented observes its bar/segments through the global
	// MutationObserver (linkedom ships none; no observation needed here).
	MutationObserver: class {
		observe() {}
		disconnect() {}
		takeRecords() {
			return [];
		}
	},
	getComputedStyle: () => ({ getPropertyValue: () => "" }),
	matchMedia: () => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}),
});
Object.defineProperty(window, "innerWidth", {
	configurable: true,
	value: 1000,
});
Object.defineProperty(window, "innerHeight", {
	configurable: true,
	value: 1000,
});
// linkedom has no layout: give every element a finite box so measurement
// code (Tabs indicator, glass surfaces) never divides by NaN. Pills get
// distinct lefts (a=0, b=200, c=400, all 200 wide) so the lane-local scroll
// math has real geometry to work on; the lane reports a 300px viewport over
// 900px of content.
const PILL_LEFTS: Record<string, number> = { a: 0, b: 200, c: 400 };
// Visual pill positions shift with the lane's scrollLeft, like real rects.
let laneScrollLeftValue = 0;
window.HTMLElement.prototype.getBoundingClientRect = function (
	this: HTMLElement,
) {
	const base = PILL_LEFTS[this.dataset?.tabId ?? ""];
	const left = base === undefined ? 0 : base - laneScrollLeftValue;
	return {
		left,
		top: 0,
		right: left + 200,
		bottom: 40,
		width: 200,
		height: 40,
		x: left,
		y: 0,
		toJSON: () => ({}),
	} as DOMRect;
};
Object.defineProperty(window.HTMLElement.prototype, "clientWidth", {
	configurable: true,
	get(this: HTMLElement) {
		return this.dataset?.toolbarPillCarousel === "true" ? 300 : 200;
	},
});
Object.defineProperty(window.HTMLElement.prototype, "scrollWidth", {
	configurable: true,
	get(this: HTMLElement) {
		return this.dataset?.toolbarPillCarousel === "true" ? 900 : 200;
	},
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// ---- scrollIntoView stub ---------------------------------------------------
interface ScrollCall {
	tabId: string | null;
	options: ScrollIntoViewOptions | undefined;
}

let scrollCalls: ScrollCall[] = [];

window.Element.prototype.scrollIntoView = function (
	this: Element,
	options?: ScrollIntoViewOptions,
) {
	scrollCalls.push({
		tabId: (this as HTMLElement).dataset?.tabId ?? null,
		options,
	});
};

/** Reveal calls that targeted a folder pill (the behaviour under test). */
function pillReveals(): ScrollCall[] {
	return scrollCalls.filter((call) => call.tabId !== null);
}

// ---- Lane scrollTo capture ---------------------------------------------------
// The carousel must scroll ITSELF (lane.scrollTo with a clamped left), never
// scrollIntoView: the latter also scrolls ancestors, which shifted the whole
// page when the active pill was near the end of the lane.
let laneScrolls: Array<number | undefined> = [];

window.HTMLElement.prototype.scrollTo = function (
	this: HTMLElement,
	options?: ScrollToOptions,
) {
	const left = typeof options === "number" ? options : options?.left;
	laneScrolls.push(left);
	// Like the real lane: the scroll position sticks for the next reveal.
	if (typeof left === "number") {
		this.scrollLeft = left;
		laneScrollLeftValue = left;
	}
};

// ---- Harness ---------------------------------------------------------------
const FOLDERS: Folder[] = [
	{ id: "a", name: "Alpha", parentId: null, order: 0 },
	{ id: "b", name: "Beta", parentId: null, order: 1 },
	{ id: "c", name: "Gamma", parentId: null, order: 2 },
];

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	scrollCalls = [];
	laneScrolls = [];
	laneScrollLeftValue = 0;
	document.body.innerHTML = "<div id='app'></div>";
});

function Harness({
	compact,
	activeRootId,
}: {
	compact: boolean;
	activeRootId: string;
}) {
	return (
		<FolderTabs
			folders={FOLDERS}
			hiddenFolders={[]}
			activeRootId={activeRootId}
			activeFolderId={activeRootId}
			navigationDirection="forward"
			compact={compact}
			onAddFolder={(name) => `created:${name}`}
			onSelectFolder={() => {}}
		/>
	);
}

async function renderTabs(compact: boolean, activeRootId: string) {
	const mountPoint = document.getElementById("app");
	if (!mountPoint) throw new Error("test mount missing");
	root ??= createRoot(mountPoint);
	await act(async () => {
		root?.render(<Harness compact={compact} activeRootId={activeRootId} />);
	});
}

// Geometry from the stubs above: lane viewport 300 over content 900
// (max scrollLeft 600), pills 200 wide at lefts a=0, b=200, c=400, lane at
// scrollLeft 0. Edge reveal: c (400..600) crosses the right edge →
// 600 - 300 = 300 (flush right); going back to b from scrollLeft 300, b's
// left edge (200) is left of the window → 200 (flush left). Never centered.
test("compact mount reveals the persisted active pill at the right edge", async () => {
	await renderTabs(true, "c");
	expect(laneScrolls).toEqual([300]);
	// The page-shift bug: no pivot through scrollIntoView on the pill.
	expect(pillReveals()).toEqual([]);
});

test("compact reveals the new active pill at the left edge when paging back", async () => {
	await renderTabs(true, "c");
	laneScrolls = [];
	await renderTabs(true, "b");
	expect(laneScrolls).toEqual([200]);
	expect(pillReveals()).toEqual([]);
});

test("spacious never scrolls the lane on mount or change", async () => {
	await renderTabs(false, "c");
	expect(laneScrolls).toEqual([]);
	expect(pillReveals()).toEqual([]);
	await renderTabs(false, "b");
	expect(laneScrolls).toEqual([]);
	expect(pillReveals()).toEqual([]);
});
