/**
 * Quick links never widen the page.
 *
 * The rail is the one surface that grows sideways by design. Its overflow
 * is consumed by the rail itself — the shared Embla carousel at EVERY
 * width (one engine, no measured-width tier switch between a plain
 * scroller and Embla) — and the document stays exactly viewport-wide.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { BREAKPOINTS } from "@ktab/ui/lib/breakpoints";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useSetupStore } from "../src/stores/setup-store";

const quickLinksSource = readFileSync(
	new URL("../src/components/newtab/quick-links.tsx", import.meta.url),
	"utf8",
);
const carouselSource = readFileSync(
	new URL("../../../packages/ui/src/components/carousel.tsx", import.meta.url),
	"utf8",
);
const productCss = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
);
const packageJson = readFileSync(
	new URL("../package.json", import.meta.url),
	"utf8",
);
const uiPackageJson = readFileSync(
	new URL("../../../packages/ui/package.json", import.meta.url),
	"utf8",
);

const { window } = parseHTML(
	"<!doctype html><html><body><div id=app></div></body></html>",
);
Object.assign(globalThis, {
	window,
	document: window.document,
	self: window,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	Element: window.Element,
	Node: window.Node,
	Event: window.Event,
	ResizeObserver: class {
		observe() {}
		unobserve() {}
		disconnect() {}
	},
	getComputedStyle: () => ({ getPropertyValue: () => "" }),
	matchMedia: () => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}),
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0),
	cancelAnimationFrame: (id: number) => clearTimeout(id),
});
window.HTMLElement.prototype.scrollTo = () => undefined;
// Embla (the shadcn carousel's engine) observes the viewport to know when it
// is visible; a harness without the API would skip that setup entirely.
class IntersectionObserverStub {
	root = null;
	rootMargin = "0px";
	thresholds: number[] = [];
	observe() {}
	unobserve() {}
	disconnect() {}
	takeRecords() {
		return [];
	}
}
Object.assign(globalThis, { IntersectionObserver: IntersectionObserverStub });
Object.assign(window, { IntersectionObserver: IntersectionObserverStub });
const MutationObserverStub = class {
	observe() {}
	disconnect() {}
	takeRecords() {
		return [];
	}
};
Object.assign(globalThis, { MutationObserver: MutationObserverStub });
Object.assign(window, { MutationObserver: MutationObserverStub });
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { QuickLinks } = await import("../src/components/newtab/quick-links");

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	useSetupStore.setState(useSetupStore.getInitialState());
	document.body.innerHTML = "<div id=app></div>";
});

/** Chips per row the carousel must be able to reach: all of them. */
const LINKS = Array.from({ length: 9 }, (_, index) => ({
	id: `link-${index}`,
	label: `Site ${index + 1}`,
	url: `https://example${index + 1}.com/`,
}));

async function mountRail(width: number) {
	useSetupStore.setState((state) => ({
		settings: {
			...state.settings,
			quickLinks: { ...state.settings.quickLinks, enabled: true, items: LINKS },
		},
	}));
	window.HTMLElement.prototype.getBoundingClientRect = () =>
		({
			left: 0,
			top: 0,
			right: width,
			bottom: 78,
			width,
			height: 78,
			x: 0,
			y: 0,
			toJSON: () => ({}),
		}) as DOMRect;
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");
	root = createRoot(mount);
	await act(async () => {
		root?.render(<QuickLinks />);
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 40));
	});
}

test("phone and wide rails both mount the one Embla carousel", async () => {
	await mountRail(BREAKPOINTS.compact - 10);
	expect(document.querySelector('[data-slot="carousel"]')).not.toBeNull();
	// Every chip is still an item of the same rail: a list, not a redesign.
	expect(document.querySelectorAll("[data-quick-link-id]")).toHaveLength(
		LINKS.length,
	);
	expect(document.querySelectorAll('[data-slot="carousel-item"]')).toHaveLength(
		LINKS.length,
	);
	// The rail keeps its accessible name and stays a nav landmark.
	expect(document.querySelector('[aria-label="Quick links"]')?.tagName).toBe(
		"NAV",
	);

	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id=app></div>";

	await mountRail(1280);
	// Wide tier: the same Embla carousel — no second scroller mechanism.
	expect(document.querySelector('[data-slot="carousel"]')).not.toBeNull();
	expect(document.querySelectorAll("[data-quick-link-id]")).toHaveLength(
		LINKS.length,
	);
	// And no plain overflow scroller div anywhere in the rail.
	expect(quickLinksSource).not.toContain("overflow-x-auto");
});

