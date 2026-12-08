import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import {
	mountTabSwitcher,
	type SwitcherPayload,
} from "../src/lib/tab-switcher";

const { window } = parseHTML(
	"<!doctype html><html><body><div id=app></div></body></html>",
);

Object.assign(globalThis, {
	window,
	document: window.document,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	NodeList: window.NodeList,
	Event: window.Event,
});

Object.defineProperty(window, "matchMedia", {
	configurable: true,
	value: () => ({
		matches: false,
		addEventListener: () => {},
		removeEventListener: () => {},
	}),
});

// The overlay closes its shadow root on purpose; a test needs to look inside.
Object.defineProperty(window.Element.prototype, "attachShadow", {
	configurable: true,
	value(this: Element) {
		const root = window.document.createElement("div") as unknown as ShadowRoot;
		Object.defineProperty(this, "shadowRoot", { value: root });
		return root;
	},
});

function payloadFor(tabCount: number): SwitcherPayload {
	return {
		windowId: 7,
		activeTabId: 1,
		tabs: Array.from({ length: tabCount }, (_, index) => ({
			id: index + 1,
			windowId: 7,
			title: `Tab ${index + 1}`,
			url: `https://example${index + 1}.com/`,
			active: index === 0,
			preview: "",
			favIconUrl: "",
		})),
	} as unknown as SwitcherPayload;
}

function mount(tabCount: number) {
	const activated: number[] = [];
	const created: number[] = [];
	const unmount = mountTabSwitcher(
		payloadFor(tabCount),
		(tabId) => activated.push(tabId),
		() => {},
		() => {},
		false,
		(windowId) => created.push(windowId),
	);
	const host = window.document.getElementById("ktab-tab-switcher") as
		| (Element & { shadowRoot: ShadowRoot })
		| null;
	const cards = [...(host?.shadowRoot?.querySelectorAll(".card") ?? [])];
	return { cards, activated, created, unmount };
}

function keydown(key: string) {
	const event = new window.Event("keydown", {
		bubbles: true,
		cancelable: true,
	});
	Object.defineProperty(event, "key", { value: key });
	window.document.dispatchEvent(event);
}

function selectedIndex(cards: Element[]): number {
	return cards.findIndex(
		(card) => card.getAttribute("aria-selected") === "true",
	);
}

test("with many tabs every card exists and the opening selection is the first", () => {
	const { cards, unmount } = mount(40);
	expect(cards.length).toBe(41);
	expect(selectedIndex(cards)).toBe(0);
	unmount();
});

test("arrow keys cycle through all cards and wrap back to the first", () => {
	const { cards, activated, unmount } = mount(40);
	keydown("ArrowRight");
	expect(selectedIndex(cards)).toBe(1);
	// 40 more presses: 1 -> ... -> last (new-tab) -> wraps to first.
	for (let i = 0; i < 40; i++) keydown("ArrowRight");
	expect(selectedIndex(cards)).toBe(0);
	keydown("ArrowLeft");
	expect(selectedIndex(cards)).toBe(40);
	keydown("ArrowRight");
	keydown("ArrowRight");
	keydown("Enter");
	expect(activated).toEqual([2]);
	unmount();
});

test("an empty payload still offers the new-tab card and Enter creates a tab", () => {
	const { cards, created, unmount } = mount(0);
	expect(cards.length).toBe(1);
	keydown("Enter");
	expect(created).toEqual([7]);
	unmount();
});

test("a window resize while open keeps the selection and does not crash", () => {
	const { cards, unmount } = mount(12);
	keydown("ArrowRight");
	keydown("ArrowRight");
	window.dispatchEvent(new window.Event("resize"));
	expect(selectedIndex(cards)).toBe(2);
	unmount();
});

test("cleanup hands focus back to the element focused before opening", () => {
	// linkedom does not track document.activeElement, so stand in for the
	// browser's focus bookkeeping: report the button as active before mount
	// and count focus() calls on it during cleanup.
	const button = window.document.createElement("button");
	button.textContent = "before";
	window.document.getElementById("app")?.append(button);
	let active: Element | null = button;
	const originalFocus = button.focus.bind(button);
	let focusCalls = 0;
	button.focus = () => {
		focusCalls += 1;
		active = button;
		originalFocus();
	};
	Object.defineProperty(window.document, "activeElement", {
		configurable: true,
		get: () => active,
	});
	const { unmount } = mount(3);
	const callsDuringMount = focusCalls;
	unmount();
	expect(focusCalls).toBeGreaterThan(callsDuringMount);
	expect(active).toBe(button);
});
