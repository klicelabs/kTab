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

test("flat renders the identical stylesheet as liquid — same blur, no plate", () => {
	const flat = styleFor({ ...liquid, liquid: false });
	// The whole overlay (band, chips, highlight) is mode-independent: the
	// flat/liquid flag must not change a single rule.
	expect(flat).toBe(styleFor(liquid));
	expect(flat).toContain(".band{");
	expect(flat).toContain("background:transparent");
	expect(flat).toContain("backdrop-filter:blur(27.2px) saturate(1.66)");
	expect(flat).not.toContain("rgba(24,26,32");
	expect(flat).not.toContain("rgba(40,44,54");
});

test("the grid is taller and starts at the first row so no card is cut off", () => {
	const css = styleFor(liquid);
	expect(css).toContain("padding:5vh 32px");
	expect(css).toContain("max-height:min(84vh,900px)");
	// align-content:center + overflow clipped the first rows out of scroll
	// reach with many tabs; start alignment scrolls from the first card.
	expect(css).toContain("align-content:start");
	expect(css).not.toContain("align-content:center");
	expect(css).toContain("scroll-padding-block:10px");
	// The blur band is taller by default (fixed generous inset, up from
	// -440px/-240px): its height does NOT track the row count — the
	// container is what grows/scrolls with more tabs.
	expect(css).toContain("inset:-520px calc(50% - 50vw)");
	expect(css).toContain("inset:-300px calc(50% - 50vw)");
	expect(css).not.toContain("inset:-35%");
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
