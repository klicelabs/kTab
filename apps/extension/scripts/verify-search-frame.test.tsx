import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsMotionFrame } from "../src/components/newtab/settings/settings-motion-workspace";

const tokens = readFileSync(
	new URL("../../../packages/ui/src/styles/product.css", import.meta.url),
	"utf8",
);
const unifiedSearch = readFileSync(
	new URL(
		"../src/components/newtab/search/unified-search.tsx",
		import.meta.url,
	),
	"utf8",
);
const packageJson = readFileSync(
	new URL("../package.json", import.meta.url),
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

test("Search keeps the page geometry: no inset, no frame radius change", () => {
	// The old recession eased the whole Home frame into a centered moldura.
	// That box change read as a zoom-out, so Search no longer touches the
	// frame at all — only the content wrapper blurs.
	expect(tokens).not.toContain(
		"html[data-search-receding] [data-speed-dial-inset]",
	);
	expect(tokens).not.toContain(
		"html[data-search-receding] [data-speed-dial-frame]",
	);
	expect(tokens).not.toContain("--search-frame-inset");
	expect(tokens).not.toContain("--search-frame-background");
	expect(tokens).not.toContain("--search-frame-glow-layer");
	expect(tokens).not.toContain(
		"transition: padding var(--search-frame-duration)",
	);
	expect(tokens).not.toContain(
		"transition: border-radius var(--search-frame-duration)",
	);
});

test("the recession is an opacity veil over a constant backdrop blur", () => {
	const veil = block(".ktab-search-recede-veil {");
	// The veil carries ONE constant backdrop-filter; only its opacity animates.
	// An animated `filter: blur()` on the frame re-convolved a full-viewport
	// layer every frame and hitched the search opening.
	expect(veil).toMatch(
		/backdrop-filter: blur\(var\(--search-frame-blur\)\)\s*brightness\(var\(--search-frame-brightness\)\)/,
	);
	expect(veil).toContain("pointer-events: none");
	expect(veil).toMatch(
		/transition: opacity var\(--search-frame-duration\)/,
	);
	// The cached blur renders once, so the radius stays under 20px and the
	// clock matches the panel's 160ms instead of outliving it.
	expect(
		Number(tokens.match(/--search-frame-blur:\s*(\d+)px/)?.[1]),
	).toBeLessThan(20);
	expect(tokens).toContain("--search-frame-duration: 160ms");
	// The frame below carries no animated filter of its own anymore.
	const baseWrapper = block(".ktab-search-frame-content {");
	expect(baseWrapper).not.toContain("filter");
	expect(baseWrapper).not.toContain("will-change");
	expect(tokens).not.toContain(
		"html[data-search-receding] .ktab-search-frame-content",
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
	// The veil sits beside the frame content, covering it without touching it.
	expect(
		wrapper?.parentElement?.querySelector(".ktab-search-recede-veil"),
	).not.toBeNull();
});

test("BorderBeam wraps the expanded search field through the package API", () => {
	expect(packageJson).toContain('"border-beam"');
	expect(unifiedSearch).toContain('import { BorderBeam } from "border-beam"');
	expect(unifiedSearch).toContain("<BorderBeam");
	for (const prop of [
		'size="md"',
		'colorVariant="colorful"',
		"strength={resolvedDark ? 1 : 1.25}",
		"brightness={resolvedDark ? 1.6 : 1.75}",
		'theme={resolvedDark ? "dark" : "light"}',
		"active={beamActive}",
		'className="ktab-search-beam"',
	]) {
		expect(unifiedSearch).toContain(prop);
	}
	// The beam must enclose the field surface itself, not the whole overlay.
	// KtabSearchField owns the surface; the host injects it back through the
	// `fieldWrapper` slot (same DOM nesting as before).
	expect(unifiedSearch).toContain("fieldWrapper={(node) => (");
	expect(unifiedSearch).toMatch(
		/<BorderBeam[\s\S]*?\{node\}[\s\S]*?<\/BorderBeam>/,
	);
	// The package clips with a circular `inset(… round R)` and paints its ring
	// layers with their own circular radius; the field is a squircle. The
	// instance hands the clip to the wrapper (same radius, corner-shape
	// squircle), drops the package's circular clip-path, and makes the ring
	// layers inherit the wrapper's geometry so the inner ring never reads as a
	// second, fully rounded input.
	expect(unifiedSearch).toContain(
		"clip-path: none; corner-shape: squircle; border-radius: inherit;",
	);
	expect(tokens).toMatch(
		/\.ktab-search-beam \{\s*width: 100%;\s*overflow: hidden;\s*corner-shape: squircle;/,
	);
	// The beam runs a rAF loop that rewrites a CSS variable, so it starts only
	// after the 160ms morph lands — never during the entrance.
	expect(unifiedSearch).toContain("() => setBeamReady(true)");
	expect(unifiedSearch).toContain("SEARCH_TRANSITION_MS,");
	// Reduced motion turns the beam off instead of leaving it orbiting.
	expect(unifiedSearch).toContain("useReducedMotion");
});

test("the results panel unfolds without scaling text", () => {
	// The panel used to scale(0.985) while fading. A scale on a text panel
	// distorts the type; a short lift + fade keeps the morph clean.
	const panel = block(".ktab-search-results-panel {");
	expect(panel).toContain("transform: translate3d(0, 0, 0)");
	expect(panel).not.toContain("scale(");
	expect(tokens).toMatch(
		/@starting-style \{\s*\.ktab-search-results-panel \{\s*opacity: 0;\s*transform: translate3d\(0, -10px, 0\);/s,
	);
	// The field content crossfades in place; the surface never scales.
	expect(tokens).toMatch(
		/@starting-style \{\s*\.ktab-search-input-row \{\s*opacity: 0;\s*transform: translate3d\(0, 3px, 0\);/s,
	);
	expect(tokens).toMatch(
		/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.ktab-search-input-row[\s\S]*?transition: none;/,
	);
});

test("the first result row has its own spacing under the scope bar", () => {
	const list = block(".ktab-search-results-list {");
	expect(list).toMatch(/padding: 6px 8px 6px;/);
});
