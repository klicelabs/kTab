/**
 * Compact folder carousel: the active pill is revealed on mount and when
 * the active root changes, without any tap/focus on the pill.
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
// code (Tabs indicator, glass surfaces) never divides by NaN.
window.HTMLElement.prototype.getBoundingClientRect = () =>
	({
		left: 0,
		top: 0,
		right: 200,
		bottom: 40,
		width: 200,
		height: 40,
		x: 0,
		y: 0,
		toJSON: () => ({}),
	}) as DOMRect;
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

const CENTERED = { block: "nearest", inline: "center" } as const;

test("compact mount centers the persisted active pill", async () => {
	await renderTabs(true, "c");
	expect(pillReveals()).toEqual([{ tabId: "c", options: CENTERED }]);
});

test("compact centers the new active pill when activeRootId changes", async () => {
	await renderTabs(true, "c");
	scrollCalls = [];
	await renderTabs(true, "b");
	expect(pillReveals()).toEqual([{ tabId: "b", options: CENTERED }]);
});

test("spacious never scrolls a pill into view on mount or change", async () => {
	await renderTabs(false, "c");
	expect(pillReveals()).toEqual([]);
	await renderTabs(false, "b");
	expect(pillReveals()).toEqual([]);
});
