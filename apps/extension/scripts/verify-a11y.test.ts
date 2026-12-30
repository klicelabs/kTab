/**
 * Accessibility, non-layout layer: renders the context menus and dialogs
 * with the same linkedom harness as the sibling suites, then runs axe-core
 * (WCAG 2.0/2.1/2.2 A+AA) over the serialized markup.
 *
 * Why jsdom for the axe run: axe's DOM traversal errors out under linkedom
 * (every rule comes back "incomplete"), so the rendered HTML is reparsed
 * into jsdom — verified to evaluate rules for real. jsdom is pinned to 26:
 * newer jsdom breaks under Bun's undici.
 *
 * Rules disabled HERE (and only here): `color-contrast` and `target-size`.
 * Both need layout, which jsdom does not have; the Playwright suite
 * (`scripts/e2e/a11y.e2e.ts`) runs the full rule set in a real browser and
 * is the gate for those. Everything else — accessible names, roles, allowed
 * ARIA attributes, label association — is gated in this file.
 *
 * No JSX in this file on purpose: the card names it `.test.ts`, and the bun
 * loader only parses JSX in `.tsx`.
 *
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Folder } from "../src/types";

const { mock } = await import("bun:test");
mock.module("../src/services/wallpaper", () => ({
	refreshWallpaper: async () => undefined,
}));

const { window: linkedomWindow } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
);
linkedomWindow.matchMedia = () =>
	({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}) as never;
// linkedom has no getComputedStyle; without a shim the jsdom one installed
// for the axe run leaks into mounts and rejects linkedom elements (BaseUI's
// focus manager calls it while opening dialogs).
const linkedomGetComputedStyle = () =>
	({
		display: "block",
		visibility: "visible",
		opacity: "1",
		pointerEvents: "auto",
	}) as CSSStyleDeclaration;

// One jsdom window for every axe run, and axe imported only after its
// globals are installed: axe-core captures the window/Element constructors
// at import time and rejects contexts from any other window instance.
const { JSDOM } = await import("jsdom");
const axeDom = new JSDOM(
	"<!doctype html><html lang='en'><head><title>a11y</title></head><body></body></html>",
	{ url: "https://localhost/" },
);

function installGlobals(win: Window) {
	for (const [key, value] of [
		["window", win],
		["document", win.document],
		["navigator", win.navigator],
		["HTMLElement", win.HTMLElement],
		["Element", win.Element],
		["Node", win.Node],
		["SVGElement", (win as unknown as { SVGElement?: unknown }).SVGElement],
		[
			"getComputedStyle",
			(win as unknown) === (linkedomWindow as unknown)
				? linkedomGetComputedStyle
				: win.getComputedStyle?.bind(win),
		],
		["MutationObserver", win.MutationObserver],
	] as const) {
		if (value === undefined) continue;
		try {
			Object.defineProperty(globalThis, key, {
				configurable: true,
				value,
			});
		} catch {
			// Bun defines some globals read-only; the ones axe needs are
			// the configurable ones above.
		}
	}
}

installGlobals(axeDom.window as unknown as Window);
const axe = await import("axe-core");

const { PageContextMenu } = await import(
	"../src/components/newtab/page-context-menu"
);
const { HistoryDialog } = await import(
	"../src/components/newtab/history-dialog"
);
const { QuickLinkEditorDialog } = await import(
	"../src/components/newtab/quick-link-editor-dialog"
);
const { FolderContextMenu } = await import(
	"../src/components/newtab/toolbar/folder-context-menu"
);
const { ContextMenuTrigger } = await import(
	"@ktab/ui/components/motion/context-menu"
);
const { useSetupStore } = await import("../src/stores/setup-store");
const { useHistoryStore } = await import("../src/stores/history-store");
const { DEFAULT_SETUP } = await import("../src/lib/constants");

installGlobals(linkedomWindow as unknown as Window);
Object.assign(globalThis, {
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

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	installGlobals(linkedomWindow as unknown as Window);
	linkedomWindow.document.body.innerHTML = "<div id='app'></div>";
	useHistoryStore.setState({ past: [], future: [] });
});

async function mount(node: ReactNode) {
	// Rendering always happens against linkedom; the jsdom globals from the
	// previous axe run must never leak into a mount (BaseUI calls
	// window.getComputedStyle on linkedom nodes and throws on mismatch).
	installGlobals(linkedomWindow as unknown as Window);
	const mountPoint = linkedomWindow.document.getElementById("app");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(node);
	});
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

async function dispatchContextMenu(element: Element) {
	await act(async () => {
		element.dispatchEvent(
			new linkedomWindow.Event("contextmenu", {
				bubbles: true,
				cancelable: true,
			}),
		);
		await tick();
	});
}

/**
 * Run axe over the linkedom-rendered markup (reparsed into jsdom) and fail
 * on any violation. Also asserts the rules actually evaluated, so an empty
 * or unparsable render can never pass vacuously.
 */
