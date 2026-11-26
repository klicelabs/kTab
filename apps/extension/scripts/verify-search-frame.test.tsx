import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsMotionFrame } from "../src/components/newtab/settings/settings-motion-workspace";
import { EdgeGlow, edgeGlowVariants } from "../src/components/shared/edge-glow";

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

test("Edge Glow is a layered beam + mist over the full Google palette", () => {
	// The reference image is borrowed for its lighting — a luminous edge, a
	// wide translucent bleed and a slow travelling fade — and for the full
	// Google set: Blue, Green, Yellow and Red read as one continuous rainbow
	// around the perimeter. No dot mesh or hard stroke.
	for (const color of ["#4285f4", "#34a853", "#fbbc05", "#ea4335"])
		expect(tokens.toLowerCase()).toContain(color);
	// One palette, one source: the stops are not re-declared per theme.
	expect(tokens.match(/--edge-glow-1:/g)?.length).toBe(1);
	// Geometry is relative to the contour: one gutter token feeds every layer,
	// and the instance only moves the contour with --edge-glow-inset.
	for (const token of [
		"--edge-glow-gutter",
		"--edge-glow-inset",
		"--edge-glow-aura-spread",
		"--edge-glow-aura-blur",
		"--edge-glow-bloom-spread",
		"--edge-glow-bloom-blur",
		"--edge-glow-beam-width",
		"--edge-glow-beam-blur",
		"--edge-glow-orbit-duration",
	])
		expect(tokens).toMatch(new RegExp(`${token}:\\s*(var\\(|calc\\(|\\d)`));
	expect(tokens).toMatch(
		/\[data-edge-glow-frame\] \{[^}]*--edge-glow-gutter: var\(--search-frame-inset\)/s,
	);
	// One registered angle drives the palette and the intensity lobe, so the
	// hairline beam, the near bloom and the far mist orbit in perfect sync,
	// corners included.
	expect(tokens).toContain("@property --edge-glow-angle");
	expect(tokens).toContain("@keyframes edge-glow-orbit");
	expect(tokens).toContain("edge-glow-orbit var(--edge-glow-orbit-duration)");
	// A second, slower clock keeps the frame alive between orbit passes.
	expect(tokens).toContain("@property --edge-glow-breath");
	expect(tokens).toContain("@keyframes edge-glow-breathe");
	expect(tokens).toContain(
		"edge-glow-breathe var(--edge-glow-breathe-duration)",
	);
	expect(tokens).toContain(
		"opacity: calc(var(--edge-glow-layer-opacity) * var(--edge-glow-breath))",
	);
	expect(tokens).toContain("--edge-glow-palette: conic-gradient(");
	expect(tokens).toContain("var(--edge-glow-angle)");
	expect(tokens).toContain("var(--edge-glow-stops)");
	// Intensity travels as alpha, not as a multiplied grey: the dim side of the
	// orbit must fade toward transparency instead of painting a dark contour.
	expect(tokens).toContain("--edge-glow-lobe: conic-gradient(");
	expect(tokens).toContain("mask-image: var(--edge-glow-lobe)");
	// The lobe masks the group: masking a blurred layer would clip its tail.
	expect(tokens).toMatch(
		/\.ktab-edge-glow \{[^}]*mask-image: var\(--edge-glow-lobe\)/s,
	);
	expect(tokens).not.toContain("background-blend-mode: multiply");
	// Blur lives on the layer wrapper, outside the ring's hard mask: blurring
	// under the mask clips the light back into a flat band (verified in-browser).
	expect(tokens).toMatch(
		/\.ktab-edge-glow-aura,\s*\.ktab-edge-glow-bloom,\s*\.ktab-edge-glow-beam \{[^}]*filter: blur\(var\(--edge-glow-layer-blur\)\)/s,
	);
	expect(tokens).toContain("mask-composite: exclude");
	// The ring keeps the surface's corner shape, so the beam stays seated on the
	// squircle contour instead of drifting off the rounded corners.
	expect(tokens).toMatch(
		/\.ktab-edge-glow-ring \{[^}]*corner-shape: squircle/s,
	);
	// The contour follows the user's global corner role, never a literal radius.
	expect(tokens).toMatch(/--edge-glow-radius:\s*var\(--shape-panel\)/);
	expect(tokens).toMatch(
		/\.ktab-edge-glow-ring \{[^}]*border-radius: calc\(\s*var\(--edge-glow-radius\)/s,
	);
	expect(tokens).toContain("@supports not (corner-shape: squircle)");
	expect(tokens).toContain(".ktab-edge-glow-specular {");
	expect(tokens).not.toContain("@keyframes edge-glow-flow");
	expect(tokens).not.toContain("ktab-edge-glow-line");
	expect(edgeGlowVariants({ variant: "aura" })).toContain(
		"ktab-edge-glow--aura",
	);

	// The full treatment stacks two ambient layers under the hairline beam.
	const aura = renderToStaticMarkup(
		createElement(EdgeGlow, { variant: "aura", active: true }),
	);
	const { document: auraDocument } = parseHTML(aura);
	const auraPulse = auraDocument.querySelector(".ktab-edge-glow");
	expect(auraPulse?.querySelector(".ktab-edge-glow-aura")).not.toBeNull();
	expect(auraPulse?.querySelector(".ktab-edge-glow-bloom")).not.toBeNull();
	// Two ambient bands + the beam band + its specular share one ring class.
	expect(auraPulse?.querySelectorAll(".ktab-edge-glow-ring").length).toBe(4);
	expect(auraPulse?.querySelector(".ktab-edge-glow-specular")).not.toBeNull();

	// The ring variant is the beam alone, so it can accent any surface.
	const markup = renderToStaticMarkup(
		createElement(EdgeGlow, {
			variant: "ring",
			active: true,
			"data-probe": "yes",
		}),
	);
	const { document } = parseHTML(markup);
	const glow = document.querySelector(".ktab-edge-glow");
	expect(glow?.className).toContain("ktab-edge-glow--ring");
	expect(glow?.getAttribute("data-active")).toBe("true");
	expect(glow?.getAttribute("data-probe")).toBe("yes");
	expect(glow?.getAttribute("aria-hidden")).toBe("true");
	expect(glow?.querySelector(".ktab-edge-glow-aura")).toBeNull();
	expect(glow?.querySelector(".ktab-edge-glow-bloom")).toBeNull();
	expect(glow?.querySelector(".ktab-edge-glow-beam")).not.toBeNull();
	expect(
		glow?.querySelector(".ktab-edge-glow-beam .ktab-edge-glow-ring"),
	).not.toBeNull();
	expect(glow?.querySelector(".ktab-edge-glow-line")).toBeNull();
});
test("the diffuse frame aura is gated by Search state", () => {
	expect(app).toMatch(/<EdgeGlow\s+variant="aura"/);
	expect(app).toContain('data-edge-glow-frame="true"');
	expect(tokens).toContain("html[data-search-receding] [data-edge-glow-frame]");
	expect(tokens).toContain("z-index: var(--search-frame-glow-layer)");
	// The workspace isolates a stacking context: -1 keeps the light above its
	// solid background but behind the framed content it outlines.
	expect(tokens).toMatch(/--search-frame-glow-layer:\s*-1/);
});
