import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { mountTabSwitcher, type SwitcherPayload } from "../src/lib/tab-switcher";

const { window } = parseHTML(
	"<!doctype html><html><body><div id=app></div></body></html>",
);

Object.assign(globalThis, {
	window,
	document: window.document,
	HTMLElement: window.HTMLElement,
	Node: window.Node,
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
		const root = (window.document.createElement("div") as unknown) as ShadowRoot;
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

test("the trailing new-tab card is always the last card", () => {
	for (const count of [0, 1, 3, 12]) {
		const { cards, unmount } = mount(count);
		expect(cards.length).toBe(count + 1);
		expect(cards[cards.length - 1]?.getAttribute("aria-label")).toBe("New tab");
		unmount();
	}
});

test("clicking the new-tab card creates a tab instead of activating one", () => {
	const { cards, activated, created, unmount } = mount(3);
	cards[cards.length - 1]?.dispatchEvent(
		new window.Event("click", { bubbles: true }),
	);
	expect(created).toEqual([7]);
	expect(activated).toEqual([]);
	unmount();
});

test("clicking a tab card still activates that tab", () => {
	const { cards, activated, created, unmount } = mount(3);
	cards[1]?.dispatchEvent(new window.Event("click", { bubbles: true }));
	expect(activated).toEqual([2]);
	expect(created).toEqual([]);
	unmount();
});
