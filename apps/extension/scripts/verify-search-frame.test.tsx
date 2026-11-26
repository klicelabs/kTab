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
		/--search-frame-inset:\s*var\(--speed-dial-space-large\)/,
	);
	expect(tokens).toMatch(
		/html \[data-speed-dial-inset\] \{\s*transition: padding var\(--search-frame-duration\) var\(--ease-spring\)/,
	);
});

test("one wrapper blurs every inner layer while the portaled Search stays sharp", () => {
	const wrapper = block(
		"html[data-search-receding] .ktab-search-frame-content {",
	);
	const background = block("html[data-search-receding] .settings-workspace {");
	// A real filter on the shared wrapper reaches wallpaper, toolbar, clock,
	// widgets and grid — a backdrop-filter veil missed nested layers.
	// Formatting may wrap this declaration; assert the recipe, not the layout.
	expect(wrapper).toMatch(
		/filter: blur\(var\(--search-frame-blur\)\)\s*brightness\(var\(--search-frame-brightness\)\)/,
	);
	expect(background).toContain(
		"background-color: var(--search-frame-background)",
	);
	expect(tokens).toContain("--search-frame-brightness: 0.92");
	expect(tokens).toContain("--search-frame-brightness: 0.88");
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

test("Response Pulse Gradient is a layered beam + mist with theme-adaptive deep palettes", () => {
	// The reference image is borrowed only for its lighting: a luminous edge,
	// a rich bleed that dissolves into the solid background, and a smooth
	// traveling fade. Colors stay ours — Light: Sapphire / Indigo / Orchid /
	// Teal; Dark: Cobalt / Violet / Magenta / Cyan. No dot mesh or hard stroke.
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
	// Geometry is relative to the contour: one gutter token feeds every layer,
	// and the instance only moves the contour with --response-pulse-inset.
	for (const token of [
		"--response-pulse-gutter",
		"--response-pulse-inset",
		"--response-pulse-aura-spread",
		"--response-pulse-aura-blur",
		"--response-pulse-bloom-spread",
		"--response-pulse-bloom-blur",
		"--response-pulse-beam-width",
		"--response-pulse-beam-blur",
		"--response-pulse-orbit-duration",
	])
		expect(tokens).toMatch(new RegExp(`${token}:\\s*(var\\(|calc\\(|\\d)`));
	expect(tokens).toMatch(
		/\[data-response-pulse-frame\] \{[^}]*--response-pulse-gutter: var\(--search-frame-inset\)/s,
	);
	// One registered angle drives the palette and the intensity lobe, so the
	// hairline beam, the near bloom and the far mist orbit in perfect sync,
	// corners included.
	expect(tokens).toContain("@property --response-pulse-angle");
	expect(tokens).toContain("@keyframes response-pulse-orbit");
	expect(tokens).toContain("animation: response-pulse-orbit");
	expect(tokens).toContain("--response-pulse-palette: conic-gradient(");
	expect(tokens).toContain("var(--response-pulse-angle)");
	expect(tokens).toContain("var(--response-pulse-stops)");
	// Intensity travels as alpha, not as a multiplied grey: the dim side of the
	// orbit must fade toward transparency instead of painting a dark contour.
	expect(tokens).toContain("--response-pulse-lobe: conic-gradient(");
	expect(tokens).toContain("mask-image: var(--response-pulse-lobe)");
	// The lobe masks the group: masking a blurred layer would clip its tail.
	expect(tokens).toMatch(
		/\.ktab-response-pulse \{[^}]*mask-image: var\(--response-pulse-lobe\)/s,
	);
	expect(tokens).not.toContain("background-blend-mode: multiply");
	// Blur lives on the layer wrapper, outside the ring's hard mask: blurring
	// under the mask clips the light back into a flat band (verified in-browser).
	expect(tokens).toMatch(
		/\.ktab-response-pulse-aura,\s*\.ktab-response-pulse-bloom,\s*\.ktab-response-pulse-beam \{[^}]*filter: blur\(var\(--response-pulse-layer-blur\)\)/s,
	);
	expect(tokens).toContain("mask-composite: exclude");
	// The ring keeps the surface's corner shape, so the beam stays seated on the
	// squircle contour instead of drifting off the rounded corners.
	expect(tokens).toMatch(
		/\.ktab-response-pulse-ring \{[^}]*corner-shape: squircle/s,
	);
	// The contour follows the user's global corner role, never a literal radius.
	expect(tokens).toMatch(/--response-pulse-radius:\s*var\(--shape-panel\)/);
	expect(tokens).toMatch(
		/\.ktab-response-pulse-ring \{[^}]*border-radius: calc\(\s*var\(--response-pulse-radius\)/s,
	);
	expect(tokens).toContain("@supports not (corner-shape: squircle)");
	expect(tokens).toContain(".ktab-response-pulse-specular {");
	expect(tokens).not.toContain("@keyframes response-pulse-flow");
	expect(tokens).not.toContain("@keyframes response-pulse-breathe");
	expect(tokens).not.toContain("ktab-response-pulse-line");
	expect(responsePulseGradientVariants({ variant: "aura" })).toContain(
		"ktab-response-pulse--aura",
	);

	// The full treatment stacks two ambient layers under the hairline beam.
	const aura = renderToStaticMarkup(
		createElement(ResponsePulseGradient, { variant: "aura", active: true }),
	);
	const { document: auraDocument } = parseHTML(aura);
	const auraPulse = auraDocument.querySelector(".ktab-response-pulse");
	expect(auraPulse?.querySelector(".ktab-response-pulse-aura")).not.toBeNull();
	expect(auraPulse?.querySelector(".ktab-response-pulse-bloom")).not.toBeNull();
	// Two ambient bands + the beam band + its specular share one ring class.
	expect(auraPulse?.querySelectorAll(".ktab-response-pulse-ring").length).toBe(
		4,
	);
	expect(
		auraPulse?.querySelector(".ktab-response-pulse-specular"),
	).not.toBeNull();

	// The ring variant is the beam alone, so it can accent any surface.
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
	expect(glow?.querySelector(".ktab-response-pulse-aura")).toBeNull();
	expect(glow?.querySelector(".ktab-response-pulse-bloom")).toBeNull();
	expect(glow?.querySelector(".ktab-response-pulse-beam")).not.toBeNull();
	expect(
		glow?.querySelector(".ktab-response-pulse-beam .ktab-response-pulse-ring"),
	).not.toBeNull();
	expect(glow?.querySelector(".ktab-response-pulse-line")).toBeNull();
});
test("the diffuse frame aura is gated by Search state", () => {
	expect(app).toMatch(/<ResponsePulseGradient\s+variant="aura"/);
	expect(app).toContain('data-response-pulse-frame="true"');
	expect(tokens).toContain(
		"html[data-search-receding] [data-response-pulse-frame]",
	);
	expect(tokens).toContain("z-index: var(--search-frame-pulse-layer)");
	// The workspace isolates a stacking context: -1 keeps the light above its
	// solid background but behind the framed content it outlines.
	expect(tokens).toMatch(/--search-frame-pulse-layer:\s*-1/);
});
