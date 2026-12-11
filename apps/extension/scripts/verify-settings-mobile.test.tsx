/**
 * Compact Settings: a full-page iOS-style list with subpages.
 *
 * Below the compact breakpoint (760) the sheet stops being "sidebar squeezed
 * into full width" and becomes a native-feeling app: the grouped list is the
 * root, tapping a row pushes a subpage with Back, and Back walks one level —
 * subpage → list → closed. Desktop keeps the two-column window untouched.
 *
 * The shell decides on its OWN measured width (a narrow window with a
 * pulled-out sheet is not the same as a wide window with a squeezed panel), so
 * this suite stubs the measured box, not `window.innerWidth`.
 * Run: cd apps/extension && bun test --isolate scripts/
 */

import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { SidebarProvider } from "@ktab/ui/components/sidebar";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AppearanceProvider } from "../src/components/newtab/appearance-provider";
import { settingsMobileBackTarget } from "../src/components/newtab/settings/settings-mobile-route";
import { SettingsSidebar } from "../src/components/newtab/settings/settings-sidebar";
import { useSetupStore } from "../src/stores/setup-store";

const { window } = parseHTML(
	"<!doctype html><html><body><div id=app></div></body></html>",
);

Object.assign(globalThis, {
	window,
	document: window.document,
	self: window,
	navigator: window.navigator,
	HTMLElement: window.HTMLElement,
	HTMLInputElement: window.HTMLInputElement,
	Element: window.Element,
	Node: window.Node,
	Event: window.Event,
	ResizeObserver: class {
		observe() {}
		unobserve() {}
		disconnect() {}
	},
	MouseEvent: class extends window.Event {
		detail: number;
		constructor(type: string, init: { detail?: number } = {}) {
			super(type, init);
			this.detail = init.detail ?? 0;
		}
	},
	getComputedStyle: () => ({ getPropertyValue: () => "" }),
	// Reduced motion off: the shell must work through its real transitions.
	matchMedia: () => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
	}),
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0),
	cancelAnimationFrame: (id: number) => clearTimeout(id),
});

Object.assign(globalThis, {
	chrome: {
		storage: {
			local: {
				get: async () => ({}),
				set: async () => undefined,
				remove: async () => undefined,
			},
			onChanged: { addListener() {}, removeListener() {} },
		},
		// The Bookmarks pane subscribes to capture permission here; the deep-action
		// case mounts it directly, so the harness has to answer the same shape.
		permissions: {
			contains: async () => false,
			request: async () => false,
			onAdded: { addListener() {}, removeListener() {} },
			onRemoved: { addListener() {}, removeListener() {} },
		},
	},
});

// The measured surface, not the window: every element reports the sheet's box.
let measuredWidth = 390;
window.HTMLElement.prototype.getBoundingClientRect = () =>
	({
		left: 0,
		top: 0,
		right: measuredWidth,
		bottom: 640,
		width: measuredWidth,
		height: 640,
		x: 0,
		y: 0,
		toJSON: () => ({}),
	}) as DOMRect;
window.HTMLElement.prototype.scrollTo = () => undefined;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const settingsSidebarSource = readFileSync(
	new URL(
		"../src/components/newtab/settings/settings-sidebar.tsx",
		import.meta.url,
	),
	"utf8",
);

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	useSetupStore.setState(useSetupStore.getInitialState());
	document.body.innerHTML = "<div id=app></div>";
	measuredWidth = 390;
});

async function mountPanel(width = 390) {
	measuredWidth = width;
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");
	root = createRoot(mount);
	await act(async () => {
		root?.render(
			<AppearanceProvider>
				<SidebarProvider>
					<SettingsSidebar open onClose={() => undefined} />
				</SidebarProvider>
			</AppearanceProvider>,
		);
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 40));
	});
}

async function click(selector: string) {
	const element = document.querySelector(selector);
	if (!element) throw new Error(`Missing control: ${selector}`);
	await act(async () => {
		element.dispatchEvent(
			new window.MouseEvent("click", { bubbles: true, cancelable: true }),
		);
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
	});
}

