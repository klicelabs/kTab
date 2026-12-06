/**
 * Widgets: hiding. The shelf's ⋯ menu is the only "Hide all widgets" entry
 * (one settings write via `disableAllWidgets`), per-widget context menus offer
 * only their own "Hide widget", and a shelf with every widget hidden renders
 * nothing at all — no empty state.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DEFAULT_SETUP } from "../src/lib/constants";
import { disableAllWidgets } from "../src/lib/widget-settings";
import { useSetupStore } from "../src/stores/setup-store";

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
	// The options control mounts a beui morph popover: it reads corner tokens
	// through getComputedStyle (empty values fall back); linkedom lacks it.
	getComputedStyle: () =>
		({ getPropertyValue: () => "" }) as CSSStyleDeclaration,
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

const { WidgetSection } = await import(
	"../src/components/newtab/widget-section"
);

let root: Root | null = null;

function enableAllWidgets() {
	const settings = useSetupStore.getState().settings;
	useSetupStore.getState().updateSettings({
		...DEFAULT_SETUP.settings,
		weather: { ...settings.weather, enabled: true },
		widgets: {
			...settings.widgets,
			music: { ...settings.widgets.music, enabled: true },
			market: { ...settings.widgets.market, enabled: true },
			github: { ...settings.widgets.github, enabled: true },
		},
	});
}

function disableEveryWidget() {
	const settings = useSetupStore.getState().settings;
	useSetupStore
		.getState()
		.updateSettings(disableAllWidgets(settings));
}

async function mount() {
	enableAllWidgets();
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(
			createElement(WidgetSection, {
				placement: "shelf",
				items: (["weather", "music", "market", "github"] as const).map(
					(id) => ({
						id,
						content: createElement("div", { "data-widget": id }, id),
					}),
				),
			}),
		);
	});
}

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

async function openMenuOn(slotId: string) {
	const slot = document.querySelector(`[data-widget-slot-id="${slotId}"]`);
	if (!slot) throw new Error(`widget slot ${slotId} missing`);
	await act(async () => {
		dispatch(slot, "contextmenu");
		await tick();
	});
}

function menuItems(): HTMLElement[] {
	return Array.from(
		document.querySelectorAll<HTMLElement>(
			'[role="menu"] button[data-context-menu-item="true"]',
		),
	);
}

test("disableAllWidgets turns every widget off in one patch", () => {
	const settings = useSetupStore.getState().settings;
	const patch = disableAllWidgets(settings);
	expect(patch.weather?.enabled).toBe(false);
	expect(patch.widgets?.music.enabled).toBe(false);
	expect(patch.widgets?.market.enabled).toBe(false);
	expect(patch.widgets?.github.enabled).toBe(false);
	// The patch only touches visibility — appearance, size and order survive.
	expect(patch.widgets?.music.size).toBe(settings.widgets.music.size);
	expect(patch.widgets?.order).toBe(settings.widgets.order);
});

test("widget context menus no longer offer Hide all widgets", async () => {
	for (const slotId of ["weather", "music", "market", "github"]) {
		await mount();
		await openMenuOn(slotId);
		const labels = menuItems().map(
			(button) => (button.textContent ?? "").trim(),
		);
		expect(labels).not.toContain("Hide all widgets");
		act(() => root?.unmount());
		root = null;
		document.body.innerHTML = "<div id='root'></div>";
	}
});

test("Hide widget keeps turning off only that widget", async () => {
	await mount();
	await openMenuOn("weather");
	const item = menuItems().find(
		(button) => (button.textContent ?? "").trim() === "Hide widget",
	);
	if (!item) throw new Error("Hide widget menu item missing");
	await act(async () => {
		dispatch(item, "click");
		await tick();
	});
	const settings = useSetupStore.getState().settings;
	expect(settings.weather.enabled).toBe(false);
	expect(settings.widgets.music.enabled).toBe(true);
	expect(document.querySelector("[data-widget-slot-id='music']")).not.toBeNull();
});

test("a shelf with every widget hidden renders nothing at all", async () => {
	await mount();
	await act(async () => {
		disableEveryWidget();
		await tick();
	});
	expect((document.body.textContent ?? "")).not.toContain("Widgets are hidden");
	expect(document.querySelector("[data-widget-slot-id]")).toBeNull();
	expect(
		document.querySelector(".speed-dial-widget-options"),
	).toBeNull();
});
