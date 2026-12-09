/**
 * Quick Links answer hover with the same shared Home hover frame as the
 * bookmark grid: one gliding veil, card treatment, same material — not a
 * private per-item hover. Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const { QuickLinks } = await import("../src/components/newtab/quick-links");
const { useSetupStore } = await import("../src/stores/setup-store");
const { DEFAULT_SETUP } = await import("../src/lib/constants");

const { window } = parseHTML(
	"<!doctype html><html><body><div id='app'></div></body></html>",
);
window.matchMedia = (query: string) =>
	({
		matches: query.includes("hover: hover"),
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
	NodeList: window.NodeList,
	ResizeObserver: class {
		observe() {}
		disconnect() {}
		unobserve() {}
	},
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0) as unknown as number,
	cancelAnimationFrame: (handle: number) => clearTimeout(handle),
});
// The rail is Embla at every width now: its engine reads computed styles
// and observes visibility on the slide's owner window.
class IntersectionObserverStub {
	observe() {}
	unobserve() {}
	disconnect() {}
	takeRecords() {
		return [];
	}
}
Object.assign(window, {
	IntersectionObserver: IntersectionObserverStub,
	getComputedStyle: () => ({
		getPropertyValue: () => "",
		marginLeft: "0px",
		marginRight: "0px",
	}),
});
Object.assign(globalThis, {
	IntersectionObserver: IntersectionObserverStub,
	MutationObserver: class {
		observe() {}
		disconnect() {}
		takeRecords() {
			return [];
		}
	},
	getComputedStyle: () => ({ getPropertyValue: () => "" }),
});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id='app'></div>";
});

function mount() {
	useSetupStore.setState({
		...useSetupStore.getInitialState(),
		settings: {
			...DEFAULT_SETUP.settings,
			quickLinks: {
				enabled: true,
				items: [
					{ id: "ql-1", label: "Docs", url: "https://example.com/docs" },
					{ id: "ql-2", label: "Mail", url: "https://example.com/mail" },
				],
			},
		},
	});
	const mountPoint = document.getElementById("app");
	if (!mountPoint) throw new Error("test mount missing");
	root = createRoot(mountPoint);
	act(() => {
		root?.render(<QuickLinks />);
	});
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

function dispatch(element: Element, type: string) {
	element.dispatchEvent(
		new window.Event(type, { bubbles: true, cancelable: true }),
	);
}

function veil(): Element | null {
	return document.querySelector(".dial-hover-veil");
}

test("hovering a quick link frames the icon, not the label cell", async () => {
	mount();
	const frame = veil();
	expect(frame).not.toBeNull();
	const link = document.querySelector('[data-quick-link-id="ql-1"]');
	if (!link) throw new Error("quick link missing");
	await act(async () => {
		dispatch(link, "pointerover");
		await tick();
	});
	expect(frame?.classList.contains("on")).toBe(true);
	// The rail is an icon row: the wash belongs to the tile square, never to
	// the cell that also holds the label.
	expect(frame?.getAttribute("data-veil")).toBe("icon");
});

test("leaving the rail hides the frame again", async () => {
	mount();
	const frame = veil();
	const link = document.querySelector('[data-quick-link-id="ql-1"]');
	if (!link) throw new Error("quick link missing");
	await act(async () => {
		dispatch(link, "pointerover");
		await tick();
	});
	await act(async () => {
		dispatch(frame?.parentElement ?? document.body, "pointerleave");
		await tick();
	});
	expect(frame?.classList.contains("on")).toBe(false);
});
