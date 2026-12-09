import { expect, test } from "bun:test";
import { parseHTML } from "linkedom";
import {
	luminanceForCssColor,
	mountTabSwitcher,
	parseCssColor,
	relativeLuminance,
	type SwitcherAppearance,
	type SwitcherPayload,
	switcherInkForBackdrop,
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

/** Clear every backdrop signal the ink detection reads, between tests. */
function resetBackdrop(): void {
	window.document.body.style.backgroundColor = "";
	window.document.documentElement.classList.remove("dark", "light");
	for (const meta of window.document.querySelectorAll(
		'meta[name="theme-color"]',
	)) {
		meta.remove();
	}
	window.document.getElementById("bg-layer")?.remove();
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

test("titles are plain text over the blur — no chip behind the caption", () => {
	resetBackdrop();
	window.document.body.style.backgroundColor = "rgb(12, 12, 14)";
	const css = styleFor(liquid);
	// The caption carries no background, pill or backdrop blur of its own.
	expect(css).toContain(
		".caption{display:flex;align-items:center;gap:6px;min-width:0;padding:5px 8px 0;",
	);
	expect(css).not.toContain("blur(14px)");
	expect(css).not.toContain("rgba(255,255,255,0.58)");
	// Dark page behind the band: plain light ink with a subtle dark halo,
	// as titles were before the chip experiment.
	expect(css).toContain(".tabtitle{");
	expect(css).toContain("color:#f4f6fb");
	expect(css).toContain("text-shadow:0 1px 5px rgba(0,0,0,0.38)");
	expect(css).not.toContain("color:rgba(18,20,26,0.94)");
	// No-preview tiles keep their light frost fill (not part of the chip
	// complaint) instead of the old dark slate.
	expect(css).toContain(".preview.is-fallback{");
	expect(css).toContain("background:rgba(255,255,255,0.53)");
});

test("ink choice: light backdrop gets dark ink, dark backdrop keeps light ink", () => {
	expect(switcherInkForBackdrop(1)).toEqual({
		tone: "light",
		color: "rgba(18,20,26,0.94)",
		textShadow:
			"0 1px 5px rgba(255,255,255,0.45),0 0 2px rgba(255,255,255,0.28)",
	});
	expect(switcherInkForBackdrop(0)).toEqual({
		tone: "dark",
		color: "#f4f6fb",
		textShadow: "0 1px 5px rgba(0,0,0,0.38),0 0 2px rgba(0,0,0,0.22)",
	});
	// The threshold is the equal-contrast crossover of the two inks.
	expect(switcherInkForBackdrop(0.22).tone).toBe("light");
	expect(switcherInkForBackdrop(0.21).tone).toBe("dark");
	// Explicit tones pass through; unknown keeps the original light ink.
	expect(switcherInkForBackdrop("light").color).toBe("rgba(18,20,26,0.94)");
	expect(switcherInkForBackdrop("dark").color).toBe("#f4f6fb");
	expect(switcherInkForBackdrop(null).tone).toBe("dark");
	expect(switcherInkForBackdrop(undefined).color).toBe("#f4f6fb");
	expect(switcherInkForBackdrop(Number.NaN).tone).toBe("dark");
});

test("luminance parsing covers the colors pages actually paint with", () => {
	expect(relativeLuminance(255, 255, 255)).toBeCloseTo(1, 5);
	expect(relativeLuminance(0, 0, 0)).toBe(0);
	expect(luminanceForCssColor("#ffffff")).toBeCloseTo(1, 5);
	expect(luminanceForCssColor("rgb(10, 10, 12)")).toBeLessThan(0.01);
	expect(luminanceForCssColor("rgba(255, 255, 255, 0)")).toBeNull();
	expect(luminanceForCssColor("transparent")).toBeNull();
	expect(luminanceForCssColor("not-a-color")).toBeNull();
	expect(parseCssColor("#fff")).toEqual({
		red: 255,
		green: 255,
		blue: 255,
		alpha: 1,
	});
	expect(parseCssColor("rgb(18 20 26 / 94%)")).toEqual({
		red: 18,
		green: 20,
		blue: 26,
		alpha: 0.94,
	});
});

test("on a white page the titles switch to dark ink — no chip, no band tint", () => {
	resetBackdrop();
	window.document.body.style.backgroundColor = "rgb(255, 255, 255)";
	const css = styleFor(liquid);
	resetBackdrop();
	expect(css).toContain("color:rgba(18,20,26,0.94)");
	expect(css).toContain("text-shadow:0 1px 5px rgba(255,255,255,0.45)");
	expect(css).not.toContain("color:#f4f6fb");
	// Still plain text: the caption is untouched and the band stays tint-free.
	expect(css).toContain("background:transparent");
	expect(css).not.toContain("blur(14px)");
	expect(css).not.toContain("rgba(255,255,255,0.58)");
});

test("a theme-color meta decides when the page background is transparent", () => {
	resetBackdrop();
	const meta = window.document.createElement("meta");
	meta.setAttribute("name", "theme-color");
	meta.setAttribute("content", "#ffffff");
	window.document.head.append(meta);
	expect(styleFor(liquid)).toContain("color:rgba(18,20,26,0.94)");

	resetBackdrop();
	const darkMeta = window.document.createElement("meta");
	darkMeta.setAttribute("name", "theme-color");
	darkMeta.setAttribute("content", "#000000");
	window.document.head.append(darkMeta);
	const css = styleFor(liquid);
	resetBackdrop();
	expect(css).toContain("color:#f4f6fb");
	expect(css).not.toContain("color:rgba(18,20,26,0.94)");
});

test("on the newtab the wallpaper layer, not the theme class, sets the ink", () => {
	resetBackdrop();
	// Dark theme class with a solid WHITE wallpaper: the layer wins.
	window.document.documentElement.classList.add("dark");
	const bgLayer = window.document.createElement("div");
	bgLayer.id = "bg-layer";
	bgLayer.style.backgroundColor = "rgb(255, 255, 255)";
	window.document.body.append(bgLayer);
	expect(styleFor(liquid)).toContain("color:rgba(18,20,26,0.94)");

	resetBackdrop();
	// Light theme with an image wallpaper: the sync estimate is the known
	// theme tone (the async sampler refines it to the image itself).
	window.document.documentElement.classList.add("light");
	const imageLayer = window.document.createElement("div");
	imageLayer.id = "bg-layer";
	imageLayer.style.backgroundImage =
		'url("data:image/gif;base64,R0lGODlhAQABAAAAACw=")';
	window.document.body.append(imageLayer);
	const css = styleFor(liquid);
	resetBackdrop();
	expect(css).toContain("color:rgba(18,20,26,0.94)");
	expect(css).not.toContain("color:#f4f6fb");
});
