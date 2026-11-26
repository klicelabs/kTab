import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsMotionFrame } from "../src/components/newtab/settings/settings-motion-workspace";
import {
	ResponsePulseGradient,
	responsePulseGradientVariants,
} from "../src/components/shared/response-pulse-gradient";

const tokens = readFileSync(
	new URL("../src/styles/tokens.css", import.meta.url),
	"utf8",
);
const unifiedSearch = readFileSync(
	new URL(
		"../src/components/newtab/search/unified-search.tsx",
		import.meta.url,
	),
	"utf8",
);
const app = readFileSync(
	new URL("../entrypoints/newtab/App.tsx", import.meta.url),
	"utf8",
);

function block(marker: string): string {
	const start = tokens.indexOf(marker);
	if (start < 0) return "";
	return tokens.slice(start, tokens.indexOf("}", start) + 1);
}

function layer(name: string): number {
	return Number(tokens.match(new RegExp(`--${name}:\\s*(\\d+)`))?.[1]);
}

test("search zoom-out frames Home with one token inset and the global corner role", () => {
	const inset = block("html[data-search-receding] [data-speed-dial-inset] {");
	const frame = block("html[data-search-receding] [data-speed-dial-frame] {");
	// Padding on the parent insets a percentage-height child on all four sides
	// in both flex and block layout; a margin on the frame would overflow below.
	expect(inset).toContain("padding: var(--search-frame-inset)");
	expect(frame).toContain("border-radius: var(--shape-panel)");
	expect(frame).toContain("--squircle-r: var(--shape-panel-fallback)");
	// A uniform scale reads a different px inset per axis and desyncs the
	// portaled search overlay, so the frame must change box, not transform.
	expect(frame).not.toContain("transform:");
	expect(frame).not.toContain("margin:");
	expect(frame).not.toContain("px");
	expect(tokens).toMatch(
		/--search-frame-inset:\s*var\(--speed-dial-space-medium\)/,
	);
	expect(tokens).toMatch(/html \[data-speed-dial-inset\] \{\s*transition:/);
});

test("one wrapper blurs every inner layer while the portaled Search stays sharp", () => {
	const wrapper = block(
		"html[data-search-receding] .ktab-search-frame-content {",
	);
	const veil = block("[data-speed-dial-frame]::after {");
	const background = block("html[data-search-receding] .settings-workspace {");
	// A real filter on the shared wrapper reaches wallpaper, toolbar, clock,
	// widgets and grid — a backdrop-filter veil missed nested layers.
	expect(wrapper).toContain("filter: blur(var(--search-frame-blur))");
	expect(veil).toContain("background: var(--search-frame-tint)");
	expect(veil).toContain("border-radius: inherit");
	expect(veil).toContain("pointer-events: none");
	expect(veil).toContain("z-index: var(--search-frame-veil-layer)");
	expect(veil).not.toContain("backdrop-filter");
	expect(background).toContain("background-color: var(--background)");
	expect(tokens).toContain(
		"--search-frame-veil-layer: calc(var(--speed-dial-layer-search) - 1)",
	);
	expect(tokens).not.toContain("html::after");
	expect(layer("speed-dial-layer-search")).toBeGreaterThan(
		layer("speed-dial-layer-popover"),
	);
	expect(unifiedSearch).toContain('root.dataset.searchReceding = ""');
	expect(unifiedSearch).toContain("delete root.dataset.searchReceding");
	expect(unifiedSearch).toContain("document.body");
});

test("the frame wrapper owns the wallpaper and every child layer", () => {
	const motionWorkspace = readFileSync(
		new URL(
			"../src/components/newtab/settings/settings-motion-workspace.tsx",
			import.meta.url,
		),
		"utf8",
	);
	const markup = renderToStaticMarkup(
		createElement(SettingsMotionFrame, {
			"data-speed-dial-frame": "true",
			// biome-ignore lint/correctness/noChildrenProp: required children prop in this non-JSX test.
			children: createElement("div", { id: "probe" }),
		}),
	);
	const { document } = parseHTML(markup);
	const wrapper = document.querySelector("[data-search-frame-content]");
	expect(motionWorkspace).toContain('className="ktab-search-frame-content"');
	expect(wrapper).not.toBeNull();
	expect(wrapper?.parentElement?.getAttribute("data-speed-dial-frame")).toBe(
		"true",
	);
	expect(wrapper?.querySelector("#bg-layer")).not.toBeNull();
	expect(wrapper?.querySelector("#probe")).not.toBeNull();
});

test("Response Pulse Gradient is a reusable variant with theme-adaptive deep palettes", () => {
	// Light: Sapphire / Indigo / Orchid / Petroleum; Dark: Cobalt / Violet /
	// Magenta / Cyan. No washed-out tones in either theme.
	for (const color of [
		"#2563eb",
		"#4f46e5",
		"#c026d3",
		"#0d9488",
		"#1d4ed8",
		"#7c3aed",
		"#db2777",
		"#0284c7",
	])
		expect(tokens.toLowerCase()).toContain(color);
	expect(tokens).toContain("@keyframes response-pulse-flow");
	expect(tokens).toContain("@keyframes response-pulse-breathe");
	expect(tokens).toContain(
		".ktab-response-pulse--ring .ktab-response-pulse-glow",
	);
	expect(tokens).toContain("mask-composite: exclude");
	expect(tokens).not.toContain("ktab-response-pulse-line");
	expect(tokens).toContain(
		"--response-pulse-glow-blur: calc(var(--search-frame-inset) / 1.5)",
	);
	expect(responsePulseGradientVariants({ variant: "aura" })).toContain(
		"ktab-response-pulse--aura",
	);

	const markup = renderToStaticMarkup(
		createElement(ResponsePulseGradient, {
			variant: "ring",
			active: true,
			"data-probe": "yes",
		}),
	);
	const { document } = parseHTML(markup);
	const glow = document.querySelector(".ktab-response-pulse");
	expect(glow?.className).toContain("ktab-response-pulse--ring");
	expect(glow?.getAttribute("data-active")).toBe("true");
	expect(glow?.getAttribute("data-probe")).toBe("yes");
	expect(glow?.getAttribute("aria-hidden")).toBe("true");
	expect(glow?.querySelector(".ktab-response-pulse-glow")).not.toBeNull();
	expect(glow?.querySelector(".ktab-response-pulse-line")).toBeNull();
});

test("the frame aura is mounted above the Home frame and gated by Search state", () => {
	expect(app).toMatch(/<ResponsePulseGradient\s+variant="aura"/);
	expect(app).toContain('data-response-pulse-frame="true"');
	expect(tokens).toContain(
		"html[data-search-receding] [data-response-pulse-frame]",
	);
	expect(tokens).toContain(
		"--search-frame-pulse-layer: calc(var(--speed-dial-layer-search) - 1)",
	);
});