async function typeSearch(value: string) {
	const input = document.querySelector(
		"[data-settings-search-input]",
	) as HTMLInputElement | null;
	if (!input) throw new Error("search input missing");
	const setValue = Object.getOwnPropertyDescriptor(
		window.HTMLInputElement.prototype,
		"value",
	)?.set;
	await act(async () => {
		setValue?.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }));
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
	});
}

const title = () =>
	document.getElementById("settings-panel-title")?.textContent;
const rows = () =>
	[...document.querySelectorAll("[data-settings-mobile-row]")].map((element) =>
		element.getAttribute("data-settings-mobile-row"),
	);
const groupHeadings = () =>
	[...document.querySelectorAll("[data-settings-mobile-list] h3")].map(
		(element) => element.textContent,
	);

test("at 360 and 390 the sheet is the list, with no sidebar anywhere", async () => {
	for (const width of [360, 390]) {
		await mountPanel(width);
		expect(
			document
				.querySelector("[data-settings-shell]")
				?.getAttribute("data-settings-shell"),
		).toBe("compact");
		expect(
			document.querySelector("[data-settings-mobile-shell]"),
		).not.toBeNull();
		// The desktop sidebar column is what used to squeeze the pane: it must
		// not exist in the compact shell at all.
		expect(document.querySelector("[data-settings-sidebar-column]")).toBeNull();
		expect(document.querySelector("[data-settings-content-column]")).toBeNull();
		expect(title()).toBe("Settings");
		expect(rows()).toHaveLength(7);
		// Every pane lands in its group, and no group renders empty.
		expect(groupHeadings()).toEqual(["Home", "Content", "System"]);
		expect(
			document.querySelector("[data-settings-search-input]"),
		).not.toBeNull();
		expect(
			document.querySelector("[data-settings-mobile-row]")?.className,
		).toContain("min-h-12");
		await act(async () => root?.unmount());
		root = null;
		document.body.innerHTML = "<div id=app></div>";
	}
});

test("a row opens its subpage and Back returns to the list", async () => {
	await mountPanel(390);

	await click('[data-settings-mobile-row="appearance"]');
	expect(title()).toBe("Appearance");
	const back = document.querySelector("[data-settings-mobile-back]");
	expect(back).not.toBeNull();
	expect(back?.getAttribute("aria-label")).toBe("Back to Settings");
	// A subpage hides the search field: the field filters the list, not a pane.
	expect(document.querySelector("[data-settings-search-input]")).toBeNull();
	// One column, not two: the compact body has no sidebar column beside it.
	expect(document.querySelector("[data-settings-sidebar-column]")).toBeNull();
	expect(document.body.textContent).toContain("Accent color");

	await click("[data-settings-mobile-back]");
	expect(title()).toBe("Settings");
	expect(rows()).toHaveLength(7);
	// The compact header always carries its back button: at the root list it
	// goes Home (closes Settings), in a pane it walks one level (above).
	const rootBack = document.querySelector("[data-settings-mobile-back]");
	expect(rootBack).not.toBeNull();
	expect(rootBack?.getAttribute("aria-label")).toBe("Back to Home");
});

test("the compact shell is a solid full page: no traffic lights, no glass", async () => {
	await mountPanel(360);
	const shell = document.querySelector("[data-settings-mobile-shell]");
	expect(shell).not.toBeNull();
	// Solid theme surface owned by the shell itself — never the wallpaper
	// showing through a translucent window.
	expect(shell?.className).toContain("bg-white");
	expect(shell?.className).toContain("dark:bg-[#1e1e1e]");
	// Traffic lights are a desktop-window affordance; they must not render
	// in the compact shell at all (the red close dot is the tell).
	expect(document.querySelectorAll('[class*="ff5f57"]')).toHaveLength(0);
	expect(document.querySelectorAll('[class*="febc2e"]')).toHaveLength(0);
	expect(document.querySelectorAll('[class*="28c840"]')).toHaveLength(0);
	// Back is a ≥44px touch target beside the title, wearing the gear
	// group's material + shape (44px group height, standard ink).
	const back = document.querySelector("[data-settings-mobile-back]");
	expect(back?.className).toContain("w-11");
	expect(back?.parentElement?.className ?? "").toContain("h-11");
	expect(back?.getAttribute("aria-label")).toBe("Back to Home");
	expect(title()).toBe("Settings");
	// Edge-to-edge geometry lives in product.css, keyed on the compact shell.
	const productCss = readFileSync(
		new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
		"utf8",
	).replace(/\r\n/g, "\n");
	expect(productCss).toContain(
		'[data-settings-sidebar-slot]:has([data-settings-shell="compact"])',
	);
	expect(productCss).toContain(
		'[data-settings-shell="compact"])\n\t[data-settings-backdrop]',
	);
});

