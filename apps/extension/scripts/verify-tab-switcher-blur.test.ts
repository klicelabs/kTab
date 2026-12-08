import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import {
	mountTabSwitcher,
	type SwitcherAppearance,
	type SwitcherPayload,
} from "../src/lib/tab-switcher";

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
		const root = window.document.createElement("div") as unknown as ShadowRoot;
		Object.defineProperty(this, "shadowRoot", { value: root });
		return root;
	},
});

function styleFor(appearance: SwitcherAppearance): string {
	const payload = {
		windowId: 7,
		activeTabId: 1,
		appearance,
		tabs: [
			{
				id: 1,
				windowId: 7,
				title: "Tab 1",
				url: "https://example.com/",
				active: true,
			},
		],
	} satisfies SwitcherPayload;
	const unmount = mountTabSwitcher(
		payload,
		() => {},
		() => {},
	);
	const host = window.document.getElementById("ktab-tab-switcher") as
		| (Element & { shadowRoot: ShadowRoot })
		| null;
	const css = host?.shadowRoot?.querySelector("style")?.textContent ?? "";
	unmount();
	return css;
}

const liquid: SwitcherAppearance = {
	colorScheme: "auto",
	liquid: true,
	intensity: 60,
	accent: "blue",
};

test("the liquid band is blur and saturation only, with no background tint", () => {
	const css = styleFor(liquid);
	expect(css).toContain(".band{");
	expect(css).toContain("background:transparent");
	expect(css).toContain("backdrop-filter:blur(");
	expect(css).toContain("saturate(1.");
	// No darkening term and no solid dark fallback anywhere in the overlay.
	expect(css).not.toContain("brightness(0.");
	expect(css).not.toContain("rgba(24,26,32");
	expect(css).not.toContain("#333c50");
	expect(css).not.toContain("color-scheme:dark;");
});

test("the flat band paints nothing instead of a solid dark plate", () => {
	const css = styleFor({ ...liquid, liquid: false });
	expect(css).toContain(".band{");
	expect(css).toContain("background:transparent");
	expect(css).not.toContain("rgba(24,26,32");
	expect(css).not.toContain("rgba(40,44,54");
});

test("titles sit on a light frost chip with dark ink, legible on light and dark pages", () => {
	const css = styleFor(liquid);
	// Caption chip: light veil + its own backdrop blur (liquid only).
	expect(css).toContain(".caption{");
	expect(css).toContain("background:rgba(255,255,255,0.58)");
	expect(css).toContain("backdrop-filter:blur(14px) saturate(1.5)");
	// Dark ink (Light glass foreground ladder), never the old white ink.
	expect(css).toContain(".tabtitle{");
	expect(css).toContain("color:rgba(18,20,26,0.94)");
	expect(css).not.toContain("#f4f6fb");
	// No-preview tiles wear the same light frost instead of dark slate.
	expect(css).toContain(".preview.is-fallback{");
	expect(css).toContain("background:rgba(255,255,255,0.53)");
});
