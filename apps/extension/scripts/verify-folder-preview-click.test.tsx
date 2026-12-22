/**
 * Closed folder in Icon mode: preview mini icons are part of the folder
 * tile, not shortcuts — no anchors, clicking a cell opens the folder, and
 * the drag props that move cards into the folder stay on the cells.
 * Card mode keeps its purely visual 2×2 mosaic. Run:
 * cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";

const { window } = parseHTML(
	"<!doctype html><html><body><div id='root'></div></body></html>",
);
window.matchMedia = () =>
	({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}) as never;

Object.assign(globalThis, {
	window,
	document: window.document,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	Event: window.Event,
	ResizeObserver: class {
		observe() {}
		disconnect() {}
		unobserve() {}
	},
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0) as unknown as number,
	cancelAnimationFrame: (handle: number) => clearTimeout(handle),
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { FolderPreviewCard } = await import(
	"../src/components/newtab/folders/folder-preview-card"
);
const { useSetupStore } = await import("../src/stores/setup-store");
const { DEFAULT_SETUP } = await import("../src/lib/constants");

let root: Root | null = null;

const previewCards = ["a", "b", "c"].map((id) => ({
	id,
	url: `https://example.com/${id}`,
	thumbId: null,
	favicon: "https://example.com/favicon.ico",
}));

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='root'></div>";
});

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function dispatch(element: Element, type: string) {
	element.dispatchEvent(
		new window.Event(type, { bubbles: true, cancelable: true }),
	);
}

async function mountIconLayout(handlers: {
	onClick: () => void;
	onOpen: () => void;
}) {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		settings: {
			...DEFAULT_SETUP.settings,
			dialLayout: "icon",
		},
	});
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(
			createElement(FolderPreviewCard, {
				id: "folder-1",
				name: "Reading",
				itemCount: 3,
				previewCards,
				onClick: handlers.onClick,
				onOpen: handlers.onOpen,
				onNewSubfolder: () => {},
				onDelete: () => {},
				dragContainerId: "root",
			}),
		);
	});
	await tick();
}

test("icon-mode folder previews have no anchors: the tile is one target", async () => {
	await mountIconLayout({ onClick: () => {}, onOpen: () => {} });
	const preview = document.querySelector(".icon-folder-preview");
	expect(preview).not.toBeNull();
	expect(preview?.querySelectorAll("a")).toHaveLength(0);
	// Three filled cells plus six empty slots in the 3×3 mosaic.
	expect(
		preview?.querySelectorAll(".icon-folder-preview-cell"),
	).toHaveLength(3);
});

test("clicking a mini icon opens the folder instead of navigating", async () => {
	const calls: string[] = [];
	await mountIconLayout({
		onClick: () => calls.push("tile-click"),
		onOpen: () => calls.push("open-folder"),
	});
	const cell = document.querySelector(".icon-folder-preview-cell");
	if (!cell) throw new Error("preview cell missing");
	await act(async () => {
		dispatch(cell, "click");
		await tick();
	});
	expect(calls).toEqual(["tile-click"]);
});

test("preview cells carry the dnd-kit drop payload for card-into-folder drops", async () => {
	await mountIconLayout({ onClick: () => {}, onOpen: () => {} });
	const cell = document.querySelector<HTMLElement>(
		".icon-folder-preview-cell",
	);
	if (!cell) throw new Error("preview cell missing");
	// The native draggable is gone (dnd-kit owns the gesture); the cell
	// stamps its coordinator payload for hit-test resolution instead.
	expect(cell.getAttribute("draggable")).toBeNull();
	expect(cell.getAttribute("data-dnd-target-type")).toBe("preview-item");
	expect(cell.getAttribute("data-dnd-container")).toBe("root");
	expect(cell.getAttribute("data-dnd-folder-id")).toBe("folder-1");
	expect(cell.getAttribute("data-dnd-card-id")).toBe("a");
});

test("card mode keeps the visual mosaic with no links either", async () => {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		settings: { ...DEFAULT_SETUP.settings, dialLayout: "card" },
	});
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(
			createElement(FolderPreviewCard, {
				id: "folder-1",
				name: "Reading",
				itemCount: 3,
				previewCards,
				onClick: () => {},
				onOpen: () => {},
				onNewSubfolder: () => {},
				onDelete: () => {},
			}),
		);
	});
	await tick();
	expect(document.querySelector(".icon-folder-preview")).toBeNull();
	expect(document.querySelectorAll("a")).toHaveLength(0);
});
