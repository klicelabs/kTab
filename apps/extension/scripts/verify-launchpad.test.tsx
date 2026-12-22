/**
 * Launchpad modes: settings normalization (defaults + junk fallback),
 * paging and sort projections (pure), and the surface itself — both
 * presentations render the same setup data, paged dots track pages,
 * search filters through the shared index, folder tiles obey the
 * enter-vs-expand preference, category tabs switch the window context,
 * and Esc/backdrop dismiss back to the dashboard.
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
// linkedom has no layout engine and no getComputedStyle; embla reads it
// while measuring slides, so stub zero geometry (snaps stay [0] here —
// paging itself is covered by the pure tests and the dots assertions).
window.getComputedStyle = () =>
	new Proxy(
		{},
		{
			get: (_target, prop) => (prop === "getPropertyValue" ? () => "" : "0px"),
		},
	) as never;

Object.assign(globalThis, {
	window,
	document: window.document,
	self: window,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	HTMLInputElement: window.HTMLInputElement,
	Element: window.Element,
	Node: window.Node,
	Event: window.Event,
	MutationObserver:
		window.MutationObserver ??
		class {
			observe() {}
			disconnect() {}
			takeRecords() {
				return [];
			}
		},
	ResizeObserver: class {
		observe() {}
		disconnect() {}
		unobserve() {}
	},
	// linkedom has no IntersectionObserver; embla registers one on init.
	IntersectionObserver: class {
		observe() {}
		disconnect() {}
		unobserve() {}
	},
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0) as unknown as number,
	cancelAnimationFrame: (handle: number) => clearTimeout(handle),
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { LauncherOverlay } = await import(
	"../src/components/newtab/launcher/launcher-overlay"
);
const { DEFAULT_SETTINGS } = await import("../src/lib/constants");
const {
	launchpadPageSize,
	normalizeLauncherMode,
	normalizeLaunchpadBrowsingStyle,
	normalizeLaunchpadIconGrid,
	normalizeLaunchpadPresentation,
	normalizeLaunchpadSort,
	paginateLaunchpadItems,
	sortLaunchpadRefs,
} = await import("../src/lib/launchpad");
const { normalizeState } = await import("../src/lib/storage");
const { useFolderExpandStore } = await import(
	"../src/stores/folder-expand-store"
);
const { useLaunchpadStore } = await import("../src/stores/launchpad-store");
const { useSelectionStore } = await import("../src/stores/selection-store");
const { useSetupStore } = await import("../src/stores/setup-store");

let root: Root | null = null;

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function seedStore(settings: Partial<typeof DEFAULT_SETTINGS> = {}) {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		folders: [
			{ id: "home", name: "Home", order: 0, parentId: null },
			{ id: "work", name: "Work", order: 1, parentId: null },
			{ id: "fold", name: "Reading", order: 0, parentId: "home" },
			{ id: "sub", name: "Deep", order: 1, parentId: "fold" },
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
				order: 1,
			},
			{
				id: "c3",
				folderId: "fold",
				title: "Gamma",
				url: "https://example.com/gamma",
				favicon: null,
				thumbId: null,
				order: 2,
			},
			{
				id: "c4",
				folderId: "work",
				title: "Delta",
				url: "https://example.com/delta",
				favicon: null,
				thumbId: null,
				order: 0,
			},
			{
				id: "c5",
				folderId: "sub",
				title: "Nested",
				url: "https://example.com/nested",
				favicon: null,
				thumbId: null,
				order: 0,
			},
		],
		activeFolderId: "home",
		settings: {
			...DEFAULT_SETTINGS,
			launcherMode: "launchpad",
			launchpadBrowsingStyle: "scroll",
			folderOpenBehavior: "expand",
			...settings,
		},
		itemOrder: {
			__root__: ["folder:home", "folder:work"],
			home: ["folder:fold"],
			work: ["card:c4"],
			fold: ["card:c1", "card:c2", "folder:sub", "card:c3"],
			sub: ["card:c5"],
		},
	});
	useLaunchpadStore.getState().close();
	useFolderExpandStore.getState().close();
	useSelectionStore.getState().clear();
}

afterEach(async () => {
	await act(async () => {
		root?.unmount();
		await tick();
	});
	root = null;
	document.body.innerHTML = "<div id='root'></div>";
	useLaunchpadStore.getState().close();
	useFolderExpandStore.getState().close();
	useSelectionStore.getState().clear();
});

async function mountOverlay(onNavigateFolder: (id: string) => void = () => {}) {
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(
			createElement(LauncherOverlay, {
				onNavigateFolder,
				onOpenSettings: () => {},
			}),
		);
	});
	await tick();
}

function dispatchKeyDown(key: string) {
	const event = new window.Event("keydown", {
		bubbles: true,
		cancelable: true,
	});
	Object.defineProperty(event, "key", { value: key });
	window.dispatchEvent(event);
}

async function typeIntoLaunchpadSearch(value: string) {
	const input = document.querySelector<HTMLInputElement>(
		"[data-launchpad-search]",
	);
	if (!input) throw new Error("launchpad search input missing");
	const setValue = Object.getOwnPropertyDescriptor(
		window.HTMLInputElement.prototype,
		"value",
	)?.set;
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
		input.focus();
		setValue?.call(input, value);
		// linkedom + React change tracking: a real keystroke fires both
		// the input event the handler listens for and change; dispatch
		// the pair so the controlled value commits.
		input.dispatchEvent(new window.Event("input", { bubbles: true }));
		input.dispatchEvent(new window.Event("change", { bubbles: true }));
		await new Promise((resolve) => setTimeout(resolve, 20));
	});
}

test("launchpad settings default to dashboard; stored values survive, junk falls back", () => {
	expect(DEFAULT_SETTINGS.launcherMode).toBe("dashboard");
	expect(DEFAULT_SETTINGS.launchpadPresentation).toBe("fullscreen");
	expect(DEFAULT_SETTINGS.launchpadBrowsingStyle).toBe("paged");
	expect(DEFAULT_SETTINGS.launchpadSort).toBe("manual");
	expect(DEFAULT_SETTINGS.launchpadIconGrid).toEqual({ rows: 5, cols: 7 });

	expect(normalizeLauncherMode("launchpad", "dashboard")).toBe("launchpad");
	expect(normalizeLauncherMode("bogus", "dashboard")).toBe("dashboard");
	expect(normalizeLaunchpadPresentation("window", "fullscreen")).toBe("window");
	expect(normalizeLaunchpadPresentation(undefined, "fullscreen")).toBe(
		"fullscreen",
	);
	expect(normalizeLaunchpadBrowsingStyle("scroll", "paged")).toBe("scroll");
	expect(normalizeLaunchpadBrowsingStyle("sideways", "paged")).toBe("paged");
	expect(normalizeLaunchpadSort("folders", "manual")).toBe("folders");
	expect(normalizeLaunchpadSort("recent", "manual")).toBe("manual");
	expect(
		normalizeLaunchpadIconGrid({ rows: 3, cols: 4 }, { rows: 5, cols: 7 }),
	).toEqual({
		rows: 3,
		cols: 4,
	});
	// Out-of-range clamps; malformed shapes fall back per dimension.
	expect(
		normalizeLaunchpadIconGrid({ rows: 99, cols: 0 }, { rows: 5, cols: 7 }),
	).toEqual({
		rows: 10,
		cols: 1,
	});
	expect(normalizeLaunchpadIconGrid("nope", { rows: 5, cols: 7 })).toEqual({
		rows: 5,
		cols: 7,
	});
	expect(
		normalizeLaunchpadIconGrid({ rows: "x" }, { rows: 5, cols: 7 }),
	).toEqual({
		rows: 5,
		cols: 7,
	});

	const base = {
		folders: [{ id: "home", name: "Home", order: 0, parentId: null }],
		cards: [],
		activeFolderId: "home",
	};
	const stored = normalizeState({
		...base,
		settings: {
			...DEFAULT_SETTINGS,
			launcherMode: "launchpad",
			launchpadPresentation: "window",
			launchpadBrowsingStyle: "scroll",
			launchpadSort: "name",
			launchpadIconGrid: { rows: 2, cols: 3 },
		},
	} as never);
	expect(stored.settings.launcherMode).toBe("launchpad");
	expect(stored.settings.launchpadPresentation).toBe("window");
	expect(stored.settings.launchpadBrowsingStyle).toBe("scroll");
	expect(stored.settings.launchpadSort).toBe("name");
	expect(stored.settings.launchpadIconGrid).toEqual({ rows: 2, cols: 3 });

	const junk = normalizeState({
		...base,
		settings: {
			...DEFAULT_SETTINGS,
			launcherMode: "sideways",
			launchpadPresentation: "huge",
			launchpadBrowsingStyle: "diagonal",
			launchpadSort: "recent",
			launchpadIconGrid: { rows: -4, cols: 500 },
		},
	} as never);
	expect(junk.settings.launcherMode).toBe("dashboard");
	expect(junk.settings.launchpadPresentation).toBe("fullscreen");
	expect(junk.settings.launchpadBrowsingStyle).toBe("paged");
	expect(junk.settings.launchpadSort).toBe("manual");
	expect(junk.settings.launchpadIconGrid).toEqual({ rows: 1, cols: 12 });
});

test("paging splits by rows × cols without padding the last page", () => {
	expect(launchpadPageSize({ rows: 5, cols: 7 })).toBe(35);
	expect(launchpadPageSize({ rows: 0, cols: 0 })).toBe(1);
	expect(paginateLaunchpadItems([1, 2, 3, 4, 5], { rows: 1, cols: 2 })).toEqual(
		[[1, 2], [3, 4], [5]],
	);
	expect(paginateLaunchpadItems([], { rows: 2, cols: 2 })).toEqual([]);
	expect(paginateLaunchpadItems([1, 2], { rows: 5, cols: 7 })).toEqual([
		[1, 2],
	]);
});

test("sort projection: manual keeps order, name interleaves A–Z, folders group first", () => {
	const refs = [
		{ kind: "card" as const, id: "c2" },
		{ kind: "folder" as const, id: "sub" },
		{ kind: "card" as const, id: "c1" },
		{ kind: "folder" as const, id: "fold" },
	];
	const names: Record<string, string> = {
		c1: "Alpha",
		c2: "Beta",
		sub: "Deep",
		fold: "Reading",
	};
	const nameOf = (ref: (typeof refs)[number]) => names[ref.id] ?? "";
	expect(sortLaunchpadRefs(refs, "manual", nameOf)).toEqual(refs);
	expect(sortLaunchpadRefs(refs, "name", nameOf).map((ref) => ref.id)).toEqual([
		"c1",
		"c2",
		"sub",
		"fold",
	]);
	expect(
		sortLaunchpadRefs(refs, "folders", nameOf).map((ref) => ref.id),
	).toEqual(["sub", "fold", "c2", "c1"]);
});

test("full-screen scroll: same setup items render, no dots, Esc dismisses", async () => {
	seedStore();
	await mountOverlay();
	await act(async () => {
		useLaunchpadStore.getState().openLaunchpad("fold");
		await tick();
	});
	expect(useLaunchpadStore.getState().open).toBe(true);
	const grid = document.querySelector("[data-launchpad-grid]");
	expect(grid).not.toBeNull();
	expect(grid?.textContent).toContain("Alpha");
	expect(grid?.textContent).toContain("Beta");
	expect(grid?.textContent).toContain("Gamma");
	expect(grid?.textContent).toContain("Deep");
	// Scroll style has no pages to indicate.
	expect(document.querySelector("[data-launchpad-dots]")).toBeNull();
	// The search pill is present with its options affordance.
	expect(document.querySelector("[data-launchpad-options]")).not.toBeNull();

	await act(async () => {
		dispatchKeyDown("a");
		await tick();
	});
	expect(useLaunchpadStore.getState().open).toBe(true);
	await act(async () => {
		dispatchKeyDown("Escape");
		await tick();
	});
	expect(useLaunchpadStore.getState().open).toBe(false);
});

test("folder tile under expand behavior opens the expanded panel over the Launchpad", async () => {
	seedStore();
	await mountOverlay();
	await act(async () => {
		useLaunchpadStore.getState().openLaunchpad("fold");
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
	// The Launchpad itself stays open underneath the expanded panel.
	expect(useLaunchpadStore.getState().open).toBe(true);
});

test("folder tile under navigate behavior closes the Launchpad and navigates", async () => {
	seedStore({ folderOpenBehavior: "navigate" });
	const navigated: string[] = [];
	await mountOverlay((id) => navigated.push(id));
	await act(async () => {
		useLaunchpadStore.getState().openLaunchpad("fold");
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
	expect(navigated).toEqual(["sub"]);
	expect(useLaunchpadStore.getState().open).toBe(false);
});

test("search filters tiles through the shared index across folders", async () => {
	seedStore();
	await mountOverlay();
	await act(async () => {
		useLaunchpadStore.getState().openLaunchpad("fold");
		await tick();
	});
	await typeIntoLaunchpadSearch("delta");
	const grid = document.querySelector("[data-launchpad-grid]");
	expect(grid?.textContent).toContain("Delta");
	expect(grid?.textContent).not.toContain("Alpha");
	await typeIntoLaunchpadSearch("zzzz-no-match");
	expect(
		document.querySelector("[data-launchpad-empty]")?.textContent,
	).toContain("zzzz-no-match");
});

test("window presentation: category tabs switch context; backdrop dismisses", async () => {
	seedStore({ launchpadPresentation: "window" });
	await mountOverlay();
	await act(async () => {
		useLaunchpadStore.getState().openLaunchpad("fold");
		await tick();
	});
	const win = document.querySelector("[data-launchpad-window]");
	expect(win).not.toBeNull();
	// The search pill renders as the panel's header, outside/above it.
	expect(win?.querySelector("[data-launchpad-search]")).not.toBeNull();
	const categories = [
		...document.querySelectorAll("[data-launchpad-category]"),
	].map((element) => element.getAttribute("data-launchpad-category"));
	expect(categories).toEqual(["home", "work"]);

	const workTab = document.querySelector('[data-launchpad-category="work"]');
	if (!(workTab instanceof HTMLElement)) throw new Error("work tab missing");
	await act(async () => {
		workTab.dispatchEvent(
			new window.Event("click", { bubbles: true, cancelable: true }),
		);
		await tick();
	});
	expect(useLaunchpadStore.getState().contextFolderId).toBe("work");
	const grid = document.querySelector("[data-launchpad-grid]");
	expect(grid?.textContent).toContain("Delta");

	const backdrop = document.querySelector<HTMLElement>(
		"[data-launchpad-backdrop]",
	);
	if (!backdrop) throw new Error("backdrop missing");
	await act(async () => {
		backdrop.dispatchEvent(
			new window.Event("click", { bubbles: true, cancelable: true }),
		);
		await tick();
	});
	expect(useLaunchpadStore.getState().open).toBe(false);
});

test("paged style: one slide per icon-grid page with matching dots, same items as scroll", async () => {
	seedStore({
		launchpadBrowsingStyle: "paged",
		launchpadIconGrid: { rows: 1, cols: 2 },
	});
	await mountOverlay();
	await act(async () => {
		useLaunchpadStore.getState().openLaunchpad("fold");
		await tick();
	});
	// fold holds c1, c2, sub, c3 — four refs at 1×2 make two pages.
	expect(document.querySelectorAll("[data-launchpad-page]").length).toBe(2);
	const dots = document.querySelectorAll("[data-launchpad-dot]");
	expect(dots.length).toBe(2);
	const allText = [...document.querySelectorAll("[data-launchpad-page]")]
		.map((page) => page.textContent ?? "")
		.join(" ");
	expect(allText).toContain("Alpha");
	expect(allText).toContain("Beta");
	expect(allText).toContain("Gamma");
	expect(allText).toContain("Deep");

	// The active dot follows a dot click.
	const second = document.querySelector<HTMLElement>(
		'[data-launchpad-dot="1"]',
	);
	if (!second) throw new Error("page dot missing");
	await act(async () => {
		second.dispatchEvent(
			new window.Event("click", { bubbles: true, cancelable: true }),
		);
		await tick();
	});
	expect(second.getAttribute("aria-selected")).toBe("true");
});
