/**
 * Folder enter-vs-expand preference: storage normalization (default
 * "navigate"), the pure dispatch/row helpers, and the expanded panel
 * itself — title above/outside the card, backdrop + Esc dismissal,
 * nested-folder replacement, and the Open-folder navigation affordance.
 * Run: cd apps/extension && bun test --isolate scripts/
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

const { FolderExpandOverlay } = await import(
	"../src/components/newtab/folders/folder-expand-overlay"
);
const { DEFAULT_SETTINGS } = await import("../src/lib/constants");
const {
	expandRowCount,
	folderOpenActionFor,
	normalizeFolderOpenBehavior,
} = await import("../src/lib/folder-expand");
const { normalizeState } = await import("../src/lib/storage");
const { useFolderExpandStore } = await import(
	 "../src/stores/folder-expand-store"
);
const { useSetupStore } = await import("../src/stores/setup-store");

let root: Root | null = null;

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function seedStore() {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		folders: [
			{ id: "home", name: "Home", order: 0, parentId: null },
			{ id: "fold", name: "Reading", order: 0, parentId: "home" },
			{ id: "sub", name: "Deep", order: 1, parentId: "fold" },
			{ id: "empty", name: "Empty", order: 1, parentId: "home" },
		],
		cards: [
			{
				id: "c1",
				folderId: "fold",
				title: "Alpha",
				url: "https://example.com/alpha",
				favicon: null,
				thumbId: null,
				order: 0,
			},
			{
				id: "c2",
				folderId: "fold",
				title: "Beta",
				url: "https://example.com/beta",
				favicon: null,
				thumbId: null,
				order: 2,
			},
			{
				id: "c3",
				folderId: "sub",
				title: "Nested",
				url: "https://example.com/nested",
				favicon: null,
				thumbId: null,
				order: 0,
			},
		],
		activeFolderId: "home",
		settings: { ...DEFAULT_SETTINGS, folderOpenBehavior: "expand" },
		itemOrder: {
			__root__: ["folder:home"],
			home: ["folder:fold", "folder:empty"],
			fold: ["card:c1", "folder:sub", "card:c2"],
			sub: ["card:c3"],
			empty: [],
		},
	});
	useFolderExpandStore.getState().close();
}

afterEach(async () => {
	await act(async () => {
		root?.unmount();
		await tick();
	});
	root = null;
	document.body.innerHTML = "<div id='root'></div>";
	useFolderExpandStore.getState().close();
});

async function mountOverlay(onNavigateFolder: (id: string) => void = () => {}) {
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(
			createElement(FolderExpandOverlay, { onNavigateFolder }),
		);
	});
	await tick();
}

function dispatchKeyDown(key: string) {
	const event = new window.Event("keydown", { bubbles: true, cancelable: true });
	Object.defineProperty(event, "key", { value: key });
	window.dispatchEvent(event);
}

test("default folderOpenBehavior is navigate; stored expand survives, junk falls back", () => {
	expect(DEFAULT_SETTINGS.folderOpenBehavior).toBe("navigate");
	expect(normalizeFolderOpenBehavior("expand", "navigate")).toBe("expand");
	expect(normalizeFolderOpenBehavior("navigate", "expand")).toBe("navigate");
	expect(normalizeFolderOpenBehavior("bogus", "navigate")).toBe("navigate");
	expect(normalizeFolderOpenBehavior(undefined, "navigate")).toBe("navigate");

	const base = {
		folders: [{ id: "home", name: "Home", order: 0, parentId: null }],
		cards: [],
		activeFolderId: "home",
	};
	const missing = normalizeState({
		...base,
		settings: { ...DEFAULT_SETTINGS },
	} as never);
	expect(missing.settings.folderOpenBehavior).toBe("navigate");
	const stored = normalizeState({
		...base,
		settings: { ...DEFAULT_SETTINGS, folderOpenBehavior: "expand" },
	} as never);
	expect(stored.settings.folderOpenBehavior).toBe("expand");
	const junk = normalizeState({
		...base,
		settings: { ...DEFAULT_SETTINGS, folderOpenBehavior: "sideways" },
	} as never);
	expect(junk.settings.folderOpenBehavior).toBe("navigate");
});

test("dispatch resolution and row derivation are pure", () => {
	expect(folderOpenActionFor("navigate")).toBe("navigate");
	expect(folderOpenActionFor("expand")).toBe("expand");
	expect(expandRowCount(0, 6)).toBe(0);
	expect(expandRowCount(1, 6)).toBe(1);
	expect(expandRowCount(6, 6)).toBe(1);
	expect(expandRowCount(7, 6)).toBe(2);
	expect(expandRowCount(13, 6)).toBe(3);
	expect(expandRowCount(5, 0)).toBe(5);
});

test("expanded panel: title above and outside the card, items listed inside", async () => {
	seedStore();
	await mountOverlay();
	await act(async () => {
		useFolderExpandStore.getState().open("fold");
		await tick();
	});
	const title = document.querySelector("[data-folder-expand-title]");
	expect(title?.textContent).toBe("Reading");
	const panel = document.querySelector("[data-folder-expand-panel]");
	expect(panel).not.toBeNull();
	// The card surface is the panel's last element child; the title row is
	// the sibling BEFORE it — outside (above) the card, never inside.
	const surface = panel?.lastElementChild;
	expect(surface?.contains(title ?? null)).toBeFalsy();
	const grid = document.querySelector("[data-folder-expand-grid]");
	expect(grid).not.toBeNull();
	expect(grid?.textContent).toContain("Alpha");
	expect(grid?.textContent).toContain("Beta");
	expect(grid?.textContent).toContain("Deep");
	expect(document.querySelector("[data-folder-expand-backdrop]")).not.toBeNull();
});

test("backdrop click closes; Esc closes; unrelated keys do not", async () => {
	seedStore();
	await mountOverlay();
	await act(async () => {
		useFolderExpandStore.getState().open("fold");
		await tick();
	});
	await act(async () => {
		dispatchKeyDown("a");
		await tick();
	});
	expect(useFolderExpandStore.getState().folderId).toBe("fold");
	await act(async () => {
		dispatchKeyDown("Escape");
		await tick();
	});
	expect(useFolderExpandStore.getState().folderId).toBeNull();

	await act(async () => {
		useFolderExpandStore.getState().open("fold");
		await tick();
	});
	const backdrop = document.querySelector<HTMLElement>(
		"[data-folder-expand-backdrop]",
	);
	if (!backdrop) throw new Error("backdrop missing");
	await act(async () => {
		backdrop.dispatchEvent(
			new window.Event("click", { bubbles: true, cancelable: true }),
		);
		await tick();
	});
	expect(useFolderExpandStore.getState().folderId).toBeNull();
});

test("clicking a child folder tile replaces the panel with that folder", async () => {
	seedStore();
	await mountOverlay();
	await act(async () => {
		useFolderExpandStore.getState().open("fold");
		await tick();
	});
	const tile = document.querySelector('button[aria-label="Open folder Deep"]');
	if (!tile) throw new Error("child folder tile missing");
	await act(async () => {
		tile.dispatchEvent(
			new window.Event("click", { bubbles: true, cancelable: true }),
		);
		await tick();
	});
	expect(useFolderExpandStore.getState().folderId).toBe("sub");
	expect(
		document.querySelector("[data-folder-expand-title]")?.textContent,
	).toBe("Deep");
	expect(
		document.querySelector("[data-folder-expand-grid]")?.textContent,
	).toContain("Nested");
});

test("Open folder affordance closes the panel and navigates", async () => {
	seedStore();
	const navigated: string[] = [];
	await mountOverlay((id) => navigated.push(id));
	await act(async () => {
		useFolderExpandStore.getState().open("fold");
		await tick();
	});
	const button = [...document.querySelectorAll("button")].find((candidate) =>
		candidate.textContent?.includes("Open folder"),
	);
	if (!button) throw new Error("open-folder button missing");
	await act(async () => {
		button.dispatchEvent(
			new window.Event("click", { bubbles: true, cancelable: true }),
		);
		await tick();
	});
	expect(navigated).toEqual(["fold"]);
	expect(useFolderExpandStore.getState().folderId).toBeNull();
});

test("empty folder expands to an empty panel; a vanished folder closes it", async () => {
	seedStore();
	await mountOverlay();
	await act(async () => {
		useFolderExpandStore.getState().open("empty");
		await tick();
	});
	expect(document.body.textContent).toContain("This folder is empty.");
	// Simulate the folder being deleted under the open panel.
	await act(async () => {
		useSetupStore.setState({
			folders: useSetupStore
				.getState()
				.folders.filter((folder) => folder.id !== "empty"),
		});
		await tick();
	});
	expect(useFolderExpandStore.getState().folderId).toBeNull();
});
