/**
 * Market widget settings: the searchable asset combobox only renders inside
 * the market options expander, which opens while the widget is enabled — and
 * first-run defaults ship it off. SSR reads the store's initial snapshot, so
 * this file renders the pane on the client with the market enabled.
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
	// The lib GlassSwitch measures its track/thumb and observes them through
	// the global getComputedStyle/MutationObserver (linkedom ships neither).
	MutationObserver: class {
		observe() {}
		disconnect() {}
		takeRecords() {
			return [];
		}
	},
	getComputedStyle: () => ({
		getPropertyValue: () => "",
		width: "36px",
		height: "20px",
		insetInlineStart: "2px",
		direction: "ltr",
	}),
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0) as unknown as number,
	cancelAnimationFrame: (handle: number) => clearTimeout(handle),
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { WidgetSettings } = await import(
	"../src/components/newtab/settings/panes/widget-settings"
);

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='root'></div>";
	useSetupStore.setState({ settings: { ...DEFAULT_SETUP.settings } });
});

test("market settings use a searchable asset combobox and keep custom tickers", async () => {
	const store = useSetupStore.getState();
	store.updateSettings({
		widgets: {
			...store.settings.widgets,
			market: {
				...store.settings.widgets.market,
				enabled: true,
				tickers: ["^BVSP", "DIS", "AAPL"],
			},
		},
	});
	const mountPoint = document.getElementById("root");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	await act(async () => {
		root?.render(createElement(WidgetSettings));
	});
	const markup = document.body.innerHTML;
	expect(markup).toContain("Find an asset");
	expect(markup).toContain('aria-label="Search popular market assets"');
	expect(markup).toContain("Search company or ticker");
	expect(markup).toContain("Or enter a ticker, such as IBM");
	expect(markup).toContain("Size");
	expect(markup).toContain("OLED");
	expect(markup).toContain("^BVSP");
});
