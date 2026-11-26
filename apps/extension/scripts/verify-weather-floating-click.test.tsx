import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { WeatherWidgetView } from "../src/components/newtab/weather/weather-widget";
import type { WeatherReading, WeatherSettings } from "../src/types";

const { window } = parseHTML(
	"<!doctype html><html><body><div id=app></div></body></html>",
);
const { document } = window;

Object.assign(globalThis, {
	window,
	document,
	self: window,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	Event: window.Event,
	MouseEvent: class extends window.Event {
		detail: number;
		constructor(type: string, init: { detail?: number } = {}) {
			super(type, init);
			this.detail = init.detail ?? 0;
		}
	},
	ResizeObserver: class {
		observe() {}
		unobserve() {}
		disconnect() {}
	},
	getComputedStyle: () => ({ getPropertyValue: () => "" }),
	// Reduced motion keeps AnimatePresence out of the timing path.
	matchMedia: () => ({
		matches: true,
		addEventListener() {},
		removeEventListener() {},
	}),
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0),
	cancelAnimationFrame: (id: number) => clearTimeout(id),
	IS_REACT_ACT_ENVIRONMENT: true,
});
Object.assign(window, {
	matchMedia: globalThis.matchMedia,
	innerWidth: 1280,
	innerHeight: 900,
});
window.HTMLElement.prototype.getBoundingClientRect = () =>
	({
		left: 0,
		top: 0,
		right: 172,
		bottom: 172,
		width: 172,
		height: 172,
		x: 0,
		y: 0,
		toJSON: () => ({}),
	}) as DOMRect;

const weather: WeatherSettings = {
	enabled: true,
	display: "expanded",
	appearance: "flat",
	place: "São Paulo",
	latitude: -23.55,
	longitude: -46.63,
	dynamicAtmosphere: false,
};

const reading: WeatherReading = {
	temperatureC: 24,
	weatherCode: 0,
	isDay: true,
	highC: 28,
	lowC: 17,
	daily: ["2026-11-26", "2026-11-27", "2026-11-28"].map((date) => ({
		date,
		weatherCode: 0,
		highC: 28,
		lowC: 17,
	})),
	hourly: [],
};

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id=app></div>";
});

async function mountWidget() {
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");
	root = createRoot(mount);
	await act(async () => {
		root?.render(
			createElement(WeatherWidgetView, {
				weather,
				reading,
				status: "ready" as const,
				error: null,
			}),
		);
	});
}

async function openFloating() {
	const surface = document.querySelector<HTMLElement>(
		'[data-widget="weather"][role="button"]',
	);
	if (!surface) throw new Error("weather surface missing");
	await act(async () => {
		surface.click();
		await new Promise((resolve) => setTimeout(resolve, 30));
	});
	const dialog = document.querySelector<HTMLElement>(
		'[role="dialog"][aria-label="7-day forecast"]',
	);
	if (!dialog) throw new Error("floating weather card did not open");
	return dialog;
}

function press(element: Element) {
	const event = new window.Event("pointerdown", {
		bubbles: true,
		cancelable: true,
	});
	Object.defineProperties(event, {
		button: { value: 0 },
		isPrimary: { value: true },
		pointerId: { value: 1 },
		pointerType: { value: "mouse" },
	});
	element.dispatchEvent(event);
}

async function clickBody(element: HTMLElement) {
	await act(async () => {
		press(element);
		element.click();
	});
}

function floatingIsOpen() {
	// Motion's exit animation never completes under linkedom; the base widget's
	// aria-expanded is the reliable signal that the floating state was closed.
	return (
		document
			.querySelector('[data-widget="weather"][role="button"]')
			?.getAttribute("aria-expanded") === "true"
	);
}

test("clicking the floating weather card body minimizes it", async () => {
	await mountWidget();
	const panel = await openFloating();
	await clickBody(panel);
	expect(floatingIsOpen()).toBe(false);
});

test("a click that dismisses a context menu leaves the card open; the next click closes it", async () => {
	await mountWidget();
	const panel = await openFloating();

	const portal = document.createElement("div");
	portal.setAttribute("data-context-menu-portal", "");
	document.body.append(portal);
	await clickBody(panel);
	expect(floatingIsOpen()).toBe(true);

	portal.remove();
	await clickBody(panel);
	expect(floatingIsOpen()).toBe(false);
});

test("clicking a day tab keeps the floating card open", async () => {
	await mountWidget();
	const panel = await openFloating();
	const dayTab = panel.querySelector<HTMLElement>("button[aria-pressed]");
	if (!dayTab) throw new Error("day tab missing");
	await clickBody(dayTab);
	expect(floatingIsOpen()).toBe(true);
});