async function expectAccessible(label: string, marker: string) {
	const html = linkedomWindow.document.body.innerHTML;
	expect(html).toContain(marker);
	axeDom.window.document.body.innerHTML = html;
	let results: Awaited<ReturnType<typeof axe.run>> | undefined;
	try {
		installGlobals(axeDom.window as unknown as Window);
		// A previous run can still be winding down when the next test starts
		// (axe keeps a module-level running flag); wait it out, bounded.
		for (let attempt = 0; attempt < 20 && !results; attempt++) {
			try {
				results = await axe.run(axeDom.window.document.body, {
					runOnly: {
						type: "tag",
						values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
					},
					rules: {
						// Layout-dependent; gated in the Playwright layer instead.
						"color-contrast": { enabled: false },
						"target-size": { enabled: false },
					},
				});
			} catch (error) {
				if (!String(error).includes("already running")) throw error;
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
		}
	} finally {
		installGlobals(linkedomWindow as unknown as Window);
	}
	if (!results) throw new Error(`${label}: axe never started`);
	// The scan must have evaluated something; an empty render (or a DOM axe
	// cannot traverse) would otherwise pass vacuously.
	expect(results.passes.length).toBeGreaterThan(0);
	const formatted = results.violations
		.map(
			(violation) =>
				`${violation.id}: ${violation.nodes
					.map((node) => node.html.slice(0, 160))
					.join(" | ")}`,
		)
		.join("\n");
	expect(results.violations, `${label}:\n${formatted}`).toEqual([]);
}

function seedSetup() {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		cards: structuredClone(DEFAULT_SETUP.cards),
		folders: structuredClone(DEFAULT_SETUP.folders),
		settings: structuredClone(DEFAULT_SETUP.settings),
	});
}

function pageMenuNode() {
	return createElement(
		PageContextMenu,
		{
			onOpenShortcutSettings: () => undefined,
			onAddQuickLink: () => undefined,
			onAddFolder: () => undefined,
			onSelectAll: () => undefined,
			onOpenHistory: () => undefined,
			onOpenGeneralSettings: () => undefined,
			onEnterRestMode: () => undefined,
		},
		createElement("div", { id: "page-surface" }),
	);
}

test("page context menu trigger surface has no axe violations", async () => {
	seedSetup();
	await mount(pageMenuNode());
	await expectAccessible("page context menu (closed)", "page-surface");
});

test("open page context menu has no axe violations", async () => {
	seedSetup();
	await mount(pageMenuNode());
	const surface = linkedomWindow.document.getElementById("page-surface");
	if (!surface) throw new Error("page surface missing");
	await dispatchContextMenu(surface);
	if (!linkedomWindow.document.querySelector('[role="menu"]'))
		throw new Error("page menu did not open");
	await expectAccessible("page context menu (open)", "role=\u0022menu\u0022");
});

test("recent actions dialog has no axe violations", async () => {
	await mount(
		createElement(HistoryDialog, {
			open: true,
			onOpenChange: () => undefined,
		}),
	);
	await tick();
	await expectAccessible("recent actions dialog", "Recent actions");
});

test("quick link editor dialog has no axe violations", async () => {
	await mount(
		createElement(QuickLinkEditorDialog, {
			open: true,
			link: null,
			isLiquid: false,
			onOpenChange: () => undefined,
			onSave: () => undefined,
		}),
	);
	await tick();
	await expectAccessible("quick link editor dialog", "Quick Link");
});

test("folder context menu has no axe violations", async () => {
	const folder: Folder = {
		id: "folder-1",
		name: "Folder 1",
		order: 0,
		parentId: null,
	};
	await mount(
		createElement(
			FolderContextMenu,
			{
				folder,
				isLiquid: false,
				resolvedDark: true,
				onSelectFolder: () => undefined,
				onNewRootFolder: () => undefined,
				onNewSubfolder: () => undefined,
				onDeleteFolder: () => undefined,
			},
			createElement(
				ContextMenuTrigger,
				null,
				createElement(
					"button",
					{ type: "button", id: "folder-trigger" },
					"Folder 1",
				),
			),
		),
	);
	const trigger = linkedomWindow.document.getElementById("folder-trigger");
	if (!trigger) throw new Error("folder trigger missing");
	await dispatchContextMenu(trigger);
	if (!linkedomWindow.document.querySelector('[role="menu"]'))
		throw new Error("folder menu did not open");
	await expectAccessible("folder context menu (open)", "New subfolder");
});
