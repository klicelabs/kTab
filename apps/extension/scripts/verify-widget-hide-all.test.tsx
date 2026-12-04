/**
 * Widget context menu: "Hide all widgets" turns every widget off in one
 * settings write, the hidden shelf shows an intentional empty state whose
 * CTA opens Settings on the Widgets pane, and the individual "Hide widget"
 * entry keeps working.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DEFAULT_SETUP } from "../src/lib/constants";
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
const settingsCalls: unknown[] = [];

function allWidgetsEnabled() {
	const settings = useSetupStore.getState().settings;
	return (
		settings.weather.enabled &&
		settings.widgets.music.enabled &&
		settings.widgets.market.enabled &&
		settings.widgets.github.enabled
	);
}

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

async function mount(onOpenSettings?: (pane?: string) => void) {
	enableAllWidgets();
	settingsCalls.length = 0;
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(
			createElement(
				"div",
				{},
				createElement(WidgetSection, {
					items: (["weather", "music", "market", "github"] as const).map(
						(id) => ({
							id,
							content: createElement("div", { "data-widget": id }, id),
						}),
					),
					onOpenSettings,
				}),
			),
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

function itemByLabel(label: string): HTMLElement {
	const item = menuItems().find(
		(button) => (button.textContent ?? "").trim() === label,
	);
	if (!item) throw new Error(`menu item ${label} missing`);
	return item;
}

test("every widget menu offers Hide all widgets with a destructive tone", async () => {
	for (const slotId of ["weather", "music", "market", "github"]) {
		await mount();
		await openMenuOn(slotId);
		const item = itemByLabel("Hide all widgets");
		expect(item.className).toContain("text-destructive");
		act(() => root?.unmount());
		root = null;
		document.body.innerHTML = "<div id='root'></div>";
	}
});

test("Hide all widgets disables the four widgets in one settings write", async () => {
	await mount();
	await openMenuOn("weather");
	expect(allWidgetsEnabled()).toBe(true);
	await act(async () => {
		dispatch(itemByLabel("Hide all widgets"), "click");
		await tick();
	});
	const settings = useSetupStore.getState().settings;
	expect(settings.weather.enabled).toBe(false);
	expect(settings.widgets.music.enabled).toBe(false);
	expect(settings.widgets.market.enabled).toBe(false);
	expect(settings.widgets.github.enabled).toBe(false);
});

test("the hidden shelf renders an empty state whose CTA opens the Widgets pane", async () => {
	const calls: Array<string | undefined> = [];
	await mount((pane) => calls.push(pane));
	await openMenuOn("market");
	await act(async () => {
		dispatch(itemByLabel("Hide all widgets"), "click");
		await tick();
	});
	expect((document.body.textContent ?? "")).toContain("Widgets are hidden");
	const cta = Array.from(document.querySelectorAll("button")).find(
		(button) => (button.textContent ?? "").trim() === "Show widgets",
	);
	if (!cta) throw new Error("Show widgets CTA missing");
	await act(async () => {
		dispatch(cta, "click");
		await tick();
	});
	expect(calls).toEqual(["widgets"]);
});

test("a partially hidden shelf keeps rendering widgets, no empty state", async () => {
	await mount();
	await openMenuOn("weather");
	await act(async () => {
		dispatch(itemByLabel("Hide widget"), "click");
		await tick();
	});
	const settings = useSetupStore.getState().settings;
	expect(settings.weather.enabled).toBe(false);
	expect(settings.widgets.music.enabled).toBe(true);
	expect(document.querySelector("[data-widget-slot-id='music']")).not.toBeNull();
	expect((document.body.textContent ?? "")).not.toContain("Widgets are hidden");
});
