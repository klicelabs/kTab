/**
 * Widget placement: widgets live on the shelf by default, can be dragged to
 * the clock row (the hero instance renders only clock widgets), an empty zone
 * shows its drop strip only while a drag is live, and the placement
 * normalizes back to the shelf on corrupt input.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DEFAULT_SETUP } from "../src/lib/constants";
import { normalizeState } from "../src/lib/storage";
import { useSetupStore } from "../src/stores/setup-store";
import { useWidgetDragStore } from "../src/stores/widget-drag-store";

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

const items = (["weather", "music", "market", "github"] as const).map((id) => ({
	id,
	content: createElement("div", { "data-widget": id }, id),
}));

async function mount(placement: "shelf" | "clock") {
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(
			createElement(WidgetSection, {
				placement,
				items,
				onPlacementChange: (id, target) => {
					const widgets = useSetupStore.getState().settings.widgets;
					useSetupStore.getState().updateSettings({
						widgets: {
							...widgets,
							placement: { ...widgets.placement, [id]: target },
						},
					});
				},
			}),
		);
	});
}

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='root'></div>";
	useWidgetDragStore.getState().setActive(false);
	useSetupStore.setState({ settings: { ...DEFAULT_SETUP.settings } });
});

test("placement ships on the shelf and normalizes corrupt input back to it", () => {
	expect(DEFAULT_SETUP.settings.widgets.placement).toEqual({
		weather: "shelf",
		music: "shelf",
		market: "shelf",
		github: "shelf",
	});
	const moved = structuredClone(DEFAULT_SETUP);
	moved.settings.widgets.placement.music = "clock";
	expect(normalizeState(moved).settings.widgets.placement.music).toBe("clock");
	const corrupt = structuredClone(DEFAULT_SETUP);
	(
		corrupt.settings.widgets as unknown as Record<string, unknown>
	).placement = { music: "floating" };
	expect(normalizeState(corrupt).settings.widgets.placement.music).toBe(
		"shelf",
	);
});

test("each zone renders only its own widgets", async () => {
	const widgets = useSetupStore.getState().settings.widgets;
	useSetupStore.getState().updateSettings({
		widgets: { ...widgets, placement: { ...widgets.placement, music: "clock" } },
	});
	await mount("clock");
	expect(
		document.querySelector("[data-widget-slot-id='music']"),
	).not.toBeNull();
	expect(document.querySelector("[data-widget-slot-id='weather']")).toBeNull();
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='root'></div>";
	await mount("shelf");
	expect(
		document.querySelector("[data-widget-slot-id='weather']"),
	).not.toBeNull();
	expect(document.querySelector("[data-widget-slot-id='music']")).toBeNull();
});

test("an empty zone shows its drop strip only while a drag is live", async () => {
	// Defaults put every widget on the shelf, so the clock zone is empty.
	await mount("clock");
	expect(
		document.querySelector("[data-widget-clock-drop]"),
	).toBeNull();
	await act(async () => {
		useWidgetDragStore.getState().setActive(true);
	});
	expect(
		document.querySelector("[data-widget-clock-drop]"),
	).not.toBeNull();
	expect(document.body.textContent ?? "").toContain(
		"Drop a widget beside the clock",
	);
	await act(async () => {
		useWidgetDragStore.getState().setActive(false);
	});
	expect(
		document.querySelector("[data-widget-clock-drop]"),
	).toBeNull();
});
