import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, createElement } from "react";
import { useSetupStore } from "../src/stores/setup-store";

/**
 * The shelf's ⋯ options menu: a beui morph popover anchored to the last
 * widget, whose "Hide all widgets" item turns every widget off — including
 * the separately stored weather widget — in one settings write.
 */
test("widget options menu hides every widget in one action", async () => {
	const { document, window } = parseHTML(
		"<!doctype html><html><body><div id='root'></div></body></html>",
	);
	const globals: Record<string, unknown> = {
		window,
		document,
		navigator: window.navigator,
		Element: window.Element,
		HTMLElement: window.HTMLElement,
		Node: window.Node,
		Event: window.Event,
		// linkedom has no getComputedStyle; the morph popover reads corner
		// tokens through it and falls back when the value is empty.
		getComputedStyle: () =>
			({ getPropertyValue: () => "" }) as CSSStyleDeclaration,
		// The morph panel measures its trigger; linkedom has no ResizeObserver.
		ResizeObserver: class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
		requestAnimationFrame: (callback: FrameRequestCallback) =>
			setTimeout(() => callback(Date.now()), 0) as unknown as number,
		cancelAnimationFrame: (id: number) => clearTimeout(id),
		IS_REACT_ACT_ENVIRONMENT: true,
	};
	for (const [name, value] of Object.entries(globals)) {
		Object.defineProperty(globalThis, name, {
			configurable: true,
			enumerable: true,
			writable: true,
			value,
		});
	}
	Object.assign(window, {
		matchMedia: () => ({
			matches: false,
			addEventListener: () => undefined,
			removeEventListener: () => undefined,
		}),
	});

	const { WidgetSection } = await import(
		"../src/components/newtab/widget-section"
	);
	const settings = () => useSetupStore.getState().settings;
	const initial = settings();
	useSetupStore.getState().updateSettings({
		weather: { ...initial.weather, enabled: true },
		widgets: {
			...initial.widgets,
			music: { ...initial.widgets.music, enabled: true },
			market: { ...initial.widgets.market, enabled: true },
			github: { ...initial.widgets.github, enabled: true },
		},
	});

	const rootElement = document.querySelector("#root");
	if (!rootElement) throw new Error("Expected a React root element.");
	const { createRoot } = await import("react-dom/client");
	const root = createRoot(rootElement);
	try {
		await act(async () => {
			root.render(
				createElement(WidgetSection, {
					placement: "shelf",
					items: [
						{
							id: "weather",
							content: createElement("div", { "data-widget": "weather" }),
						},
						{
							id: "music",
							content: createElement("div", { "data-widget": "music" }),
						},
						{
							id: "market",
							content: createElement("div", { "data-widget": "market" }),
						},
						{
							id: "github",
							content: createElement("div", { "data-widget": "github" }),
						},
					],
				}),
			);
		});

		// The control rides the last widget's slot, not the section edge.
		const lastSlot = document.querySelector('[data-widget-slot-id="github"]');
		const manageButton = lastSlot?.querySelector<HTMLElement>(
			'button[aria-label="Widget options"]',
		);
		expect(manageButton).not.toBeNull();
		expect(manageButton?.getAttribute("aria-expanded")).toBe("false");

		await act(async () => {
			manageButton?.dispatchEvent(new window.Event("click", { bubbles: true }));
		});

		expect(manageButton?.getAttribute("aria-expanded")).toBe("true");
		const menuText = document.body.textContent ?? "";
		expect(menuText.includes("Widget settings")).toBe(true);
		expect(menuText.includes("Hide all widgets")).toBe(true);

		const hideAll = Array.from(
			document.body.querySelectorAll<HTMLElement>("button"),
		).find((button) => button.textContent?.trim() === "Hide all widgets");
		expect(hideAll).not.toBeNull();

		await act(async () => {
			hideAll?.dispatchEvent(new window.Event("click", { bubbles: true }));
		});

		const hidden = settings();
		expect(hidden.weather.enabled).toBe(false);
		expect(hidden.widgets.music.enabled).toBe(false);
		expect(hidden.widgets.market.enabled).toBe(false);
		expect(hidden.widgets.github.enabled).toBe(false);
	} finally {
		await act(async () => root.unmount());
	}
});
