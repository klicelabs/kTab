import { afterEach, expect, test } from "bun:test";
import { SidebarProvider } from "@ktab/ui/components/sidebar";
import { parseHTML } from "linkedom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AppearanceProvider } from "../src/components/newtab/appearance-provider";
import { SettingsMotionSidebar } from "../src/components/newtab/settings/settings-motion-workspace";
import { SettingsSidebar } from "../src/components/newtab/settings/settings-sidebar";
import { settingsMotionStore } from "../src/stores/settings-motion-store";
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
	matchMedia: () => ({
		matches: true,
		addEventListener() {},
		removeEventListener() {},
	}),
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(Date.now()), 0),
	cancelAnimationFrame: (id: number) => clearTimeout(id),
});

// Tab switcher reads its own storage keys when General mounts.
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
	},
});

window.HTMLElement.prototype.scrollTo = () => undefined;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

afterEach(() => {
	act(() => root?.unmount());
	root = null;
	useSetupStore.setState(useSetupStore.getInitialState());
	settingsMotionStore.setState({
		phase: "closed",
		pane: undefined,
		action: undefined,
	});
	document.body.innerHTML = "<div id=app></div>";
});

async function mountPanel(
	onClose: () => void = () => undefined,
	initialPane: "appearance" | "general" = "appearance",
) {
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");
	root = createRoot(mount);
	await act(async () => {
		root?.render(
			<AppearanceProvider>
				<SidebarProvider>
					<SettingsSidebar open onClose={onClose} initialPane={initialPane} />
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

function title() {
	return document.getElementById("settings-panel-title")?.textContent;
}

function categories() {
	return [...document.querySelectorAll("[data-settings-category]")].map(
		(element) => element.getAttribute("data-settings-category"),
	);
}

test("categories switch panes and Back/Forward drive the same history", async () => {
	await mountPanel();

	expect(title()).toBe("Appearance");
	expect(categories()).toHaveLength(7);
	expect(
		document
			.querySelector('[data-settings-category="appearance"]')
			?.getAttribute("aria-current"),
	).toBe("page");
	expect(
		(document.querySelector('[aria-label="Back"]') as HTMLButtonElement | null)
			?.disabled,
	).toBe(true);

	await click('[data-settings-category="wallpaper"]');
	expect(title()).toBe("Wallpaper");
	expect(
		document.querySelector('[aria-label="Back to Appearance"]'),
	).not.toBeNull();

	await click('[aria-label="Back to Appearance"]');
	expect(title()).toBe("Appearance");
	expect(document.querySelector('[aria-label="Go forward"]')).not.toBeNull();

	await click('[aria-label="Go forward"]');
	expect(title()).toBe("Wallpaper");
	expect(
		(document.querySelector('[aria-label="Go forward"]') as HTMLButtonElement)
			.disabled,
	).toBe(true);
});

test("search filters categories and rows, then restores the panel when cleared", async () => {
	await mountPanel();

	await typeSearch("clock");
	expect(title()).toBe("Search Results");
	expect(categories()).toEqual(["widgets"]);
	expect(document.querySelector('[role="status"]')?.textContent).toContain(
		"5 settings found",
	);
	const resultLabels = [
		...document.querySelectorAll("[data-settings-search-result]"),
	].map((element) => element.textContent);
	expect(resultLabels.some((label) => label?.includes("Clock"))).toBe(true);

	await typeSearch("zzzz");
	expect(document.body.textContent).toContain("No settings found");
	expect(categories()).toHaveLength(0);

	await click('[aria-label="Clear search"]');
	expect(title()).toBe("Appearance");
	expect(categories()).toHaveLength(7);
	expect(document.querySelector("[data-settings-search-input]")).not.toBeNull();
});

test("red closes the panel and Escape closes it too", async () => {
	let closes = 0;
	await mountPanel(() => {
		closes += 1;
	});

	await click("[data-settings-close]");
	expect(closes).toBe(1);

	await act(async () => {
		const escapeEvent = new window.Event("keydown", {
			bubbles: true,
			cancelable: true,
		});
		Object.defineProperty(escapeEvent, "key", { value: "Escape" });
		document.dispatchEvent(escapeEvent);
	});
	expect(closes).toBe(2);
});

test("only the red traffic light is interactive", async () => {
	await mountPanel();

	const hiddenLights = document.querySelectorAll(
		"[data-settings-sidebar-column] span[aria-hidden='true']",
	);
	expect(hiddenLights.length).toBeGreaterThanOrEqual(2);
	expect(
		document.querySelector("[data-settings-close]")?.getAttribute("aria-label"),
	).toBe("Close settings");
});

test("search for seconds lands on Widgets and Back returns to the previous pane", async () => {
	await mountPanel();

	await typeSearch("seconds");
	expect(categories()).toEqual(["widgets"]);
	expect(
		document.querySelector('[data-settings-category="widgets"]'),
	).not.toBeNull();

	await click('[data-settings-search-result="widgets"]');
	expect(title()).toBe("Widgets");
	expect(document.body.textContent).toContain("Show seconds");

	await click('[aria-label="Back to Appearance"]');
	expect(title()).toBe("Appearance");
});

test("General no longer owns clock, date or greeting rows", async () => {
	await mountPanel(() => undefined, "general");

	expect(title()).toBe("General");
	expect(document.body.textContent).toContain("Display style");
	expect(document.body.textContent).not.toContain("Show seconds");
	expect(document.body.textContent).not.toContain("24-hour time");
	expect(document.body.textContent).not.toContain("Your name");
});

test("round 3: glass only on the Settings sidebar rail; content is calm and opaque", async () => {
	// Glass: the rail column IS the one lib surface (left panel corners via
	// --shape-panel, flush right edge); the content column is the calm opaque
	// theme surface (Light #fff / Dark #1e1e1e), never glass.
	useSetupStore.setState((state) => ({
		settings: { ...state.settings, appearanceMode: "liquid" },
	}));
	await mountPanel();
	let panel = document.querySelector("[data-settings-panel]");
	let rail = document.querySelector("[data-settings-sidebar-column]");
	let content = document.querySelector("[data-settings-content-column]");
	expect(panel?.getAttribute("data-settings-panel")).toBe("true");
	// The window aside no longer carries the lib surface itself.
	expect(panel?.getAttribute("data-ktab-glass-live")).toBeNull();
	expect(rail?.getAttribute("data-glass-role")).toBeNull();
	expect(rail?.className).toContain("rounded-l-[var(--shape-panel,28px)]");
	expect(rail?.className).toContain("rounded-r-none");
	// No lib scene in this unit mount: the rail keeps its CSS fallback classes
	// and the registration is asserted at the source level in
	// verify-glass-moerat.test.ts (sidebar rail only, regular material).
	// Calm content column: opaque paper, no glass registration.
	expect(content?.getAttribute("data-ktab-glass-live")).toBeNull();
	expect(content?.className).toContain("bg-white");
	expect(content?.className).toContain("dark:bg-[#1e1e1e]");
	expect(content?.className).not.toContain("backdrop-blur");
	// Round 4: rail and right container explicitly own the SAME outer panel
	// radius token (left vs right corners), each clipping its own surface.
	expect(rail?.className).toContain("overflow-hidden");
	expect(content?.className).toContain("rounded-r-[var(--shape-panel,28px)]");
	expect(content?.className).toContain("overflow-hidden");

	await act(async () => root?.unmount());
	root = null;
	document.body.innerHTML = "<div id=app></div>";
	// Flat: the rail returns to its opaque face; no lib surface anywhere.
	useSetupStore.setState((state) => ({
		settings: { ...state.settings, appearanceMode: "classic" },
	}));
	await mountPanel();
	panel = document.querySelector("[data-settings-panel]");
	rail = document.querySelector("[data-settings-sidebar-column]");
	content = document.querySelector("[data-settings-content-column]");
	expect(rail?.className).toContain("bg-[#f2f2f5]");
	// Flat keeps the same panel radii on the two columns (no aside clip).
	expect(rail?.className).toContain("rounded-l-[var(--shape-panel,28px)]");
	expect(content?.className).toContain("rounded-r-[var(--shape-panel,28px)]");
	expect(content?.className).toContain("bg-white");
	expect(panel?.getAttribute("data-ktab-glass-live")).toBeNull();
	expect(rail?.getAttribute("data-ktab-glass-live")).toBeNull();
});

test("the modal makes Home inert while it is on screen", async () => {
	settingsMotionStore.setState({
		phase: "opening",
		pane: "general",
		action: undefined,
	});
	const mount = document.getElementById("app");
	if (!mount) throw new Error("test mount missing");
	root = createRoot(mount);
	await act(async () => {
		root?.render(
			<AppearanceProvider>
				<SidebarProvider>
					<div data-speed-dial-inset="true" id="home" />
					<SettingsMotionSidebar />
				</SidebarProvider>
			</AppearanceProvider>,
		);
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 30));
	});

	expect(document.getElementById("home")?.hasAttribute("inert")).toBe(true);

	await act(async () => {
		settingsMotionStore.setState({ phase: "closing" });
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
	});
	expect(document.getElementById("home")?.hasAttribute("inert")).toBe(false);
});