test("a deep action opens straight into its subpage", async () => {
	measuredWidth = 390;
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");
	root = createRoot(mount);
	await act(async () => {
		root?.render(
			<AppearanceProvider>
				<SidebarProvider>
					<SettingsSidebar
						open
						initialPane="bookmarks"
						initialAction={{ type: "add-link" }}
						onClose={() => undefined}
					/>
				</SidebarProvider>
			</AppearanceProvider>,
		);
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 40));
	});
	expect(title()).toBe("Bookmarks");
	expect(document.querySelector("[data-settings-mobile-back]")).not.toBeNull();
});

test("search filters the list and never leaves an empty group behind", async () => {
	await mountPanel(390);

	await typeSearch("clock");
	expect(rows()).toEqual(["widgets"]);
	expect(groupHeadings()).toEqual(["Home"]);

	await typeSearch("zzzz");
	expect(rows()).toHaveLength(0);
	expect(groupHeadings()).toHaveLength(0);
	expect(document.body.textContent).toContain("No settings found");

	await click('[aria-label="Clear search"]');
	expect(rows()).toHaveLength(7);
	expect(groupHeadings()).toEqual(["Home", "Content", "System"]);
});

test("desktop is untouched: the same sheet keeps its sidebar and columns", async () => {
	await mountPanel(1280);

	expect(
		document
			.querySelector("[data-settings-shell]")
			?.getAttribute("data-settings-shell"),
	).toBe("spacious");
	expect(document.querySelector("[data-settings-mobile-shell]")).toBeNull();
	expect(
		document.querySelector("[data-settings-sidebar-column]"),
	).not.toBeNull();
	expect(
		document.querySelector("[data-settings-content-column]"),
	).not.toBeNull();
	expect(title()).toBe("General");
});

test("desktop-only controls render on desktop but not in the compact shell", async () => {
	const bodyText = () => document.body.textContent ?? "";

	// Mobile: General subpage has no fit/columns, hover effect, or keyboard group.
	await mountPanel(390);
	await click('[data-settings-mobile-row="general"]');
	expect(title()).toBe("General");
	expect(bodyText()).not.toContain("Fit content");
	expect(bodyText()).not.toContain("Hover effect");
	expect(bodyText()).not.toContain("Tab switcher");
	expect(bodyText()).toContain("Tile size");
	// Settings search must not surface the hidden controls either.
	await click('[data-settings-mobile-back="true"]');
	await typeSearch("columns");
	expect(rows()).toEqual([]);
	await click('[aria-label="Clear search"]');
	// "hotkey" only ever matched the desktop-only tab-switcher shortcut.
	await typeSearch("hotkey");
	expect(rows()).toEqual([]);

	act(() => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id=app></div>";

	// Desktop: the same controls are all present in the General pane.
	await mountPanel(1280);
	expect(bodyText()).toContain("Fit content");
	expect(bodyText()).toContain("Hover effect");
	expect(bodyText()).toContain("Tab switcher");
});

test("Back walks one level: subpage, then list, then closed", () => {
	expect(settingsMobileBackTarget("pane", true)).toBe("previous-pane");
	expect(settingsMobileBackTarget("pane", false)).toBe("list");
	expect(settingsMobileBackTarget("list", false)).toBe("close");
	// The browser gesture is the same stack: the sheet pushes one entry per
	// level, its Back presses the browser's Back, and closing hands every entry
	// back so a later Back press cannot walk ghost levels.
	expect(settingsSidebarSource).toContain("pushMobileHistory()");
	expect(settingsSidebarSource).toContain("stepSettingsBrowserHistory()");
	expect(settingsSidebarSource).toContain("unwindSettingsHistory(");
	expect(settingsSidebarSource).toContain('addEventListener("popstate"');
});
