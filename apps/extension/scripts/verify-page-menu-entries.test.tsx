/**
 * Page context menu entries: "Edit background" is gone (background settings
 * live in Settings → Appearance), while the remaining entries stay intact.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const { mock } = await import("bun:test");
mock.module("../src/services/wallpaper", () => ({
	refreshWallpaper: async () => undefined,
}));

const { PageContextMenu } = await import(
	"../src/components/newtab/page-context-menu"
);
const { useSetupStore } = await import("../src/stores/setup-store");
const { DEFAULT_SETUP } = await import("../src/lib/constants");

const { window } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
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
const calls: string[] = [];

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	calls.length = 0;
	document.body.innerHTML = "<div id='app'></div>";
});

function Harness() {
	return (
		<PageContextMenu
			onOpenShortcutSettings={() => calls.push("shortcuts")}
			onAddQuickLink={() => calls.push("add-link")}
			onOpenGeneralSettings={() => calls.push("general")}
		>
			<div id="page-surface" />
		</PageContextMenu>
	);
}

async function mount() {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		settings: { ...DEFAULT_SETUP.settings },
	});
	const mountPoint = document.getElementById("app");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(<Harness />);
	});
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function dispatch(element: Element, type: string) {
	element.dispatchEvent(
		new window.Event(type, { bubbles: true, cancelable: true }),
	);
}

function menuLabels(): string[] {
	return Array.from(
		document.querySelectorAll(
			'[role="menu"] button[data-context-menu-item="true"]',
		),
	).map((item) => (item.textContent ?? "").trim());
}

async function openMenu() {
	const trigger = document.getElementById("page-surface");
	if (!trigger) throw new Error("page surface missing");
	await act(async () => {
		dispatch(trigger, "contextmenu");
		await tick();
	});
}

test("the page menu no longer offers Edit background", async () => {
	await mount();
	await openMenu();
	expect(menuLabels()).not.toContain("Edit background");
});

test("the remaining page menu entries still fire", async () => {
	await mount();
	await openMenu();
	// The factory default source is Random, so its wallpaper entries ship in
	// the same menu.
	expect(menuLabels()).toEqual([
		"Add link",
		"Settings",
		"Download wallpaper",
		"Lock wallpaper",
		"Next wallpaper",
	]);
	const item = Array.from(
		document.querySelectorAll<HTMLElement>(
			'[role="menu"] button[data-context-menu-item="true"]',
		),
	).find((button) => (button.textContent ?? "").trim() === "Settings");
	if (!item) throw new Error("settings item missing");
	await act(async () => {
		dispatch(item, "click");
		await tick();
	});
	expect(calls).toEqual(["general"]);
});