test("enabling quick links on a phone rail mounts the carousel immediately", async () => {
	// The rail is conditionally rendered, so switching Show quick links on
	// mounts a brand-new element. With one Embla mechanism at every width
	// there is no measurement left to lag behind the fresh node.
	useSetupStore.setState((state) => ({
		settings: {
			...state.settings,
			quickLinks: { ...state.settings.quickLinks, enabled: false },
		},
	}));
	window.HTMLElement.prototype.getBoundingClientRect = () =>
		({
			left: 0,
			top: 0,
			right: BREAKPOINTS.compact - 10,
			bottom: 78,
			width: BREAKPOINTS.compact - 10,
			height: 78,
			x: 0,
			y: 0,
			toJSON: () => ({}),
		}) as DOMRect;
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");
	root = createRoot(mount);
	await act(async () => {
		root?.render(<QuickLinks />);
	});
	expect(document.querySelector("[data-quick-links]")).toBeNull();

	await act(async () => {
		useSetupStore.setState((state) => ({
			settings: {
				...state.settings,
				quickLinks: {
					...state.settings.quickLinks,
					enabled: true,
					items: LINKS,
				},
			},
		}));
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 40));
	});
	expect(document.querySelector("[data-quick-links]")).not.toBeNull();
	expect(document.querySelector('[data-slot="carousel"]')).not.toBeNull();
});

test("the compact rail snaps one chip per step and never shows a bar", () => {
	// Snap alignment comes from embla (align: start, trimSnaps) and the track is
	// the only scroller, so the document cannot gain a horizontal scrollbar.
	expect(quickLinksSource).toContain('align: "start"');
	expect(quickLinksSource).toContain('containScroll: "trimSnaps"');
	expect(productCss).toContain(
		'.speed-dial-quick-links [data-slot="carousel-viewport"]',
	);
	expect(productCss).toContain("overscroll-behavior-x: contain");
	expect(productCss).toContain("touch-action: pan-y pinch-zoom");
	// A sideways rail must never claim the page's vertical gesture.
	expect(carouselSource).toContain('"min-w-0 shrink-0 grow-0 basis-auto"');
});

test("keyboard reaches every chip: focus steps the rail to it", () => {
	// Tab lands on a chip; the rail scrolls to that chip so focus can never sit
	// on something out of view. Reduced motion jumps instead of sliding.
	// Touch focus (tap/long-press) must NOT scroll: the reveal is gated on a
	// recent Tab press, and Embla's own focus scrolling is off.
	expect(quickLinksSource).toContain("onFocusCapture");
	expect(quickLinksSource).toContain("api?.scrollTo(index");
	expect(quickLinksSource).toContain("Boolean(reduceMotion)");
	expect(quickLinksSource).toContain("lastTabAtRef");
	expect(quickLinksSource).toContain("watchFocus: false");
	// No autoplay: nothing in the rail (or the component) advances on a timer.
	expect(quickLinksSource).not.toContain("autoplay");
	expect(carouselSource).not.toMatch(/autoplay\s*[:=]\s*true/i);
	expect(quickLinksSource).not.toContain("setInterval");
});

test("no in-rail HTML5 reorder fights the carousel; the menu locks its drag", () => {
	// Embla suppresses native dragstart on its viewport, so chip reorder by
	// HTML5 drag cannot coexist with the carousel. The rail drops it
	// entirely (reordering lives in the Settings vertical list, which keeps
	// the shared hook), and while a chip's context menu is open the
	// carousel root takes pointer-events:none so the finger that opened the
	// menu can never scroll the rail underneath it.
	expect(quickLinksSource).not.toContain("useQuickLinkReorder");
	expect(quickLinksSource).not.toContain("quick-link-reorder-horizontal");
	expect(quickLinksSource).toContain("rootNode()");
	expect(quickLinksSource).toContain('root.style.pointerEvents = "none"');
	expect(quickLinksSource).toContain("onOpenChange={setMenuOpen}");
	// Touch DnD on chips: hold locks Embla (synthetic non-cancelable
	// touchmove ends its drag in place), lift arms the drag, live reorder
	// through the store with edge auto-scroll.
	expect(quickLinksSource).toContain("cancelEmblaDrag");
	expect(quickLinksSource).toContain("CHIP_LIFT_MS");
	expect(quickLinksSource).toContain("scrollNext");
	expect(quickLinksSource).toContain("onReorder");
	// The old HTML5 reorder hook is gone entirely: the Settings list runs
	// on dnd-kit sortable (handle-only drag, optimistic displacement).
	expect(() =>
		readFileSync(
			new URL("../src/hooks/use-quick-link-reorder.ts", import.meta.url),
			"utf8",
		),
	).toThrow();
	const settingsSource = readFileSync(
		new URL(
			"../src/components/newtab/quick-links-settings.tsx",
			import.meta.url,
		),
		"utf8",
	);
	expect(settingsSource).toContain('from "@dnd-kit/react"');
	expect(settingsSource).toContain("useSortable");
	expect(settingsSource).toContain("DragDropProvider");
	expect(packageJson).toContain("@dnd-kit/react");
});

test("the carousel is the shared component, not a copy in the app", () => {
	expect(quickLinksSource).toContain('from "@ktab/ui/components/carousel"');
	expect(uiPackageJson).toContain("embla-carousel-react");
	// The extension never imports embla directly: one owner, in @ktab/ui.
	expect(packageJson).not.toContain("embla");
});
